# print-proxy/windows-raw-printer.ps1
# Worker persistente de PowerShell para listar impresoras instaladas en Windows
# y enviar bytes ESC/POS crudos (RAW) directo al spooler (winspool.drv)
# sin librerías nativas de npm y sin compartir la impresora en red.

$ErrorActionPreference = 'Stop'

# Forzar UTF-8 sin BOM en stdin/stdout para nombres con acentos o símbolos
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = $utf8NoBom
[Console]::OutputEncoding = $utf8NoBom

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public class MursatRawPrinter
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public class DOCINFOW
    {
        [MarshalAs(UnmanagedType.LPWStr)]
        public string pDocName;
        [MarshalAs(UnmanagedType.LPWStr)]
        public string pOutputFile;
        [MarshalAs(UnmanagedType.LPWStr)]
        public string pDataType;
    }

    [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In] DOCINFOW di);

    [DllImport("winspool.drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, byte[] pBytes, int dwCount, out int dwWritten);

    public static int SendBytesToPrinter(string printerName, string docName, byte[] bytes)
    {
        if (string.IsNullOrWhiteSpace(printerName))
        {
            throw new ArgumentException("Nombre de impresora vacío.");
        }
        if (bytes == null || bytes.Length == 0)
        {
            throw new ArgumentException("Payload vacío.");
        }

        IntPtr hPrinter = IntPtr.Zero;
        DOCINFOW di = new DOCINFOW
        {
            pDocName = string.IsNullOrWhiteSpace(docName) ? "Muvendi POS" : docName,
            pDataType = "RAW"
        };

        if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero))
        {
            int err = Marshal.GetLastWin32Error();
            throw new InvalidOperationException("No se pudo abrir la impresora '" + printerName + "' (Win32 error " + err + ").");
        }

        try
        {
            if (!StartDocPrinter(hPrinter, 1, di))
            {
                int err = Marshal.GetLastWin32Error();
                throw new InvalidOperationException("StartDocPrinter falló (Win32 error " + err + ").");
            }
            try
            {
                if (!StartPagePrinter(hPrinter))
                {
                    int err = Marshal.GetLastWin32Error();
                    throw new InvalidOperationException("StartPagePrinter falló (Win32 error " + err + ").");
                }
                try
                {
                    int written = 0;
                    if (!WritePrinter(hPrinter, bytes, bytes.Length, out written))
                    {
                        int err = Marshal.GetLastWin32Error();
                        throw new InvalidOperationException("WritePrinter falló (Win32 error " + err + ").");
                    }
                    return written;
                }
                finally
                {
                    EndPagePrinter(hPrinter);
                }
            }
            finally
            {
                EndDocPrinter(hPrinter);
            }
        }
        finally
        {
            ClosePrinter(hPrinter);
        }
    }
}
"@

function Write-JsonResponse($obj) {
    $json = $obj | ConvertTo-Json -Depth 6 -Compress
    [Console]::Out.WriteLine("__JSON__" + $json)
    [Console]::Out.Flush()
}

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    $trimmed = $line.Trim()
    if (-not $trimmed) { continue }

    $reqId = $null
    try {
        $cmd = $trimmed | ConvertFrom-Json
        $reqId = $cmd.id
        $action = $cmd.action

        if ($action -eq "list") {
            $printers = @()
            try {
                $cimPrinters = @(Get-CimInstance Win32_Printer -ErrorAction Stop)
                foreach ($p in $cimPrinters) {
                    $printers += [PSCustomObject]@{
                        name = [string]$p.Name
                        portName = [string]$p.PortName
                        isDefault = [bool]$p.Default
                        workOffline = [bool]$p.WorkOffline
                    }
                }
            } catch {
                Add-Type -AssemblyName System.Drawing
                $defaultName = (New-Object System.Drawing.Printing.PrinterSettings).PrinterName
                foreach ($pName in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
                    $printers += [PSCustomObject]@{
                        name = [string]$pName
                        portName = ""
                        isDefault = ($pName -eq $defaultName)
                        workOffline = $false
                    }
                }
            }

            Write-JsonResponse @{
                id = $reqId
                ok = $true
                printers = @($printers)
            }
        }
        elseif ($action -eq "print") {
            $printerName = [string]$cmd.printerName
            $docName = if ($cmd.docName) { [string]$cmd.docName } else { "Muvendi POS" }
            $dataBase64 = [string]$cmd.dataBase64
            $bytes = [Convert]::FromBase64String($dataBase64)
            $written = [MursatRawPrinter]::SendBytesToPrinter($printerName, $docName, $bytes)

            Write-JsonResponse @{
                id = $reqId
                ok = $true
                bytesWritten = $written
            }
        }
        else {
            Write-JsonResponse @{
                id = $reqId
                ok = $false
                error = "Acción desconocida: $action"
            }
        }
    }
    catch {
        Write-JsonResponse @{
            id = $reqId
            ok = $false
            error = $_.Exception.Message
        }
    }
}

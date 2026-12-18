import { useState, useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Copy, Download, CheckCircle2, ExternalLink } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { copyToClipboard } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function MenuQrTab({ info }: { info: any }) {
  const { tenant } = useAuth();
  const [copied, setCopied] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);

  const slug = tenant?.slug;
  const logoUrl = info?.logo_url || tenant?.logo_url || undefined;
  const storeUrl = slug
    ? `${window.location.origin}/t/${slug}`
    : `${window.location.origin}/menu`;

  const handleCopy = async () => {
    const ok = await copyToClipboard(storeUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const downloadQRCode = () => {
    const canvas = qrRef.current?.querySelector("canvas");
    if (!canvas) return;

    const pngUrl = canvas.toDataURL("image/png");
    const downloadLink = document.createElement("a");
    downloadLink.href = pngUrl;
    downloadLink.download = `QR_Tienda_${slug || "Catalogo_Online"}.png`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  return (
    <div className="space-y-4">
      <Card className="max-w-xl mx-auto shadow-sm">
        <CardHeader className="text-center pb-2">
          <CardTitle className="text-2xl font-bold flex items-center justify-center gap-2">
            Código QR y Enlace de tu Tienda Online
          </CardTitle>
          <CardDescription>
            Comparte este enlace o código QR para que tus clientes entren directamente a tu Tienda Online y hagan pedidos a domicilio o para recoger.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 flex flex-col items-center pt-4">
          <div className="w-full max-w-md space-y-2">
            <Label className="text-muted-foreground font-semibold">Enlace Público Exclusivo</Label>
            <div className="flex gap-2">
              <Input
                readOnly
                value={storeUrl}
                className="bg-muted focus-visible:ring-0 cursor-text font-mono text-xs"
              />
              <Button
                variant="secondary"
                onClick={handleCopy}
                className="shrink-0 gap-2 min-w-[120px] transition-all"
              >
                {copied ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copiar
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="icon"
                asChild
                title="Abrir Tienda Online en nueva pestaña"
              >
                <a href={storeUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            </div>
          </div>

          <div
            className="p-6 bg-white rounded-2xl shadow-sm border border-border/50 flex flex-col items-center justify-center transition-all hover:shadow-md"
            ref={qrRef}
          >
            <QRCodeCanvas
              value={storeUrl}
              size={240}
              bgColor="#ffffff"
              fgColor="#000000"
              level="H"
              includeMargin
              imageSettings={
                logoUrl
                  ? {
                      src: logoUrl,
                      height: 56,
                      width: 56,
                      excavate: true,
                    }
                  : undefined
              }
            />
          </div>

          <Button
            onClick={downloadQRCode}
            size="lg"
            className="w-full max-w-sm gap-2 h-12 text-md font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Download className="h-5 w-5" />
            Descargar Código QR
          </Button>
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground max-w-xl mx-auto">
        Los códigos QR individuales para mesas (donde el cliente elige entre <strong>Ver Menú Digital</strong> o <strong>Pedir a la Mesa</strong>) se gestionan desde <strong>Salas y Mesas</strong>.
      </p>
    </div>
  );
}

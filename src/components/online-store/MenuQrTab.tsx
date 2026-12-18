import { useState, useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Copy, Download, CheckCircle2, ExternalLink, QrCode } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { copyToClipboard } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface QrShareCardProps {
  title: string;
  description: string;
  url: string;
  downloadFilename: string;
  logoUrl?: string;
  openTitle: string;
  featured?: boolean;
  badgeText?: string;
}

function QrShareCard({
  title,
  description,
  url,
  downloadFilename,
  logoUrl,
  openTitle,
  featured = false,
  badgeText,
}: QrShareCardProps) {
  const [copied, setCopied] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);

  const handleCopy = async () => {
    const ok = await copyToClipboard(url);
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
    downloadLink.download = downloadFilename;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  return (
    <Card className={`shadow-sm flex flex-col justify-between ${featured ? "border-primary/40 ring-1 ring-primary/15" : ""}`}>
      <CardHeader className="text-center pb-2">
        {badgeText && (
          <div className="flex justify-center mb-1">
            <Badge className="gap-1">
              <QrCode className="h-3 w-3" />
              {badgeText}
            </Badge>
          </div>
        )}
        <CardTitle className="text-xl font-bold flex items-center justify-center gap-2">
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 flex flex-col items-center pt-4">
        <div className="w-full max-w-md space-y-2">
          <Label className="text-muted-foreground font-semibold">Enlace Público</Label>
          <div className="flex gap-2">
            <Input
              readOnly
              value={url}
              className="bg-muted focus-visible:ring-0 cursor-text font-mono text-xs"
            />
            <Button
              variant="secondary"
              onClick={handleCopy}
              className="shrink-0 gap-2 min-w-[110px] transition-all"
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
              title={openTitle}
            >
              <a href={url} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>

        <div
          className="p-5 bg-white rounded-2xl shadow-sm border border-border/50 flex flex-col items-center justify-center transition-all hover:shadow-md"
          ref={qrRef}
        >
          <QRCodeCanvas
            value={url}
            size={featured ? 240 : 190}
            bgColor={"#ffffff"}
            fgColor={"#000000"}
            level={"H"}
            includeMargin={true}
            imageSettings={
              logoUrl
                ? {
                    src: logoUrl,
                    height: featured ? 56 : 44,
                    width: featured ? 56 : 44,
                    excavate: true,
                  }
                : undefined
            }
          />
        </div>

        <Button
          onClick={downloadQRCode}
          size="lg"
          className="w-full max-w-sm gap-2 h-11 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          <Download className="h-4 w-4" />
          Descargar Código QR
        </Button>
      </CardContent>
    </Card>
  );
}

export function MenuQrTab({ info }: { info: any }) {
  const { tenant } = useAuth();
  const slug = tenant?.slug;
  const logoUrl = info?.logo_url || tenant?.logo_url || undefined;

  const hubUrl = slug
    ? `${window.location.origin}/t/${slug}/inicio`
    : `${window.location.origin}/inicio`;
  const storeUrl = slug
    ? `${window.location.origin}/t/${slug}`
    : `${window.location.origin}/menu`;
  const qrMenuUrl = slug
    ? `${window.location.origin}/t/${slug}/carta`
    : `${window.location.origin}/carta`;

  return (
    <div className="space-y-8">
      <div className="max-w-xl mx-auto">
        <QrShareCard
          featured
          badgeText="Recomendado"
          title="QR Único del Negocio"
          description="Un solo código para tus clientes: al escanearlo eligen entre Ver Menú Digital (solo lectura) o Hacer Pedido Online."
          url={hubUrl}
          downloadFilename={`QR_Unico_${slug || "Negocio"}.png`}
          logoUrl={logoUrl}
          openTitle="Abrir QR Único en nueva pestaña"
        />
      </div>

      <div className="space-y-3">
        <div className="text-center">
          <h2 className="text-sm font-semibold text-foreground">
            Enlaces y QRs directos (opcional)
          </h2>
          <p className="text-xs text-muted-foreground">
            Úsalos si prefieres llevar al cliente directamente a uno de los dos modos sin pasar por el selector.
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <QrShareCard
            title="Tienda Online (Pedidos Web)"
            description="Lleva directo al catálogo con carrito para pedidos a domicilio o para recoger."
            url={storeUrl}
            downloadFilename={`QR_Tienda_${slug || "Catalogo_Online"}.png`}
            logoUrl={logoUrl}
            openTitle="Abrir Tienda Online en nueva pestaña"
          />
          <QrShareCard
            title="Carta QR (Solo lectura)"
            description="Lleva directo al menú digital de solo lectura sin carrito ni pedidos."
            url={qrMenuUrl}
            downloadFilename={`QR_Carta_${slug || "Menu_Digital"}.png`}
            logoUrl={logoUrl}
            openTitle="Abrir Carta QR en nueva pestaña"
          />
        </div>
      </div>
    </div>
  );
}

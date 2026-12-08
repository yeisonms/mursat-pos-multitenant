import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  buildPasswordResetRedirectUrl,
  mapAuthRecoveryError,
} from "@/lib/passwordRecovery";
import { copyToClipboard, extractEdgeFunctionError } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Copy,
  Check,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

export interface TargetPasswordUser {
  id: string;
  email: string | null;
  full_name: string | null;
}

interface ResetUserPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetUser: TargetPasswordUser | null;
  tenantSlug?: string | null;
}

export function ResetUserPasswordDialog({
  open,
  onOpenChange,
  targetUser,
  tenantSlug,
}: ResetUserPasswordDialogProps) {
  const [tab, setTab] = useState<"email" | "direct" | "link">("email");
  const [tempPassword, setTempPassword] = useState("");
  const [generatedLink, setGeneratedLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [edgeMissing, setEdgeMissing] = useState(false);

  useEffect(() => {
    if (open) {
      setTab("email");
      setTempPassword("");
      setGeneratedLink("");
      setCopiedKey(null);
      setEdgeMissing(false);
    }
  }, [open, targetUser?.id]);

  if (!targetUser) return null;

  const redirectTo = buildPasswordResetRedirectUrl(
    window.location.origin,
    tenantSlug
  );

  const handleCopy = async (key: string, text: string, label: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      toast.success(label);
      setTimeout(() => setCopiedKey(null), 2000);
    } else {
      toast.error("No se pudo copiar");
    }
  };

  const handleSendRecoveryEmail = async () => {
    if (!targetUser.email) {
      toast.error("Este usuario no tiene un correo electrónico registrado.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        targetUser.email,
        { redirectTo }
      );
      if (error) throw error;
      toast.success(`Correo de recuperación enviado a ${targetUser.email}`);
    } catch (err: any) {
      toast.error(mapAuthRecoveryError(err?.message));
    } finally {
      setLoading(false);
    }
  };

  const invokeResetFunction = async (body: Record<string, unknown>) => {
    const {
      data: { session: activeSession },
    } = await supabase.auth.getSession();

    const { data, error } = await supabase.functions.invoke(
      "reset-user-password",
      {
        body,
        headers: activeSession?.access_token
          ? { Authorization: `Bearer ${activeSession.access_token}` }
          : undefined,
      }
    );

    if (error || data?.error) {
      const msg = String((error as { message?: string } | null)?.message || "");
      if (
        msg.includes("Failed to send a request") ||
        msg.includes("404") ||
        msg.includes("not found")
      ) {
        setEdgeMissing(true);
      }
      const realMsg = await extractEdgeFunctionError(
        error,
        data,
        "No se pudo ejecutar la función"
      );
      throw new Error(realMsg);
    }
    return data;
  };

  const handleSetTemporaryPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tempPassword.length < 6) {
      toast.error("La contraseña temporal debe tener al menos 6 caracteres.");
      return;
    }
    setLoading(true);
    try {
      await invokeResetFunction({
        user_id: targetUser.id,
        action: "set_password",
        new_password: tempPassword,
      });
      toast.success("Contraseña actualizada inmediatamente", {
        description: "Ya puedes compartir la nueva clave temporal con el usuario.",
      });
    } catch (err: any) {
      toast.error(err?.message || "No se pudo cambiar la contraseña");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateWhatsappLink = async () => {
    setLoading(true);
    setGeneratedLink("");
    try {
      const data = await invokeResetFunction({
        user_id: targetUser.id,
        action: "generate_recovery_link",
        redirect_to: redirectTo,
      });
      if (data?.recovery_link) {
        setGeneratedLink(String(data.recovery_link));
        toast.success("Enlace único generado. Cópialo y envíalo por WhatsApp.");
      }
    } catch (err: any) {
      toast.error(err?.message || "No se pudo generar el enlace");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            Recuperar / Restablecer Contraseña
          </DialogTitle>
          <DialogDescription>
            Usuario:{" "}
            <strong>{targetUser.full_name || targetUser.email || "Usuario"}</strong>{" "}
            {targetUser.email ? `(${targetUser.email})` : ""}
          </DialogDescription>
        </DialogHeader>

        {edgeMissing && (
          <Alert className="border-amber-300 bg-amber-50 text-amber-950 text-xs">
            <AlertDescription>
              Para asignar clave directa o generar enlace para WhatsApp sin SMTP,
              despliega la Edge Function{" "}
              <code className="font-mono font-semibold">reset-user-password</code>{" "}
              en Supabase. Mientras tanto, puedes usar la pestaña{" "}
              <strong>Correo</strong>.
            </AlertDescription>
          </Alert>
        )}

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as "email" | "direct" | "link")}
        >
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="email" className="text-xs gap-1.5">
              <Mail className="h-3.5 w-3.5" />
              Por Correo
            </TabsTrigger>
            <TabsTrigger value="link" className="text-xs gap-1.5">
              <Link2 className="h-3.5 w-3.5" />
              Link WhatsApp
            </TabsTrigger>
            <TabsTrigger value="direct" className="text-xs gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              Clave Directa
            </TabsTrigger>
          </TabsList>

          <TabsContent value="email" className="space-y-4 pt-3">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Envía un enlace de recuperación oficial de Supabase Auth al correo{" "}
              <strong className="text-foreground">
                {targetUser.email || "sin correo"}
              </strong>
              . Requiere tener correo/SMTP activo en Supabase.
            </p>
            <Button
              type="button"
              onClick={handleSendRecoveryEmail}
              disabled={loading || !targetUser.email}
              className="w-full gap-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mail className="h-4 w-4" />
              )}
              Enviar Correo de Recuperación
            </Button>
          </TabsContent>

          <TabsContent value="link" className="space-y-4 pt-3">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Genera un enlace único válido para que el usuario elija su propia
              contraseña enviándolo directo por <strong>WhatsApp</strong> (no
              depende de servidor SMTP).
            </p>
            <Button
              type="button"
              onClick={handleGenerateWhatsappLink}
              disabled={loading || !targetUser.email}
              className="w-full gap-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              Generar Enlace de Un Solo Uso
            </Button>

            {generatedLink && (
              <div className="space-y-2 rounded-xl border bg-secondary/30 p-3">
                <Label className="text-xs font-semibold">
                  Enlace listo para compartir
                </Label>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={generatedLink}
                    className="font-mono text-xs bg-white"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handleCopy(
                        "recovery-link",
                        generatedLink,
                        "Enlace de recuperación copiado"
                      )
                    }
                    className="shrink-0 gap-1"
                  >
                    {copiedKey === "recovery-link" ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    Copiar
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="direct" className="space-y-4 pt-3">
            <form onSubmit={handleSetTemporaryPassword} className="space-y-3">
              <p className="text-xs text-muted-foreground leading-relaxed">
                Asigna inmediatamente una nueva contraseña temporal (útil si el
                usuario está en turno y no puede abrir su correo).
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="temp-password-input">Nueva Contraseña Temporal</Label>
                <Input
                  id="temp-password-input"
                  type="text"
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres (ej. Turno2026*)"
                  minLength={6}
                  required
                  className="font-mono text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={loading} className="flex-1 gap-2">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Guardar Nueva Clave
                </Button>
                {tempPassword.length >= 6 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      handleCopy(
                        "temp-pass",
                        `Usuario: ${targetUser.email || ""}\nNueva contraseña temporal: ${tempPassword}`,
                        "Credenciales copiadas"
                      )
                    }
                    className="gap-1.5"
                  >
                    {copiedKey === "temp-pass" ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    Copiar
                  </Button>
                )}
              </div>
            </form>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

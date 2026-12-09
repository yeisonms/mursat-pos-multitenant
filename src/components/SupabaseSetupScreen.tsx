import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Settings2, Database, KeyRound, UserCheck } from "lucide-react";
import { BRAND } from "@/config/brand";

/**
 * Pantalla de bienvenida mostrada cuando faltan las variables VITE_SUPABASE_URL
 * o VITE_SUPABASE_ANON_KEY en `.env`, evitando pantalla en blanco al iniciar pruebas.
 */
export function SupabaseSetupScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-2xl shadow-lg border-border/60">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Settings2 className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-xl">Configuración inicial requerida</CardTitle>
              <CardDescription>
                {BRAND.productName} — Conecta tu proyecto de Supabase para empezar
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <Alert>
            <KeyRound className="h-4 w-4" />
            <AlertTitle>Faltan variables de entorno en .env</AlertTitle>
            <AlertDescription>
              Copia <code className="px-1 py-0.5 rounded bg-muted font-mono">.env.example</code> a{" "}
              <code className="px-1 py-0.5 rounded bg-muted font-mono">.env</code> en la raíz del proyecto y completa:
              <pre className="mt-2 p-3 rounded-lg bg-muted font-mono text-xs overflow-x-auto">
{`VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key`}
              </pre>
            </AlertDescription>
          </Alert>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="p-3.5 rounded-xl border bg-card space-y-1.5">
              <div className="flex items-center gap-2 font-medium">
                <Database className="h-4 w-4 text-primary" />
                1. Base de datos limpia
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Ejecuta los scripts SQL de inicialización Multi-Tenant en el SQL Editor de tu proyecto Supabase.
              </p>
            </div>

            <div className="p-3.5 rounded-xl border bg-card space-y-1.5">
              <div className="flex items-center gap-2 font-medium">
                <UserCheck className="h-4 w-4 text-primary" />
                2. Primer administrador
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Regístrate en <code className="font-mono">/auth</code>; el primer usuario creado recibe rol{" "}
                <code className="font-mono">admin</code> activo automáticamente.
              </p>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Tras guardar <code className="font-mono">.env</code>, detén y reinicia{" "}
            <code className="font-mono">npm run dev</code> (<code className="font-mono">Ctrl + C</code> y vuelve a ejecutarlo) y recarga esta página.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

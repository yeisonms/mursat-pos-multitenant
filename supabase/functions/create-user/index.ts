import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VALID_ROLES = [
  "admin",
  "subadmin",
  "mesero",
  "domiciliario",
  "cajero",
  "cocina",
] as const;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  // Preflight CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      return jsonResponse(
        { error: "Faltan variables internas de Supabase en la Edge Function." },
        500
      );
    }

    // 1. Verificar JWT del usuario que hace la solicitud
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!jwt) {
      return jsonResponse({ error: "No autenticado. Token requerido." }, 401);
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false },
    });

    const {
      data: { user: caller },
      error: callerErr,
    } = await callerClient.auth.getUser(jwt);

    if (callerErr || !caller) {
      return jsonResponse({ error: "Sesión inválida o expirada." }, 401);
    }

    // Cliente administrador (Service Role) para validar rol y crear usuarios en Auth
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    // 2. Verificar que quien invoca sea admin o subadmin activo
    const { data: callerProfile, error: profileErr } = await adminClient
      .from("profiles")
      .select("role, is_active")
      .eq("id", caller.id)
      .maybeSingle();

    if (
      profileErr ||
      !callerProfile ||
      !callerProfile.is_active ||
      !["admin", "subadmin"].includes(callerProfile.role)
    ) {
      return jsonResponse(
        { error: "Solo administradores o subadministradores pueden crear usuarios." },
        403
      );
    }

    // 3. Leer y validar datos enviados desde UserFormDialog / useTeam.ts
    const payload = await req.json().catch(() => null);
    if (!payload) {
      return jsonResponse({ error: "Cuerpo JSON inválido." }, 400);
    }

    const email = String(payload.email ?? "").trim().toLowerCase();
    const password = String(payload.password ?? "");
    const full_name = String(payload.full_name ?? "").trim();
    const role = String(payload.role ?? "mesero").trim();
    const is_active =
      typeof payload.is_active === "boolean" ? payload.is_active : true;

    if (!email || !email.includes("@")) {
      return jsonResponse({ error: "Correo electrónico inválido." }, 400);
    }
    if (password.length < 6) {
      return jsonResponse(
        { error: "La contraseña debe tener al menos 6 caracteres." },
        400
      );
    }
    if (!VALID_ROLES.includes(role as (typeof VALID_ROLES)[number])) {
      return jsonResponse({ error: `Rol inválido: ${role}` }, 400);
    }
    if (callerProfile.role === "subadmin" && role === "admin") {
      return jsonResponse(
        { error: "Un subadministrador no puede crear usuarios administradores." },
        403
      );
    }

    // 4. Crear usuario en Supabase Auth con correo confirmado de inmediato
    const { data: created, error: createErr } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: full_name || email.split("@")[0],
          role,
          is_active,
        },
      });

    if (createErr || !created.user) {
      return jsonResponse(
        { error: createErr?.message || "No se pudo crear el usuario en Auth." },
        400
      );
    }

    // 5. Asegurar consistencia inmediata del perfil en public.profiles
    const { error: upsertErr } = await adminClient.from("profiles").upsert(
      {
        id: created.user.id,
        email,
        full_name: full_name || email.split("@")[0],
        role,
        is_active,
      },
      { onConflict: "id" }
    );

    if (upsertErr) {
      return jsonResponse(
        {
          error:
            "Usuario creado en Auth, pero falló la actualización del perfil: " +
            upsertErr.message,
        },
        500
      );
    }

    return jsonResponse({
      ok: true,
      user: {
        id: created.user.id,
        email: created.user.email,
        full_name: full_name || email.split("@")[0],
        role,
        is_active,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error inesperado en create-user";
    return jsonResponse({ error: message }, 500);
  }
});

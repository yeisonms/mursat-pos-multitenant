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

    // Cliente administrador (Service Role) para validar rol/tenant y crear usuarios en Auth
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    // 2. Verificar que quien invoca sea admin, subadmin o superadmin activo con tenant asignado
    const { data: callerProfile, error: profileErr } = await adminClient
      .from("profiles")
      .select("role, is_active, tenant_id, is_superadmin")
      .eq("id", caller.id)
      .maybeSingle();

    if (
      profileErr ||
      !callerProfile ||
      !callerProfile.is_active ||
      (!callerProfile.is_superadmin &&
        !["admin", "subadmin"].includes(callerProfile.role))
    ) {
      return jsonResponse(
        { error: "Solo administradores o subadministradores pueden crear usuarios." },
        403
      );
    }

    // 3. Leer y validar datos enviados desde UserFormDialog / Onboarding
    const payload = await req.json().catch(() => null);
    if (!payload) {
      return jsonResponse({ error: "Cuerpo JSON inválido." }, 400);
    }

    // Un superadmin puede indicar un tenant_id destino explícito (ej. al dar de alta el admin de un nuevo cliente);
    // cualquier otro usuario hereda estrictamente su propio callerProfile.tenant_id.
    const targetTenantId =
      callerProfile.is_superadmin && payload.tenant_id
        ? String(payload.tenant_id).trim()
        : callerProfile.tenant_id;

    if (!targetTenantId) {
      return jsonResponse(
        { error: "No hay un negocio (tenant_id) activo asociado para crear este usuario." },
        400
      );
    }

    const email = String(payload.email ?? "").trim().toLowerCase();
    const password = String(payload.password ?? "");
    const full_name = String(payload.full_name ?? "").trim();
    const role = String(payload.role ?? "mesero").trim();
    const is_active =
      typeof payload.is_active === "boolean" ? payload.is_active : true;

    if (!email || !/^[^\s@,;"'<>()]+@[^\s@,;"'<>()]+\.[^\s@,;"'<>()]{2,}$/.test(email)) {
      return jsonResponse({ error: "Correo electrónico inválido (verifica que no tenga comas ni espacios)." }, 400);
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
    if (!callerProfile.is_superadmin && callerProfile.role === "subadmin" && role === "admin") {
      return jsonResponse(
        { error: "Un subadministrador no puede crear usuarios administradores." },
        403
      );
    }

    // 3b. Validar límite de usuarios según el plan contratado del negocio
    const PLAN_MAX_USERS: Record<string, number | null> = {
      emprendedor: 3, // Plan Esencial
      pro: 8,         // Plan Pro
      empresarial: null, // Ilimitados
    };
    const { data: tenantRow } = await adminClient
      .from("tenants")
      .select("plan_code")
      .eq("id", targetTenantId)
      .maybeSingle();

    const planCode = String(tenantRow?.plan_code || "pro").toLowerCase();
    const maxUsers = planCode in PLAN_MAX_USERS ? PLAN_MAX_USERS[planCode] : null;

    if (maxUsers !== null) {
      const { count: existingCount } = await adminClient
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", targetTenantId)
        .neq("is_superadmin", true);

      if ((existingCount ?? 0) >= maxUsers) {
        const planLabel = planCode === "emprendedor" ? "Plan Esencial" : "Plan Pro";
        return jsonResponse(
          {
            error: `Límite alcanzado: tu ${planLabel} permite hasta ${maxUsers} usuarios (actualmente tienes ${existingCount}). Actualiza tu plan para agregar más miembros.`,
          },
          400
        );
      }
    }

    // 4. Crear usuario en Supabase Auth con correo confirmado y tenant_id sellado en app_metadata
    const { data: created, error: createErr } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: {
          tenant_id: targetTenantId,
        },
        user_metadata: {
          full_name: full_name || email.split("@")[0],
          role,
          is_active,
          tenant_id: targetTenantId,
        },
      });

    if (createErr || !created.user) {
      return jsonResponse(
        { error: createErr?.message || "No se pudo crear el usuario en Auth." },
        400
      );
    }

    // 5. Asegurar consistencia inmediata del perfil en public.profiles con su tenant_id
    const { error: upsertErr } = await adminClient.from("profiles").upsert(
      {
        id: created.user.id,
        tenant_id: targetTenantId,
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
        tenant_id: targetTenantId,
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

// Diagnóstico de SOLO LECTURA de la conexión Sinver -> transferYA.
// Uso:  npm run test:transferya            (turno de hoy, hora Colombia)
//       npm run test:transferya -- 2026-12-02   (turno de una fecha específica)
//
// No escribe nada en ninguna base de datos. No imprime llaves.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile() {
  try {
    const raw = readFileSync(new URL("../.env", import.meta.url), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const value = m[2].replace(/^["']|["']$/g, "");
      if (process.env[m[1]] === undefined) process.env[m[1]] = value;
    }
  } catch {
    // Sin .env: se usan las variables del sistema
  }
}

function todayInBogota() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function bogotaTime(ms) {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(ms));
}

loadEnvFile();

const url = process.env.TRANSFERYA_SUPABASE_URL;
const key = process.env.TRANSFERYA_SUPABASE_SERVICE_ROLE_KEY;
const merchantId = process.env.TRANSFERYA_MERCHANT_ID;

const missing = [
  ["TRANSFERYA_SUPABASE_URL", url],
  ["TRANSFERYA_SUPABASE_SERVICE_ROLE_KEY", key],
  ["TRANSFERYA_MERCHANT_ID", merchantId],
].filter(([, v]) => !v);

if (missing.length) {
  console.error("❌ Faltan variables:", missing.map(([k]) => k).join(", "));
  process.exit(1);
}

const shiftDate = /^\d{4}-\d{2}-\d{2}$/.test(process.argv[2] || "")
  ? process.argv[2]
  : todayInBogota();
const startMs = Date.parse(`${shiftDate}T00:00:00.000-05:00`);
const endMs = Date.parse(`${shiftDate}T23:30:00.000-05:00`);

const sb = createClient(url, key, { auth: { persistSession: false } });

console.log(`\n🔎 Turno ${shiftDate} (00:00 a 23:30 hora Colombia)\n`);

// 1. Comercio
const { data: merchant, error: merchantErr } = await sb
  .from("merchants")
  .select("id, name, status")
  .eq("id", merchantId)
  .maybeSingle();

if (merchantErr) {
  console.error("❌ No se pudo conectar a transferYA:", merchantErr.message);
  process.exit(1);
}
if (!merchant) {
  console.error("❌ Conexión OK, pero no existe un comercio con ese TRANSFERYA_MERCHANT_ID.");
  process.exit(1);
}
console.log(`✅ Conexión OK. Comercio: ${merchant.name} (${merchant.status})`);

// 2. Dispositivos
const { data: devices, error: devErr } = await sb
  .from("devices")
  .select("id, label, status, last_heartbeat_at")
  .eq("merchant_id", merchantId);

if (devErr) {
  console.error("❌ Error leyendo devices:", devErr.message);
  process.exit(1);
}
console.log(`✅ Dispositivos del comercio: ${devices.length}`);
for (const d of devices) {
  console.log(`   • ${d.label || d.id} [${d.status}] último latido: ${d.last_heartbeat_at || "—"}`);
}
if (devices.length === 0) {
  console.warn("⚠️  El comercio no tiene dispositivos: no habrá notificaciones para cruzar.");
  process.exit(0);
}

// 3. Notificaciones del turno (todas, para ver cuáles se descartan)
const { data: notifs, error: notifErr } = await sb
  .from("captured_notifications")
  .select("id, status, is_stale, amount, sender_name, wallet_package, raw_title, captured_at, created_at")
  .in("device_id", devices.map((d) => d.id))
  .gte("created_at", new Date(startMs - 10 * 60 * 1000).toISOString())
  .lte("created_at", new Date(endMs + 10 * 60 * 1000).toISOString())
  .order("created_at", { ascending: true });

if (notifErr) {
  console.error("❌ Error leyendo captured_notifications:", notifErr.message);
  process.exit(1);
}

const inShift = notifs
  .map((n) => ({ ...n, eventMs: n.captured_at ? Number(n.captured_at) : Date.parse(n.created_at) }))
  .filter((n) => n.eventMs >= startMs && n.eventMs <= endMs);

const valid = inShift.filter((n) => n.status === "PROCESSED" && n.is_stale === false && n.amount != null);
const byStatus = inShift.reduce((acc, n) => {
  const k = `${n.status}${n.is_stale ? " (stale)" : ""}`;
  acc[k] = (acc[k] || 0) + 1;
  return acc;
}, {});

console.log(`\n📨 Notificaciones del turno: ${inShift.length}`);
for (const [k, v] of Object.entries(byStatus)) console.log(`   • ${k}: ${v}`);

console.log(`\n✅ Válidas para conciliar (PROCESSED, no stale): ${valid.length}`);
const total = valid.reduce((s, n) => s + Number(n.amount), 0);
console.log(`   Total: $${total.toLocaleString("es-CO")}`);
for (const n of valid.slice(-15)) {
  console.log(
    `   ${bogotaTime(n.eventMs)}  $${Number(n.amount).toLocaleString("es-CO").padStart(9)}  ${n.sender_name || n.raw_title || "—"}`
  );
}
console.log("");

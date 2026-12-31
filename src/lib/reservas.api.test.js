import { describe, it, expect, vi, beforeEach } from "vitest";
import { nowBogota, addDays, isWorkDay, DEFAULT_AGENDA, spanishDate } from "./agenda.js";

// El servidor real contra una base falsa que guarda de verdad y tarda, como la de internet.
const { db } = vi.hoisted(() => {
  process.env.SUPABASE_URL = "http://x"; process.env.VITE_SUPABASE_URL = "http://x"; process.env.SUPABASE_SERVICE_ROLE_KEY = "x";
  delete process.env.TELEGRAM_BOT_TOKEN;
  return { db: { rows: [], config: {}, down: "" } };
});
vi.mock("@supabase/supabase-js", () => {
  const nap = () => new Promise((ok) => setTimeout(ok, Math.random() * 25));
  const from = (table) => {
    const f = []; let act = "select", body = null, one = false;
    const run = async () => {
      await nap();
      if (db.down === table) return { data: null, error: { message: "sin conexión" } };
      if (table === "bot_config") { const k = f.find((x) => x[0] === "key")?.[1]; return { data: k in db.config ? { value: db.config[k] } : null, error: null }; }
      if (table !== "appointments") return { data: one ? null : [], error: null };
      const hit = (r) => f.every(([k, v]) => (k === "!cancel" ? !/cancel/.test(r.status || "") : r[k] === v));
      let out;
      if (act === "insert") { out = { id: `id${String(db.rows.length + 1).padStart(3, "0")}${Math.random()}`, ...body }; db.rows.push(out); return { data: { ...out }, error: null }; }
      out = db.rows.filter(hit);
      if (act === "delete") db.rows = db.rows.filter((r) => !hit(r));
      if (act === "update") out.forEach((r) => Object.assign(r, body));
      out = out.map((r) => ({ ...r }));
      return { data: one ? out[0] || null : out, error: null };
    };
    const q = {
      select: () => q, gte: () => q, order: () => q, limit: () => q, like: () => q, in: () => q,
      eq: (k, v) => { f.push([k, v]); return q; }, not: () => { f.push(["!cancel"]); return q; },
      insert: (r) => { act = "insert"; body = r; return q; }, update: (r) => { act = "update"; body = r; return q; }, delete: () => { act = "delete"; return q; },
      single: () => { one = true; return run(); }, maybeSingle: () => { one = true; return run(); },
      then: (ok, no) => run().then(ok, no),
    };
    return q;
  };
  return { createClient: () => ({ from, storage: { from: () => ({}) } }) };
});
vi.mock("../../api/_lib/adminAuth.js", async (orig) => ({ ...(await orig()), requireAdmin: async () => ({ email: "prueba@ejemplo.com" }) }));

const { default: handler } = await import("../../api/appointments.js");
const call = async (method, body, query = {}) => {
  const out = { status: 200, body: null };
  const res = { setHeader() {}, end() {}, status(s) { out.status = s; return res; }, json(b) { out.body = b; return res; } };
  await handler({ method, body, query, headers: {} }, res);
  return out;
};
let day = addDays(nowBogota().date, 2);
while (![0, 1].every((d) => isWorkDay(DEFAULT_AGENDA, addDays(day, d))) || new Date(day + "T12:00Z").getUTCDay() === 6) day = addDays(day, 1);
const RECEIPT = "web/2026-12/ABCDEFGHJKLMNPQRSTUV.jpg";
const book = (n, o = {}) => call("POST", {
  service_ids: ["tratamiento-3en1-maquina"], vehicle_type: "Carro", date: day, time: "09:00",
  client_name: `Cliente ${n}`, client_phone: `30000000${String(n).padStart(2, "0")}`, traslado: "Traigo y recojo mi vehículo", receipt_path: RECEIPT, ...o,
}, { action: "book" });
const panel = (n, o = {}) => call("POST", { service: "Tratamiento 3 en 1 a Máquina", date: spanishDate(day, "09:00"), time: "09:00", status: "confirmada", client_name: `Panel ${n}`, created_date: new Date().toISOString(), ...o });
const live = () => db.rows.filter((r) => !/cancel/.test(r.status || ""));
const BAYS = DEFAULT_AGENDA.bays;

describe("reservas sin choques", () => {
  beforeEach(() => { db.rows = []; db.config = {}; db.down = ""; });

  it("diez personas al mismo tiempo: nunca quedan más carros que puestos", async () => {
    for (let k = 0; k < 6; k++) {
      db.rows = [];
      const r = await Promise.all(Array.from({ length: 10 }, (_, i) => book(i)));
      expect(live()).toHaveLength(BAYS);
      expect(r.filter((x) => x.status === 201)).toHaveLength(BAYS);
      expect(r.filter((x) => x.status === 409)).toHaveLength(10 - BAYS);
    }
  }, 20000);

  it("la página y el panel agendando a la vez tampoco se cruzan", async () => {
    await Promise.all([...Array.from({ length: 4 }, (_, i) => book(i)), ...Array.from({ length: 4 }, (_, i) => panel(i))]);
    expect(live()).toHaveLength(BAYS);
  });

  it("tocar dos veces no duplica, y otro servicio a la misma hora sí se guarda", async () => {
    const a = await book(1), b = await book(1);
    expect(b.body).toMatchObject({ duplicate: true, confirmation_code: a.body.confirmation_code });
    expect((await book(1, { service_ids: ["lavada-esencial-carro"] })).status).toBe(201);
    expect(live()).toHaveLength(2);
  });

  it("si la agenda, los bloqueos o las citas no se pueden leer, no ofrece ni guarda nada", async () => {
    for (const t of ["bot_config", "appointments"]) {
      db.down = t;
      expect((await call("GET", null, { action: "availability", hours: "4" })).status).toBe(503);
      expect((await book(1)).status).toBeGreaterThanOrEqual(500);
      expect(db.rows).toHaveLength(0);
    }
  });

  it("restaurar una cancelada pregunta si su hora ya se ocupó", async () => {
    await book(0);
    const id = db.rows[0].id;
    expect((await call("PATCH", { id, updates: { status: "cancelada" } })).status).toBe(200);
    for (let i = 1; i <= BAYS; i++) expect((await book(i)).status).toBe(201);
    expect((await call("PATCH", { id, updates: { status: "confirmada" } })).body.full).toBe(true);
    expect(live()).toHaveLength(BAYS);
    expect((await call("PATCH", { id, updates: { status: "confirmada" }, force: true })).status).toBe(200);
  });

  it("aprobar el pago de una reserva cancelada la revive, o avisa si ya no cabe", async () => {
    await book(0);
    const id = db.rows[0].id, decide = (approve, force) => call("POST", { id, approve, force }, { action: "payment-decision" });
    await decide(false);
    expect(db.rows[0].status).toBe("cancelada");
    expect((await decide(true)).status).toBe(200);
    expect(db.rows[0]).toMatchObject({ status: "confirmada", payment_status: "aprobado" });
    await decide(false);
    for (let i = 1; i <= BAYS; i++) await book(i);
    expect(await decide(true)).toMatchObject({ status: 409, body: { full: true } });
  });

  it("lo que va a cotización se reserva sin pago y no queda en $0", async () => {
    expect((await book(1, { service_ids: ["wrap"], receipt_path: null })).status).toBe(201);
    expect(db.rows[0]).toMatchObject({ price_display: "A cotizar", duration_hours: 51, deposit_amount: null });
    expect((await book(2, { service_ids: ["lavada-esencial-carro"], receipt_path: null })).status).toBe(400); // con precio: sin comprobante no hay reserva
  });

  it("el precio lo pone el servidor según el tamaño, no el celular", async () => {
    await book(1, { vehicle_type: "Camioneta 7 puestos", price_display: "$1" });
    expect(db.rows[0]).toMatchObject({ service_value: 450000, deposit_amount: 45000 });
  });
});

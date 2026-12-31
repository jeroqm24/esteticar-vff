import { describe, it, expect, vi, beforeEach } from "vitest";
import { nowBogota, addDays } from "./agenda.js";

// El servidor real (api/appointments.js) con una base de datos falsa
const { db } = vi.hoisted(() => {
  process.env.VITE_SUPABASE_URL = "http://x"; process.env.SUPABASE_SERVICE_ROLE_KEY = "x";
  return { db: { config: {}, fail: false, appts: [], signs: 0 } };
});
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (table) => {
      const q = {
        select: () => q, gte: () => q, order: () => q, limit: () => q, not: () => q, eq: (_, v) => { q.key = v; return q; },
        maybeSingle: async () => (db.fail ? { data: null, error: new Error("caída") } : { data: q.key in db.config ? { value: db.config[q.key] } : null, error: null }),
        upsert: async (row) => { db.config[row.key] = row.value; return { error: null }; },
        then: (ok) => ok({ data: table === "appointments" ? db.appts : [], error: null }),
      };
      return q;
    },
    storage: { from: () => ({ createSignedUrls: async (paths) => { db.signs++; return { data: paths.map((path) => ({ path, signedUrl: `https://x/${path}`, error: null })) }; } }) },
  }),
}));
vi.mock("../../api/_lib/adminAuth.js", async (orig) => ({ ...(await orig()), requireAdmin: async () => ({ email: "prueba@ejemplo.com" }) }));

const { default: handler } = await import("../../api/appointments.js");
const call = async (method, body, query = { action: "blocks" }) => {
  const out = { status: 200, body: null };
  const res = { setHeader() {}, end() {}, status(s) { out.status = s; return res; }, json(b) { out.body = b; return res; } };
  await handler({ method, body, query, headers: {} }, res);
  return out;
};
const today = nowBogota().date;

describe("bloqueos en el servidor", () => {
  beforeEach(() => { db.config = {}; db.fail = false; });

  it("crea, cambia, no repite y quita", async () => {
    const a = await call("POST", { date: addDays(today, 3), to: addDays(today, 5), period: "full", reason: "Vacaciones" });
    expect(a.status).toBe(201);
    expect((await call("POST", { date: addDays(today, 3), to: addDays(today, 5), period: "full" })).status).toBe(409);
    const b = await call("PUT", { ...a.body, period: "hours", from: 10, until: 12 });
    expect(b.body).toMatchObject({ id: a.body.id, from: 10, until: 12, reason: "Vacaciones" });
    expect((await call("GET")).body).toHaveLength(1);
    expect((await call("DELETE", { id: a.body.id })).status).toBe(200);
    expect((await call("GET")).body).toHaveLength(0);
  });

  it("el mismo envío dos veces no duplica el bloqueo", async () => {
    const id = "0f8fad5b-d9cb-469f-a165-70867728950e", b = { id, date: addDays(today, 3), period: "full" };
    expect((await call("POST", b)).body.id).toBe(id);
    expect((await call("POST", b)).status).toBe(200);
    expect((await call("GET")).body).toHaveLength(1);
  });

  it("el panel trae todo y pide los comprobantes en una sola consulta", async () => {
    db.appts = [1, 2, 3].map((id) => ({ id, client_name: "Cliente", client_phone: "3000000000", service: "Lavada Esencial", date: today, time: "9:00", created_date: new Date().toISOString(), status: "confirmada", channel: "web", receipt_path: id < 3 ? `c${id}.jpg` : null }));
    const r = await call("GET", null, { action: "panel" });
    expect(r.status).toBe(200);
    expect(r.body.appts.map((a) => a.receipt_url)).toEqual(["https://x/c1.jpg", "https://x/c2.jpg", null]);
    expect(r.body.stats.d7.reservas).toBe(3);
    await call("GET", null, { action: "panel" });
    expect(db.signs).toBe(1);
    db.appts = [];
  });

  it("si no puede leer la lista no guarda, para no borrar los demás", async () => {
    db.config.blocked_slots = [{ id: "1", date: addDays(today, 3), period: "full" }];
    db.fail = true;
    expect((await call("POST", { date: addDays(today, 9), period: "full" })).status).toBe(503);
    expect(db.config.blocked_slots).toHaveLength(1);
  });

  it("con vacaciones largas, la página ofrece las primeras fechas libres después", async () => {
    db.config.blocked_slots = [{ id: "1", date: today, to: addDays(today, 25), period: "full" }];
    const r = await call("GET", null, { action: "availability", days: "14", hours: "3" });
    const free = r.body.days.filter((d) => d.slots.some((s) => s.free > 0));
    expect(free.length).toBeGreaterThan(5);
    expect(free[0].date > addDays(today, 25)).toBe(true);
  });
});

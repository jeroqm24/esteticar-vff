import { describe, it, expect } from "vitest";
import { freeAt, overbookedAfterInsert, availabilityText } from "../../api/_lib/cupos.js";

// Base de datos falsa con lo mínimo que usa cupos.js
const fakeDb = ({ appts = [], blocks = [], agenda = { bays: 2 } } = {}) => ({
  from(table) {
    const q = {
      select: () => q, gte: () => q, not: () => q, eq(k, v) { q.key = v; return q; },
      maybeSingle: async () => ({ data: table === "bot_config" ? { value: q.key === "agenda" ? agenda : blocks } : null }),
      then: (ok) => ok({ data: appts.filter((a) => !/cancel/.test(a.status || "")), error: null }),
    };
    return q;
  },
});

// Lunes 21 de diciembre de 2026 (día hábil, no festivo)
const DAY = "2026-12-21";
let n = 0;
const appt = (o) => ({ id: `id${++n}`, date: DAY, time: "09:00", service: "Lavada Esencial Carro", duration_hours: 3, status: "confirmada", created_date: "2026-12-18T10:00:00Z", ...o });

describe("cupos compartidos (página, panel y bot)", () => {
  it("con puestos libres deja reservar", async () => {
    expect(await freeAt(fakeDb({ appts: [appt()] }), DAY, "09:00", 3)).toBe(1);
  });

  it("con todos los puestos ocupados no deja reservar, aunque el trabajo empiece antes", async () => {
    const db = fakeDb({ appts: [appt({ time: "08:00" }), appt({ time: "09:00" })] });
    expect(await freeAt(db, DAY, "10:00", 3)).toBe(0);
  });

  it("un trabajo que termina antes libera el puesto", async () => {
    const db = fakeDb({ appts: [appt({ time: "08:00" }), appt({ time: "08:00" })] });
    expect(await freeAt(db, DAY, "11:00", 3)).toBe(2);
  });

  it("las canceladas y las entregadas no ocupan puesto", async () => {
    const db = fakeDb({ appts: [appt({ status: "cancelada" }), appt({ stage: "entregado" })] });
    expect(await freeAt(db, DAY, "09:00", 3)).toBe(2);
  });

  it("respeta los días que cierras desde el panel", async () => {
    const db = fakeDb({ blocks: [{ date: DAY, period: "morning" }] });
    expect(await freeAt(db, DAY, "09:00", 2)).toBe(0);
    expect(await freeAt(db, DAY, "13:00", 2)).toBe(2);
  });

  it("domingos, festivos y fuera de horario = sin cupo", async () => {
    const db = fakeDb();
    expect(await freeAt(db, "2026-12-20", "09:00", 1)).toBe(0); // domingo
    expect(await freeAt(db, "2026-12-25", "09:00", 1)).toBe(0); // Navidad
    expect(await freeAt(db, DAY, "18:00", 1)).toBe(0);
  });

  it("un trabajo de 2 días ocupa también el día siguiente", async () => {
    const db = fakeDb({ appts: [appt({ date: "2026-12-18", time: "08:00", duration_hours: 18 }), appt({ date: "2026-12-18", time: "08:00", duration_hours: 18 })] });
    expect(await freeAt(db, DAY, "09:00", 2)).toBe(0); // viernes 18 + sábado 19 + lunes 21
  });

  it("si dos reservan el último puesto en el mismo segundo, solo se queda la primera", async () => {
    const first = appt({ id: "a", created_date: "2026-12-18T10:00:00.100Z" });
    const second = appt({ id: "b", created_date: "2026-12-18T10:00:00.200Z" });
    const db = fakeDb({ appts: [appt({ created_date: "2026-12-17T09:00:00Z" }), first, second] });
    expect(await overbookedAfterInsert(db, first)).toBe(false);
    expect(await overbookedAfterInsert(db, second)).toBe(true);
  });

  it("el texto del bot solo ofrece horas libres de verdad", async () => {
    const out = await availabilityText(fakeDb(), { days: 7 });
    expect(out.availableBlocks).toBeGreaterThan(0);
    expect(out.text).not.toMatch(/dom /);
  });
});

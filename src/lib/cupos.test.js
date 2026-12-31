import { describe, it, expect } from "vitest";
import { cleanBlock, blockWhen, blockHoursText } from "./agenda.js";
import { freeAt, overbookedAfterInsert, availabilityText } from "../../api/_lib/cupos.js";

// Base de datos falsa con lo mínimo que usa cupos.js
const fakeDb = ({ appts = [], blocks = [], agenda = { bays: 2 } } = {}) => ({
  from(table) {
    const q = {
      select: () => q, gte: () => q, order: () => q, not: () => q, eq(k, v) { q.key = v; return q; },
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
    expect(await overbookedAfterInsert(db, first, 0)).toBe(false);
    expect(await overbookedAfterInsert(db, second, 0)).toBe(true);
  });

  it("el texto del bot solo ofrece horas libres de verdad", async () => {
    const out = await availabilityText(fakeDb(), { days: 7 });
    expect(out.availableBlocks).toBeGreaterThan(0);
    expect(out.text).not.toMatch(/dom /);
  });
});

describe("bloqueos del panel", () => {
  const at = (blocks, date, time, hrs = 1) => freeAt(fakeDb({ blocks }), date, time, hrs);

  it("unas horas: cierra solo ese rato", async () => {
    const b = [{ date: DAY, period: "hours", from: 10, until: 12 }];
    expect(await at(b, DAY, "09:00")).toBe(2);
    expect(await at(b, DAY, "10:00")).toBe(0);
    expect(await at(b, DAY, "11:00")).toBe(0);
    expect(await at(b, DAY, "12:00")).toBe(2);
    expect(await at(b, DAY, "09:00", 3)).toBe(2); // pausa corta: el trabajo sigue
    expect(await at([{ date: DAY, period: "hours", from: 10, until: 14 }], DAY, "09:00", 3)).toBe(0); // quedaría a medias
    expect(await at([{ date: DAY, period: "hours", from: 15, until: 17 }], DAY, "14:00", 3)).toBe(0); // cierran temprano
  });

  it("el almuerzo de todos los días no quita los trabajos largos", async () => {
    const b = [{ date: "2026-12-01", period: "hours", from: 12, until: 13, weekdays: [1, 2, 3, 4, 5, 6] }];
    expect(await at(b, DAY, "12:00")).toBe(0);
    expect(await at(b, DAY, "09:00", 5)).toBe(2);
    expect(await at(b, DAY, "08:00", 18)).toBe(2); // cerámico de 2 días
  });

  it("no ofrece un trabajo que dejaría el carro encerrado en las vacaciones", async () => {
    const b = [{ date: "2026-12-22", to: "2026-12-30", period: "full" }];
    expect(await at(b, DAY, "08:00", 9)).toBe(2);
    expect(await at(b, DAY, "08:00", 18)).toBe(0);
  });

  it("un rango cierra todos los días de en medio y nada más", async () => {
    const b = [{ date: "2026-12-28", to: "2026-12-30", period: "full" }];
    expect(await at(b, "2026-12-26", "09:00")).toBe(2);
    for (const d of ["2026-12-28", "2026-12-29", "2026-12-30"]) expect(await at(b, d, "09:00")).toBe(0);
    expect(await at(b, "2026-12-31", "09:00")).toBe(2);
  });

  it("cada semana: sin fecha final sigue siempre, con excepción de un día", async () => {
    const b = [{ date: DAY, period: "afternoon", weekdays: [1], skip: ["2027-01-04"] }];
    expect(await at(b, DAY, "14:00")).toBe(0);
    expect(await at(b, DAY, "09:00")).toBe(2);
    expect(await at(b, "2026-12-22", "14:00")).toBe(2);
    expect(await at(b, "2027-01-04", "14:00")).toBe(2);
    expect(await at(b, "2027-01-18", "14:00")).toBe(0);
  });

  it("un solo puesto: queda cupo en los demás", async () => {
    const b = [{ date: DAY, period: "full", bays: 1 }];
    expect(await at(b, DAY, "09:00")).toBe(1);
    expect(await freeAt(fakeDb({ blocks: b, appts: [appt()] }), DAY, "09:00", 1)).toBe(0);
  });

  it("los bloqueos guardados antes siguen sirviendo", async () => {
    expect(await at([{ id: "x", date: DAY, period: "full", reason: null }], DAY, "09:00")).toBe(0);
  });

  it("rechaza datos malos y limpia los buenos", () => {
    const cfg = { bays: 3 };
    expect(cleanBlock({ date: "2026-02-31", period: "full" }, cfg).error).toBeTruthy();
    expect(cleanBlock({ date: DAY, to: "2026-12-20", period: "full" }, cfg).error).toBeTruthy();
    expect(cleanBlock({ date: DAY, period: "hours", from: 12, until: 10 }, cfg).error).toBeTruthy();
    expect(cleanBlock({ date: DAY, period: "x" }, cfg).error).toBeTruthy();
    expect(cleanBlock({ date: DAY, to: DAY, period: "full", bays: 3, reason: " ", otro: 1 }, cfg).block).toEqual({ date: DAY, period: "full", reason: null });
    expect(cleanBlock({ date: DAY, period: "morning", weekdays: [3, 1, 3], bays: 1 }, cfg).block).toEqual({ date: DAY, period: "morning", reason: null, weekdays: [1, 3], bays: 1 });
  });

  it("se explica en palabras", () => {
    expect(blockWhen({ date: "2026-12-28", to: "2027-01-02", period: "full" })).toBe("lun 28 dic al sáb 2 ene");
    expect(blockWhen({ date: DAY, period: "full", weekdays: [1, 4] })).toBe("cada lunes y jueves");
    expect(blockWhen({ date: DAY, period: "full", weekdays: [1, 2, 3, 4, 5] })).toBe("de lunes a viernes");
    expect(blockHoursText({ period: "hours", from: 10, until: 13 })).toBe("de 10 a.m. a 1 p.m.");
  });
});

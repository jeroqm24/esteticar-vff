import { describe, it, expect } from "vitest";
import { SERVICES, COMBOS, BOT_TIMES } from "./constants.js";
import { hoursFromText, serviceHours, sumHours } from "./agenda.js";

// Tiempos del dueño (31 dic 2026), en horas. Un día de taller = 9 h.
const LIST = {
  "lavada-esencial-carro": 2, "lavada-esencial-moto": 2, "tratamiento-3en1-maquina": 4, "brillado-maquina": 2, "brillado-mano": 2,
  "mantenimiento-interior-cojineria": 18, "mantenimiento-interior-alfombrado": 18, "limpieza-motor": 0.5, "lavado-techo": 1,
  "lavado-cojineria": 9, "descontaminacion-vidrios": 3, "descontaminacion-panoramico": 0.75, "restauracion-farolas": 2,
  "recubrimiento-ceramico": 18, "recubrimiento-ceramico-moto": 18, "desmanchado": 0.75, "mantenimiento-plasticos": 0.5,
  "brillado-farolas-moto": 0.5, "restauracion-farola-moto": 1, "brillado-tanque-moto": 1.5, "descontaminacion-tuberia": 0.5,
};
const byId = (id) => SERVICES.find((s) => s.id === id);

describe("tiempos", () => {
  it.each(Object.entries(LIST))("%s", (id, h) => expect(hoursFromText(byId(id).time)).toBeCloseTo(h));

  it("entiende minutos, 1:30 y días", () => {
    expect(["45 minutos", "1:30-2 horas", "1:30 horas", "3-4 horas", "2 días", ""].map(hoursFromText)).toEqual([0.75, 2, 1.5, 4, 18, 0]);
  });

  it("la agenda aparta horas completas y suma los minutos antes de redondear", () => {
    expect(serviceHours("Limpieza Técnica de Motor", SERVICES)).toBe(1);
    expect(serviceHours("Brillado de Tanque + Descontaminación de Tubería", SERVICES)).toBe(2);
    expect(serviceHours("Lavada Esencial", SERVICES)).toBe(2);
    expect(serviceHours("Algo desconocido", SERVICES)).toBe(3);
    expect(sumHours([])).toBe(1);
  });

  it("página y servidor calculan las mismas horas", () => {
    for (const s of SERVICES.filter((x) => !x.retired)) expect(serviceHours(s.name, SERVICES), s.name).toBe(sumHours([s]));
  });

  it("los combos por horas apartan lo que suman sus servicios", () => {
    for (const c of COMBOS.filter((x) => /hora/.test(x.time))) expect(sumHours([c]), c.name).toBe(sumHours(c.items.map(byId)));
  });

  it("los bots dicen los tiempos del catálogo", () => {
    expect(BOT_TIMES).toContain("Tratamiento 3 en 1 a Máquina: 3 a 4 horas");
    expect(BOT_TIMES).toContain("Limpieza Técnica de Motor: 30 minutos");
  });
});

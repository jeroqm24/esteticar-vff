import { describe, it, expect } from "vitest";
import { SERVICES, OFFER, COMBOS, BOT_SERVICES, VEHICLE_LABEL, priceOn, regularOn, sizeOf } from "./constants.js";

// Lista de precios del dueño (30 dic 2026): [carro o moto, camioneta, 7 puestos]
const LIST = {
  "lavada-esencial-carro": [55000, 65000], "lavada-esencial-moto": [55000], "tratamiento-3en1-maquina": [420000, 450000],
  "brillado-maquina": [120000, 150000], "brillado-mano": [80000, 90000],
  "mantenimiento-interior-cojineria": [350000, 400000, 450000], "mantenimiento-interior-alfombrado": [390000, 450000, 500000],
  "limpieza-motor": [40000], "lavado-techo": [65000], "lavado-cojineria": [249000, 249000, 280000],
  "descontaminacion-vidrios": [280000], "descontaminacion-panoramico": [75000], "restauracion-farolas": [220000],
  "porcelanizado": [750000, 850000, 900000], "desmanchado": [80000, 100000], "mantenimiento-plasticos": [40000],
  "brillado-farolas-moto": [35000], "restauracion-farola-moto": [65000], "brillado-tanque-moto": [50000], "descontaminacion-tuberia": [59000],
};

describe("precios", () => {
  it.each(Object.entries(LIST))("%s", (id, [car, truck = car, seven = truck]) => {
    const s = SERVICES.find((x) => x.id === id);
    expect([priceOn(s, "car"), priceOn(s, "truck"), priceOn(s, "seven")]).toEqual([car, truck, seven]);
    expect(s.priceDisplay).toBe("$" + car.toLocaleString("es-CO"));
  });

  it("todos los combos ahorran en cualquier tamaño y el Como Nuevo vale 829.000", () => {
    for (const c of COMBOS) for (const v of ["car", "truck", "seven"]) expect(regularOn(c, v)).toBeGreaterThan(priceOn(c, v));
    const c = COMBOS.find((x) => x.id === "combo-como-nuevo");
    expect([c.price, regularOn(c, "car")]).toEqual([829000, 949000]);
  });

  it("ningún combo baja más que el Como Nuevo (13 %), en ningún tamaño", () => {
    for (const c of COMBOS) for (const v of c.category === "moto" ? ["moto"] : ["car", "truck", "seven"]) {
      expect(Math.round((1 - priceOn(c, v) / regularOn(c, v)) * 100), `${c.name} ${v}`).toBeLessThanOrEqual(13);
    }
  });

  it("el tamaño guardado en la reserva se vuelve a leer igual al cobrar", () => {
    for (const v of ["car", "truck", "seven", "moto"]) expect(sizeOf(VEHICLE_LABEL[v])).toBe(v);
  });

  it("los bots dicen el precio del catálogo", () => {
    expect(BOT_SERVICES.find((s) => s.name === "Porcelanizado" && s.vehicle === "car").price).toBe("$750.000 (camioneta $850.000, 7 puestos $900.000) · 2 días");
  });

  it("lo retirado no se vende ni lo dicen los bots, pero las citas viejas conservan sus datos", () => {
    for (const id of ["tratamiento-3en1-manual", "lavado-chasis", "tratamiento-3en1-manual-moto", "tratamiento-3en1-maquina-moto"]) {
      expect(OFFER.some((s) => s.id === id)).toBe(false);
      expect(SERVICES.some((s) => s.id === id)).toBe(true);
    }
    for (const c of COMBOS) for (const i of c.items) expect(OFFER.some((s) => s.id === i)).toBe(true);
    expect(BOT_SERVICES.some((s) => /Manual|Chasis/.test(s.name))).toBe(false);
  });

  it("el cerámico va siempre con cotización", () => {
    for (const s of OFFER.filter((x) => x.id.startsWith("recubrimiento-ceramico"))) expect([s.cotizacion, s.price]).toEqual([true, 0]);
  });
});

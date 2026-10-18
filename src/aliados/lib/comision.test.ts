import { describe, expect, it } from "vitest";
import {
  calcularComision, esPlacaValida, estadoPago, normalizarPlaca, placaParcial,
  porPagar, resumenWhatsApp, totalesMes, type FilaCuenta,
} from "./comision";

const fila = (p: Partial<FilaCuenta>): FilaCuenta => ({
  mecanico_id: "m1", codigo: "EC-01", nombre: "Carlos", taller: "Taller X", telefono: null,
  activo: true, carros: 0, ventas: 0, comision: 0, pagado: null, fecha_pago: null, ...p,
});

describe("calcularComision", () => {
  it("aplica el porcentaje y redondea a pesos", () => {
    expect(calcularComision(350000, 10)).toBe(35000);
    expect(calcularComision(49000, 10)).toBe(4900);
    expect(calcularComision(59000, 7.5)).toBe(4425);
    expect(calcularComision(49999, 10)).toBe(5000);
  });
  it("devuelve 0 con valores no válidos", () => {
    expect(calcularComision(0, 10)).toBe(0);
    expect(calcularComision(-1000, 10)).toBe(0);
    expect(calcularComision(100000, 0)).toBe(0);
    expect(calcularComision(Number.NaN, 10)).toBe(0);
  });
});

describe("placas", () => {
  it("normaliza espacios, guiones y minúsculas", () => {
    expect(normalizarPlaca("abc-123")).toBe("ABC123");
    expect(normalizarPlaca(" abc 12d ")).toBe("ABC12D");
  });
  it("acepta carro y moto, rechaza lo demás", () => {
    expect(esPlacaValida("ABC123")).toBe(true);
    expect(esPlacaValida("abc12d")).toBe(true);
    expect(esPlacaValida("AB123")).toBe(false);
    expect(esPlacaValida("1BC123")).toBe(false);
    expect(esPlacaValida("ABC1234")).toBe(false);
  });
  it("oculta los números para el mecánico", () => {
    expect(placaParcial("abc-123")).toBe("ABC***");
  });
});

describe("estado de pago", () => {
  it("distingue pendiente, pagado y parcial", () => {
    expect(estadoPago({ comision: 0, pagado: null })).toBe("sin_movimiento");
    expect(estadoPago({ comision: 10000, pagado: null })).toBe("pendiente");
    expect(estadoPago({ comision: 10000, pagado: 10000 })).toBe("pagado");
    expect(estadoPago({ comision: 15000, pagado: 10000 })).toBe("pagado_parcial");
  });
  it("calcula lo que falta por pagar", () => {
    expect(porPagar({ comision: 15000, pagado: 10000 })).toBe(5000);
    expect(porPagar({ comision: 10000, pagado: null })).toBe(10000);
    expect(porPagar({ comision: 10000, pagado: 10000 })).toBe(0);
  });
});

describe("totales y resumen", () => {
  const filas = [
    fila({ codigo: "EC-01", nombre: "Carlos", carros: 2, ventas: 450000, comision: 45000, pagado: 45000 }),
    fila({ mecanico_id: "m2", codigo: "EC-02", nombre: "Andrés", carros: 1, ventas: 49000, comision: 4900 }),
    fila({ mecanico_id: "m3", codigo: "EC-03", nombre: "Luis" }),
  ];
  it("suma carros, ventas, comisiones y por pagar", () => {
    expect(totalesMes(filas)).toEqual({ carros: 3, ventas: 499000, comisiones: 49900, porPagar: 4900 });
  });
  it("arma el texto para WhatsApp solo con quienes tuvieron carros", () => {
    const txt = resumenWhatsApp("EstetiCar", "2026-10", filas);
    expect(txt).toContain("*EstetiCar · Aliados · octubre 2026*");
    expect(txt).toContain("• EC-01 Carlos: 2 carros · $45.000 · ✅ pagado");
    expect(txt).toContain("• EC-02 Andrés: 1 carro · $4.900 · ⏳ pendiente");
    expect(txt).not.toContain("Luis");
    expect(txt).toContain("Por pagar: $4.900");
  });
});

import { formatCOP, nombreMes } from "./formato";

/** Misma fórmula que aliados_registrar_referido en SQL: round(valor × pct / 100). */
export function calcularComision(valor: number, pct: number): number {
  if (!Number.isFinite(valor) || !Number.isFinite(pct) || valor <= 0 || pct <= 0) return 0;
  return Math.round((valor * pct) / 100);
}

export function normalizarPlaca(placa: string): string {
  return placa.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

/** Carro ABC123 o moto ABC12D. */
export function esPlacaValida(placa: string): boolean {
  return /^[A-Z]{3}[0-9]{2}[0-9A-Z]$/.test(normalizarPlaca(placa));
}

/** "ABC123" → "ABC***" (lo que puede ver un mecánico). */
export function placaParcial(placa: string): string {
  const p = normalizarPlaca(placa);
  return p.length < 3 ? p : `${p.slice(0, 3)}***`;
}

export interface FilaCuenta {
  mecanico_id: string;
  codigo: string;
  nombre: string;
  taller: string | null;
  telefono: string | null;
  activo: boolean;
  carros: number;
  ventas: number;
  comision: number;
  pagado: number | null;
  fecha_pago: string | null;
}

export type EstadoPago = "sin_movimiento" | "pendiente" | "pagado" | "pagado_parcial";

/** Pagado parcial: se marcó pagado y después entraron más referidos en ese mes. */
export function estadoPago(f: Pick<FilaCuenta, "comision" | "pagado">): EstadoPago {
  if (f.pagado == null) return f.comision > 0 ? "pendiente" : "sin_movimiento";
  return f.comision > f.pagado ? "pagado_parcial" : "pagado";
}

export function porPagar(f: Pick<FilaCuenta, "comision" | "pagado">): number {
  return Math.max(0, f.comision - (f.pagado ?? 0));
}

export interface TotalesMes {
  carros: number;
  ventas: number;
  comisiones: number;
  porPagar: number;
}

export function totalesMes(filas: FilaCuenta[]): TotalesMes {
  return filas.reduce<TotalesMes>(
    (t, f) => ({
      carros: t.carros + f.carros,
      ventas: t.ventas + f.ventas,
      comisiones: t.comisiones + f.comision,
      porPagar: t.porPagar + porPagar(f),
    }),
    { carros: 0, ventas: 0, comisiones: 0, porPagar: 0 },
  );
}

export function resumenWhatsApp(negocio: string, mes: string, filas: FilaCuenta[]): string {
  const conMovimiento = filas.filter((f) => f.carros > 0);
  const t = totalesMes(conMovimiento);
  const lineas = conMovimiento.map((f) => {
    const estado = estadoPago(f);
    const marca = estado === "pagado" ? "✅ pagado" : estado === "pagado_parcial" ? `⏳ faltan ${formatCOP(porPagar(f))}` : "⏳ pendiente";
    return `• ${f.codigo} ${f.nombre}: ${f.carros} ${f.carros === 1 ? "carro" : "carros"} · ${formatCOP(f.comision)} · ${marca}`;
  });
  return [
    `*${negocio} · Aliados · ${nombreMes(mes)}*`,
    "",
    ...(lineas.length ? lineas : ["Sin referidos este mes."]),
    "",
    `Carros: ${t.carros} · Ventas: ${formatCOP(t.ventas)}`,
    `Comisiones: ${formatCOP(t.comisiones)} · Por pagar: ${formatCOP(t.porPagar)}`,
  ].join("\n");
}

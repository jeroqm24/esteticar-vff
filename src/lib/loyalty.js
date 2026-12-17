// Tarjeta de fidelidad Esteticar.
// Reglas (definidas por el dueño):
//  · Cada servicio ENTREGADO suma un sello (cualquier servicio).
//  · La tarjeta es por cliente (celular, últimos 10 dígitos).
//  · Con 10 sellos, la siguiente visita trae una Lavada Esencial gratis
//    (si pide otro servicio, se descuenta su valor).
//  · Cuenta solo desde LOYALTY_START (lo anterior no suma).
// No hay contadores guardados: todo se calcula de las citas, así que borrar,
// cancelar o devolver una cita corrige la tarjeta sola.

export const LOYALTY = {
  goal: 10,
  start: "2026-12-17",
  reward: "Lavada Esencial",
  rewardValue: 49000,
};

export const phoneKey = (p) => String(p || "").replace(/\D/g, "").slice(-10);

const cancelled = (a) => /cancel/i.test(a?.status || "");
/** ¿Esta cita usa el premio de la tarjeta? */
export const isRedeemed = (a) => a?.attribution?.loyalty?.redeemed === true;

/**
 * Estado de la tarjeta a partir de las citas de UN cliente.
 * isoOf(a) debe devolver la fecha AAAA-MM-DD de la cita.
 */
export function loyaltyCard(appts, isoOf) {
  let stamps = 0, used = 0;
  for (const a of appts || []) {
    if (cancelled(a)) continue;
    if (isRedeemed(a)) { used++; continue; } // la visita gratis no suma sello
    const iso = isoOf(a);
    if (a.stage === "entregado" && iso && iso >= LOYALTY.start) stamps++;
  }
  const earned = Math.floor(stamps / LOYALTY.goal);
  const available = Math.max(0, earned - used);
  return {
    goal: LOYALTY.goal,
    stamps,                       // sellos totales desde el inicio
    progress: stamps % LOYALTY.goal, // sellos en la tarjeta actual (0–9)
    available,                    // premios listos para usar
    used,                         // premios ya usados (o apartados en una cita)
    reward: LOYALTY.reward,
    rewardValue: LOYALTY.rewardValue,
  };
}

/** Tarjetas de todos los clientes: Map(celular → tarjeta). */
export function loyaltyByPhone(appts, isoOf) {
  const groups = new Map();
  for (const a of appts || []) {
    const k = phoneKey(a.client_phone);
    if (k.length < 7) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(a);
  }
  const out = new Map();
  for (const [k, list] of groups) out.set(k, loyaltyCard(list, isoOf));
  return out;
}

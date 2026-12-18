import { describe, it, expect } from "vitest";
import { loyaltyCard, loyaltyByPhone, LOYALTY } from "./loyalty";

const iso = (a) => a.iso;
let n = 0;
const visit = (o = {}) => ({ id: ++n, client_phone: "3001234567", channel: "web", stage: "entregado", status: "confirmada", iso: "2026-12-20", ...o });
const many = (k, o) => Array.from({ length: k }, () => visit(o));

describe("tarjeta de fidelidad", () => {
  it("cliente nuevo: arranca con el sello de regalo (1 de 10)", () => {
    expect(loyaltyCard([], iso)).toMatchObject({ stamps: 0, welcome: 1, progress: 1, available: 0 });
  });

  it("solo suman servicios entregados", () => {
    const c = loyaltyCard([visit(), visit({ stage: "en_proceso" }), visit({ stage: "agendado" }), visit({ stage: "listo" })], iso);
    expect(c).toMatchObject({ stamps: 1, progress: 2 });
  });

  it("solo suman las reservas hechas en la página web", () => {
    const c = loyaltyCard([visit(), visit({ channel: "whatsapp" }), visit({ channel: "manual" }), visit({ channel: null })], iso);
    expect(c.stamps).toBe(1);
  });

  it("reservas web sin entregar quedan como sellos por llegar", () => {
    expect(loyaltyCard([visit(), visit({ stage: "agendado" }), visit({ stage: "en_proceso" })], iso)).toMatchObject({ stamps: 1, pending: 2 });
  });

  it("una reserva con el pago rechazado no queda como sello por llegar", () => {
    expect(loyaltyCard([visit({ stage: "agendado", payment_status: "rechazado" }), visit({ stage: "agendado", payment_status: "por_revisar" })], iso)).toMatchObject({ stamps: 0, pending: 1 });
  });

  it("las canceladas no suman", () => {
    expect(loyaltyCard([visit(), visit({ status: "cancelada" })], iso).stamps).toBe(1);
  });

  it("lo entregado antes del inicio no cuenta", () => {
    expect(loyaltyCard([visit({ iso: "2026-12-16" }), visit({ iso: LOYALTY.start })], iso).stamps).toBe(1);
  });

  it("con 9 servicios + el regalo hay premio", () => {
    expect(loyaltyCard(many(8), iso)).toMatchObject({ available: 0, progress: 9 });
    const c = loyaltyCard(many(9), iso);
    expect(c).toMatchObject({ stamps: 9, available: 1, progress: 0, welcome: 0 });
  });

  it("al usar el premio la tarjeta arranca de nuevo y la visita gratis no suma sello", () => {
    const free = visit({ attribution: { loyalty: { redeemed: true } } });
    const c = loyaltyCard([...many(9), free], iso);
    expect(c).toMatchObject({ stamps: 9, available: 0, used: 1, progress: 0, welcome: 0 });
  });

  it("después del premio sigue sumando", () => {
    const free = visit({ attribution: { loyalty: { redeemed: true } } });
    expect(loyaltyCard([...many(12), free], iso)).toMatchObject({ progress: 3, available: 0 });
  });

  it("un premio cancelado vuelve a la tarjeta", () => {
    const free = visit({ status: "cancelada", attribution: { loyalty: { redeemed: true } } });
    expect(loyaltyCard([...many(9), free], iso).available).toBe(1);
  });

  it("la segunda tarjeta ya no trae regalo: 19 servicios = 2 premios", () => {
    expect(loyaltyCard(many(18), iso).available).toBe(1);
    expect(loyaltyCard(many(19), iso).available).toBe(2);
  });

  it("agrupa por celular sin importar el formato", () => {
    const m = loyaltyByPhone([visit({ client_phone: "+57 300 123 4567" }), visit({ client_phone: "573001234567" }), visit({ client_phone: "3109998877" })], iso);
    expect(m.get("3001234567").stamps).toBe(2);
    expect(m.get("3109998877").stamps).toBe(1);
  });
});

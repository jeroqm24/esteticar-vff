import { describe, it, expect } from "vitest";
import { loyaltyCard, loyaltyByPhone, LOYALTY } from "./loyalty";

const iso = (a) => a.iso;
let n = 0;
const visit = (o = {}) => ({ id: ++n, client_phone: "3001234567", channel: "web", stage: "entregado", status: "confirmada", iso: "2026-12-20", ...o });
const many = (k, o) => Array.from({ length: k }, () => visit(o));

describe("tarjeta de fidelidad", () => {
  it("cliente nuevo: 0 de 10", () => {
    expect(loyaltyCard([], iso)).toMatchObject({ stamps: 0, progress: 0, available: 0 });
  });

  it("solo suman servicios entregados", () => {
    const c = loyaltyCard([visit(), visit({ stage: "en_proceso" }), visit({ stage: "agendado" }), visit({ stage: "listo" })], iso);
    expect(c).toMatchObject({ stamps: 1, progress: 1 });
  });

  it("solo suman las reservas hechas en la página web", () => {
    const c = loyaltyCard([visit(), visit({ channel: "whatsapp" }), visit({ channel: "manual" }), visit({ channel: null })], iso);
    expect(c.stamps).toBe(1);
  });

  it("reservas web sin entregar quedan como sellos por llegar", () => {
    expect(loyaltyCard([visit(), visit({ stage: "agendado" }), visit({ stage: "en_proceso" })], iso)).toMatchObject({ stamps: 1, pending: 2 });
  });

  it("las canceladas no suman", () => {
    expect(loyaltyCard([visit(), visit({ status: "cancelada" })], iso).stamps).toBe(1);
  });

  it("lo entregado antes del inicio no cuenta", () => {
    expect(loyaltyCard([visit({ iso: "2026-12-16" }), visit({ iso: LOYALTY.start })], iso).stamps).toBe(1);
  });

  it("con 10 sellos hay premio y la tarjeta se ve llena", () => {
    const c = loyaltyCard(many(10), iso);
    expect(c).toMatchObject({ stamps: 10, available: 1, progress: 0 });
  });

  it("al usar el premio la tarjeta arranca de nuevo y la visita gratis no suma sello", () => {
    const free = visit({ attribution: { loyalty: { redeemed: true } } });
    const c = loyaltyCard([...many(10), free], iso);
    expect(c).toMatchObject({ stamps: 10, available: 0, used: 1, progress: 0 });
  });

  it("después del premio sigue sumando", () => {
    const free = visit({ attribution: { loyalty: { redeemed: true } } });
    expect(loyaltyCard([...many(13), free], iso)).toMatchObject({ progress: 3, available: 0 });
  });

  it("un premio cancelado vuelve a la tarjeta", () => {
    const free = visit({ status: "cancelada", attribution: { loyalty: { redeemed: true } } });
    expect(loyaltyCard([...many(10), free], iso).available).toBe(1);
  });

  it("20 sellos sin usar = 2 premios", () => {
    expect(loyaltyCard(many(20), iso).available).toBe(2);
  });

  it("agrupa por celular sin importar el formato", () => {
    const m = loyaltyByPhone([visit({ client_phone: "+57 300 123 4567" }), visit({ client_phone: "573001234567" }), visit({ client_phone: "3109998877" })], iso);
    expect(m.get("3001234567").stamps).toBe(2);
    expect(m.get("3109998877").stamps).toBe(1);
  });
});

import React from "react";

// Tarjeta de fidelidad Esteticar: 10 sellos → la siguiente Lavada Esencial es gratis.
// Se usa igual en la página del cliente ("Mi carro") y en el panel.

const Gift = (p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
    <rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v7.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V12M12 8v12.5" />
    <path d="M12 8S10.6 3.5 8 3.5a2.25 2.25 0 0 0 0 4.5h4ZM12 8s1.4-4.5 4-4.5a2.25 2.25 0 0 1 0 4.5h-4Z" />
  </svg>
);

const Stamp = ({ filled, n, last, fresh, coming, gift }) => (
  <div className="flex w-full flex-col items-center gap-1">
  <div
    className={`relative flex aspect-square w-full max-w-[54px] items-center justify-center rounded-full ${
      filled
        ? "bg-[#D4A017] text-[#141210] shadow-[0_6px_16px_-8px_rgba(212,160,23,0.8)]"
        : coming
          ? "border-2 border-dashed border-[#D4A017] bg-[#D4A017]/10 text-[#D4A017] animate-pulse"
          : last
          ? "border-[1.5px] border-[#D4A017]/60 text-[#D4A017]"
          : "border-[1.5px] border-dashed border-white/[0.18] text-white/35"
    } ${fresh ? "animate-[stampIn_.45s_cubic-bezier(.2,1.4,.4,1)_both]" : ""}`}
    aria-hidden
  >
    {gift && <span className="absolute inset-[3px] rounded-full border border-dashed border-[#141210]/35" />}
    {filled && last ? (
      <Gift className="h-[46%] w-[46%]" />
    ) : filled ? (
      <svg viewBox="0 0 24 24" className="h-[44%] w-[44%]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    ) : last ? (
      <Gift className="h-[42%] w-[42%]" />
    ) : (
      <span className="font-heading text-[13px] font-bold tabular-nums">{n}</span>
    )}
  </div>
  {gift && <span className="text-[10px] font-semibold leading-none text-[#D4A017]">Regalo</span>}
  </div>
);

// coming: sellos de reservas web que aún no se entregan (se muestran punteados en dorado)
export default function LoyaltyCard({ card, name, coming = 0, className = "" }) {
  if (!card) return null;
  const { goal, progress, available, stamps, welcome = 0 } = card;
  const ready = available > 0;
  const shown = ready ? goal : progress; // con premio listo la tarjeta se ve llena
  const left = goal - progress;
  const soon = ready ? 0 : Math.min(coming, goal - progress);
  return (
    <section
      className={`relative overflow-hidden rounded-[24px] bg-[#141210] p-5 text-white sm:p-6 ${className}`}
      aria-label={`Tarjeta de fidelidad: ${shown} de ${goal} sellos${ready ? ", premio disponible" : ""}`}
    >
      <style>{`@keyframes stampIn{0%{transform:scale(.4);opacity:0}100%{transform:scale(1);opacity:1}}`}</style>
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D4A017]">Tarjeta Esteticar</p>
          <p className="mt-1.5 font-heading text-[22px] font-extrabold leading-tight tracking-[-0.02em]">
            {name ? `${name}, ` : ""}
            {ready ? "tu próxima Lavada Esencial es gratis" : `llevas ${progress} de ${goal}`}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-white/10 px-3 py-1 font-heading text-[14px] font-bold tabular-nums">
          {shown}/{goal}
        </span>
      </div>

      <div className="relative mt-5 grid grid-cols-5 justify-items-center gap-x-2 gap-y-2.5 sm:gap-x-3">
        {Array.from({ length: goal }, (_, i) => (
          <Stamp key={i} n={i + 1} filled={i < shown} coming={i >= shown && i < shown + soon} last={i === goal - 1} gift={!ready && i < welcome} fresh={i === shown - 1 && i >= welcome} />
        ))}
      </div>

      <p className="relative mt-5 text-[14px] leading-relaxed text-white/70">
        {ready
          ? available > 1
            ? `Tienes ${available} Lavadas Esenciales gratis. Se aplican en tus próximas visitas.`
            : "Completaste tu tarjeta. La aplicamos en tu próxima visita."
          : welcome > 0 && stamps === 0
            ? `El primer sello ya te lo pusimos nosotros. ${soon > 0 ? (soon === 1 ? "Tu reserva suma el siguiente" : `Tus reservas suman ${soon} más`) + " cuando te entreguemos el vehículo" : "Cada servicio que reserves por esta página suma otro"}. Con 10 sellos, tu siguiente Lavada Esencial es gratis.`
          : soon > 0
            ? `${soon === 1 ? "Tu reserva suma un sello" : `Tus reservas suman ${soon} sellos`} cuando te entreguemos el vehículo. Con 10, tu siguiente Lavada Esencial es gratis.`
          : progress === 0 && stamps === 0
            ? "Cada servicio que reserves por esta página suma un sello. Con 10, la siguiente Lavada Esencial va por nuestra cuenta."
            : `Te ${left === 1 ? "falta 1 servicio" : `faltan ${left} servicios`} para tu Lavada Esencial gratis.`}
      </p>
    </section>
  );
}

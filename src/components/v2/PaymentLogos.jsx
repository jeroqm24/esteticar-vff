import React from "react";

// Medios de pago con sus logos (archivos en /public/pagos).
// size: "lg" para la página, "sm" para la reserva.

const Tile = ({ children, label, sm }) => (
  <li title={label}
    className={`flex items-center justify-center rounded-xl bg-white ring-1 ring-[#141210]/10 ${sm ? "h-10 min-w-[64px] px-3" : "h-14 px-2 sm:h-16"}`}>
    {children}
    <span className="sr-only">{label}</span>
  </li>
);

export default function PaymentLogos({ size = "lg", className = "" }) {
  const sm = size === "sm";
  const h = sm ? "h-4" : "h-5 sm:h-6";
  return (
    <ul aria-label="Medios de pago" className={`${sm ? "flex flex-wrap gap-2" : "grid max-w-[620px] grid-cols-3 gap-2 sm:grid-cols-5"} ${className}`}>
      <Tile label="Nequi" sm={sm}><img src="/pagos/nequi.svg" alt="" className={`${h} w-auto`} /></Tile>
      <Tile label="Daviplata" sm={sm}>
        <span className={`font-heading font-extrabold tracking-[-0.02em] text-[#141210] ${sm ? "text-[14px]" : "text-[16px] sm:text-[17px]"}`}>Daviplata</span>
      </Tile>
      <Tile label="Bre-B" sm={sm}><img src="/pagos/breb.png" alt="" className={`${sm ? "h-6" : "h-8 sm:h-9"} w-auto rounded-md`} /></Tile>
      <Tile label="Tarjeta débito y crédito: Visa y Mastercard" sm={sm}>
        <span className={`flex items-center gap-2`}>
          <img src="/pagos/visa.svg" alt="" className={`${sm ? "h-3" : "h-3.5 sm:h-4"} w-auto`} />
          <img src="/pagos/mastercard.svg" alt="" className={`${sm ? "h-5" : "h-6 sm:h-7"} w-auto`} />
        </span>
      </Tile>
      <Tile label="Efectivo" sm={sm}>
        <span className={`flex items-center gap-2 font-semibold text-[#141210] ${sm ? "text-[13px]" : "text-[15px] sm:text-[16px]"}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={sm ? "h-4 w-4" : "h-5 w-5"} fill="none" stroke="#1F8A4C" strokeWidth="1.8">
            <rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" />
          </svg>
          Efectivo
        </span>
      </Tile>
    </ul>
  );
}

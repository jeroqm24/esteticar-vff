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
    <ul aria-label="Medios de pago" className={`${sm ? "flex flex-wrap gap-2" : "grid max-w-[520px] grid-cols-2 gap-2 sm:grid-cols-4"} ${className}`}>
      <Tile label="Nequi" sm={sm}><img src="/pagos/nequi.svg" alt="" width="104" height="33" className={`${h} w-auto`} /></Tile>
      <Tile label="Daviplata" sm={sm}>
        <span className={`font-heading font-extrabold tracking-[-0.02em] text-[#141210] ${sm ? "text-[14px]" : "text-[16px] sm:text-[17px]"}`}>Daviplata</span>
      </Tile>
      <Tile label="Bre-B" sm={sm}><img src="/pagos/breb.webp" alt="" width="180" height="90" loading="lazy" decoding="async" className={`loaded ${sm ? "h-6" : "h-8 sm:h-9"} w-auto rounded-md`} /></Tile>
      <Tile label="Tarjeta débito y crédito: Visa y Mastercard" sm={sm}>
        <span className={`flex items-center gap-2`}>
          <img src="/pagos/visa.svg" alt="" width="1000" height="325" className={`${sm ? "h-3" : "h-3.5 sm:h-4"} w-auto`} />
          <img src="/pagos/mastercard.svg" alt="" width="1000" height="618" className={`${sm ? "h-5" : "h-6 sm:h-7"} w-auto`} />
        </span>
      </Tile>
    </ul>
  );
}

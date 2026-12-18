import React from "react";
import { I, btnDark } from "./shared";

// "Así de fácil reservas": tres pasos con dibujos propios (estilo app, colores de la marca).
const INK = "#141210";
const GOLD = "#D4A017";
const SOFT = "#EFE6D3";

const Phone = () => (
  <svg viewBox="0 0 240 180" className="h-full w-full" aria-hidden="true">
    <circle cx="120" cy="98" r="72" fill={SOFT} />
    <rect x="80" y="20" width="80" height="148" rx="17" fill={INK} />
    <rect x="86" y="32" width="68" height="128" rx="11" fill="#fff" />
    <rect x="109" y="24" width="22" height="4" rx="2" fill="#3a352f" />
    {[44, 108].map((y) => (
      <g key={y}>
        <rect x="92" y={y} width="56" height="26" rx="7" fill="#F7F5F0" />
        <rect x="96" y={y + 5} width="16" height="16" rx="4" fill="#d9d0c0" />
        <rect x="116" y={y + 7} width="26" height="4" rx="2" fill={INK} />
        <rect x="116" y={y + 15} width="17" height="4" rx="2" fill="#bdb4a6" />
      </g>
    ))}
    <rect x="92" y="76" width="56" height="26" rx="7" fill="#FFF4D6" stroke={GOLD} strokeWidth="2" />
    <rect x="96" y="81" width="16" height="16" rx="4" fill={GOLD} opacity="0.45" />
    <rect x="116" y="83" width="18" height="4" rx="2" fill={INK} />
    <rect x="116" y="91" width="12" height="4" rx="2" fill="#bdb4a6" />
    <circle cx="140" cy="89" r="7" fill={GOLD} />
    <path d="m136.6 89.2 2.3 2.3 4.4-4.6" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="92" y="140" width="56" height="13" rx="6.5" fill={GOLD} />
    <circle cx="164" cy="112" r="16" fill="none" stroke={GOLD} strokeWidth="2.5" opacity="0.35" />
    <circle cx="164" cy="112" r="8" fill={GOLD} opacity="0.55" />
  </svg>
);

const Calendar = () => (
  <svg viewBox="0 0 240 180" className="h-full w-full" aria-hidden="true">
    <circle cx="120" cy="98" r="72" fill={SOFT} />
    <rect x="52" y="38" width="136" height="116" rx="16" fill="#fff" stroke={INK} strokeWidth="3" />
    <path d="M52 54a16 16 0 0 1 16-16h104a16 16 0 0 1 16 16v12H52Z" fill={INK} />
    <rect x="82" y="26" width="7" height="22" rx="3.5" fill={INK} />
    <rect x="151" y="26" width="7" height="22" rx="3.5" fill={INK} />
    {[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => (
      <rect key={`${r}${c}`} x={66 + c * 23} y={78 + r * 17} width="13" height="9" rx="3" fill={r === 1 && c === 2 ? "none" : "#E6E0D4"} />
    )))}
    <circle cx="118.5" cy="99.5" r="11" fill={GOLD} />
    <path d="m113.5 99.8 3.4 3.4 6.4-6.6" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="182" cy="142" r="25" fill={GOLD} stroke={INK} strokeWidth="3" />
    <text x="182" y="148" textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="800" fontSize="16" fill={INK}>10%</text>
  </svg>
);

const Delivery = () => (
  <svg viewBox="0 0 240 180" className="h-full w-full" aria-hidden="true">
    <circle cx="120" cy="98" r="72" fill={SOFT} />
    {/* casa */}
    <path d="M30 104 56 82l26 22" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="37" y="101" width="38" height="44" rx="4" fill="#fff" stroke={INK} strokeWidth="3" />
    <rect x="50" y="120" width="12" height="25" rx="2" fill={GOLD} />
    {/* recorrido */}
    <path d="M82 140c22 4 26-26 50-22" fill="none" stroke={INK} strokeWidth="2.5" strokeDasharray="5 6" strokeLinecap="round" />
    {/* carro */}
    <path d="M110 140v-12q0-7 7-9l15-4 15-15q4-4 10-4h28q6 0 10 4l15 15q9 3 9 11v14q0 5-5 5H115q-5 0-5-5Z" fill={INK} />
    <path d="M146 115l10-10q2-2 5-2h9v12Z" fill="#F7F5F0" />
    <path d="M175 103h9q3 0 5 2l10 10h-24Z" fill="#F7F5F0" />
    <rect x="208" y="124" width="9" height="6" rx="2" fill={GOLD} />
    {[134, 194].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy="146" r="11" fill={INK} stroke="#F7F5F0" strokeWidth="3" />
        <circle cx={cx} cy="146" r="4" fill="#F7F5F0" />
      </g>
    ))}
    {/* ubicación en vivo */}
    <path d="M165 88s-17-15-17-28a17 17 0 0 1 34 0c0 13-17 28-17 28Z" fill={GOLD} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    <circle cx="165" cy="60" r="6" fill="#fff" />
    <circle cx="196" cy="44" r="6" fill="#14804a" />
    <circle cx="196" cy="44" r="11" fill="none" stroke="#14804a" strokeWidth="2" opacity="0.35" />
  </svg>
);

const STEPS = [
  [Phone, "Elige tu servicio", "Toca lo que tu vehículo necesita y ves el precio al instante."],
  [Calendar, "Escoge día y hora", "Separas tu cupo con solo el 10 %."],
  [Delivery, "Nosotros hacemos el resto", "Vamos por tu vehículo, lo sigues en vivo y pagas al final."],
];

export default function HowTo() {
  return (
    <section aria-labelledby="como-t" className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:pb-20">
      <h2 id="como-t" className="font-heading text-[30px] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#141210] sm:text-[40px]">
        Así de fácil reservas
      </h2>
      <p className="mt-2 text-[17px] text-[#5a534b]">Tres pasos y un minuto.</p>
      <ol className="mt-7 grid gap-3 md:grid-cols-3 md:gap-5">
        {STEPS.map(([art, t, d], i) => (
          <li key={t} className="flex items-center gap-4 rounded-[22px] bg-[#F7F5F0] p-3 pr-5 ring-1 ring-[#141210]/[0.07] shadow-[0_14px_34px_-24px_rgba(60,40,10,0.45)] md:flex-col md:items-stretch md:gap-0 md:p-4">
            <div className="relative aspect-[4/3] w-[118px] shrink-0 overflow-hidden rounded-[16px] bg-white md:w-full">
              {React.createElement(art)}
              <span className="absolute left-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#141210] font-heading text-[13px] font-bold text-[#D4A017] md:left-3 md:top-3 md:h-8 md:w-8 md:text-[14px]">{i + 1}</span>
            </div>
            <div className="min-w-0 md:px-2 md:pb-2 md:pt-5">
              <p className="font-heading text-[20px] font-extrabold tracking-[-0.02em] text-[#141210] md:text-[22px]">{t}</p>
              <p className="mt-1 text-[15px] leading-snug text-[#5a534b]">{d}</p>
            </div>
          </li>
        ))}
      </ol>
      <a href="#precios" className={`mt-7 h-14 w-full px-7 text-[16px] sm:w-auto ${btnDark}`}>Elegir mi servicio <I.arrow /></a>
    </section>
  );
}

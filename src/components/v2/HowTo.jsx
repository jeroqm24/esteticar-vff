import React from "react";
import { I, btnDark } from "./shared";
import { SectionTag } from "./appkit";

// "Así de fácil reservas": tres pasos con dibujos propios con volumen (estilo app), colores de la marca.
const INK = "#141210";

// Degradados y sombras compartidos por los tres dibujos
const Defs = ({ p }) => (
  <defs>
    <radialGradient id={`${p}bg`} cx="50%" cy="38%" r="75%">
      <stop offset="0" stopColor="#FFF9EA" /><stop offset="1" stopColor="#F3E2B8" />
    </radialGradient>
    <linearGradient id={`${p}gold`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#F7D35A" /><stop offset=".55" stopColor="#D4A017" /><stop offset="1" stopColor="#B58508" />
    </linearGradient>
    <linearGradient id={`${p}ink`} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#4a433b" /><stop offset=".5" stopColor="#1f1b17" /><stop offset="1" stopColor={INK} />
    </linearGradient>
    <linearGradient id={`${p}shine`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
    </linearGradient>
    <filter id={`${p}blur`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" /></filter>
    <filter id={`${p}drop`} x="-30%" y="-30%" width="160%" height="170%">
      <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#6b4a08" floodOpacity=".22" />
    </filter>
  </defs>
);

// Etiqueta flotante blanca (como las notificaciones de una app)
const Chip = ({ p, x, y, w, children }) => (
  <g filter={`url(#${p}drop)`}>
    <rect x={x} y={y} width={w} height="26" rx="13" fill="#fff" />
    {children}
  </g>
);

const Phone = () => {
  const p = "h1";
  return (
    <svg viewBox="0 0 240 180" className="h-full w-full" aria-hidden="true">
      <Defs p={p} />
      <rect width="240" height="180" fill={`url(#${p}bg)`} />
      <circle cx="40" cy="36" r="4" fill="#D4A017" opacity=".5" /><circle cx="206" cy="150" r="6" fill="#D4A017" opacity=".35" />
      <ellipse cx="114" cy="168" rx="46" ry="7" fill="#6b4a08" opacity=".25" filter={`url(#${p}blur)`} />
      <g transform="rotate(-7 114 96)">
        <rect x="74" y="18" width="80" height="148" rx="18" fill={`url(#${p}ink)`} />
        <rect x="80" y="26" width="68" height="132" rx="12" fill="#fff" />
        <rect x="104" y="30" width="20" height="5" rx="2.5" fill={INK} />
        {[44, 112].map((y) => (
          <g key={y}>
            <rect x="86" y={y} width="56" height="26" rx="8" fill="#F5F1E8" />
            <rect x="90" y={y + 5} width="16" height="16" rx="5" fill="#E2D8C4" />
            <rect x="110" y={y + 7} width="26" height="4" rx="2" fill="#3a342d" />
            <rect x="110" y={y + 15} width="16" height="4" rx="2" fill="#c2b8a8" />
          </g>
        ))}
        <rect x="86" y="77" width="56" height="28" rx="8" fill="#FFF3CF" stroke="#D4A017" strokeWidth="2" />
        <rect x="90" y="83" width="16" height="16" rx="5" fill={`url(#${p}gold)`} />
        <rect x="110" y="85" width="18" height="4" rx="2" fill={INK} />
        <rect x="110" y="93" width="12" height="4" rx="2" fill="#b9a983" />
        <rect x="86" y="144" width="56" height="10" rx="5" fill={`url(#${p}gold)`} />
        <rect x="76" y="20" width="76" height="40" rx="16" fill={`url(#${p}shine)`} opacity=".35" />
      </g>
      {/* toque */}
      <circle cx="146" cy="94" r="17" fill="#D4A017" opacity=".18" />
      <circle cx="146" cy="94" r="10" fill={`url(#${p}gold)`} stroke="#fff" strokeWidth="3" filter={`url(#${p}drop)`} />
      <path d="m141.5 94.3 3 3 5.6-5.8" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* precio al instante */}
      <Chip p={p} x="138" y="40" w="88">
        <circle cx="152" cy="53" r="6" fill="#14804a" />
        <path d="m149.4 53.2 1.8 1.8 3.4-3.6" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <text x="189" y="57.5" textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="800" fontSize="12" fill={INK}>$49.000</text>
      </Chip>
    </svg>
  );
};

const Calendar = () => {
  const p = "h2";
  return (
    <svg viewBox="0 0 240 180" className="h-full w-full" aria-hidden="true">
      <Defs p={p} />
      <rect width="240" height="180" fill={`url(#${p}bg)`} />
      <circle cx="30" cy="140" r="5" fill="#D4A017" opacity=".4" /><circle cx="212" cy="30" r="4" fill="#D4A017" opacity=".5" />
      <ellipse cx="118" cy="166" rx="62" ry="7" fill="#6b4a08" opacity=".25" filter={`url(#${p}blur)`} />
      <g transform="rotate(5 118 96)">
        <rect x="56" y="34" width="124" height="122" rx="18" fill="#fff" filter={`url(#${p}drop)`} />
        <path d="M56 52a18 18 0 0 1 18-18h88a18 18 0 0 1 18 18v14H56Z" fill={`url(#${p}gold)`} />
        <rect x="58" y="36" width="120" height="14" rx="7" fill={`url(#${p}shine)`} opacity=".6" />
        {[84, 152].map((x) => <rect key={x} x={x} y="24" width="8" height="22" rx="4" fill={`url(#${p}ink)`} />)}
        {[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => (
          <rect key={`${r}${c}`} x={68 + c * 21} y={76 + r * 19} width="14" height="11" rx="4"
            fill={r === 1 && c === 2 ? "none" : r === 0 && c < 2 ? "#F1ECE2" : "#E9E2D4"} />
        )))}
        <circle cx="117" cy="100.5" r="12" fill={`url(#${p}ink)`} />
        <path d="m111.8 100.8 3.4 3.4 6.6-6.8" fill="none" stroke="#F7D35A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* hora */}
      <Chip p={p} x="20" y="54" w="70">
        <circle cx="34" cy="67" r="6.5" fill="none" stroke={INK} strokeWidth="1.8" />
        <path d="M34 63.6V67l2.4 1.6" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        <text x="64.5" y="71.5" textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="800" fontSize="12" fill={INK}>9:00</text>
      </Chip>
      {/* separas con el 10 % */}
      <g filter={`url(#${p}drop)`}>
        <circle cx="186" cy="134" r="26" fill={`url(#${p}ink)`} />
        <text x="186" y="139.5" textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="800" fontSize="15" fill="#F7D35A">10%</text>
      </g>
    </svg>
  );
};

export const Delivery = ({ p = "h3" }) => {
  return (
    <svg viewBox="0 0 240 180" className="h-full w-full" aria-hidden="true">
      <Defs p={p} />
      <rect width="240" height="180" fill={`url(#${p}bg)`} />
      {/* camino */}
      <path d="M-10 160C50 138 70 150 120 142s110-12 140-30" fill="none" stroke="#fff" strokeWidth="18" strokeLinecap="round" opacity=".85" />
      <path d="M-10 160C50 138 70 150 120 142s110-12 140-30" fill="none" stroke="#D9C79E" strokeWidth="2" strokeDasharray="7 8" strokeLinecap="round" />
      <ellipse cx="128" cy="150" rx="58" ry="6" fill="#3a2a05" opacity=".3" filter={`url(#${p}blur)`} />
      {/* carro */}
      <g transform="translate(-6 0)">
        <path d="M76 140v-13q0-8 8-10l17-4 16-15q5-5 11-5h30q7 0 11 4l17 16q10 3 10 12v15q0 5-5 5H81q-5 0-5-5Z" fill={`url(#${p}ink)`} />
        <path d="M116 113l11-11q2.5-2.5 6-2.5h10v13.5Z" fill="#E8EEF2" />
        <path d="M148 99.5h10q3.5 0 6 2.5l11 11h-27Z" fill="#E8EEF2" />
        <path d="M118 111l9-9q2-2 5-2h4l-12 13Z" fill="#fff" opacity=".7" />
        <path d="M84 120q40-6 104-4" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="3" strokeLinecap="round" />
        <rect x="183" y="120" width="10" height="6" rx="2.5" fill="#F7D35A" />
        <rect x="78" y="124" width="7" height="5" rx="2" fill="#c0392b" opacity=".85" />
        {[103, 168].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy="144" r="13" fill="#0c0a09" />
            <circle cx={cx} cy="144" r="6.5" fill="#cfc8bc" /><circle cx={cx} cy="144" r="2.5" fill="#6d665c" />
          </g>
        ))}
      </g>
      {/* ubicación en vivo */}
      <circle cx="150" cy="66" r="22" fill="#D4A017" opacity=".16" />
      <g filter={`url(#${p}drop)`}>
        <path d="M150 82s-16-14-16-27a16 16 0 0 1 32 0c0 13-16 27-16 27Z" fill={`url(#${p}gold)`} />
        <circle cx="150" cy="55" r="6.5" fill="#fff" />
      </g>
      {/* en camino */}
      <Chip p={p} x="20" y="28" w="108">
        <circle cx="34" cy="41" r="7" fill="#14804a" opacity=".18" /><circle cx="34" cy="41" r="3.6" fill="#14804a" />
        <text x="82.5" y="45.5" textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="800" fontSize="12" fill={INK}>En camino</text>
      </Chip>
    </svg>
  );
};

const STEPS = [
  [Phone, "Elige tu servicio", "Toca lo que tu vehículo necesita y ves el precio al instante."],
  [Calendar, "Escoge día y hora", "Separas tu cupo con solo el 10\u00a0%."],
  [Delivery, "Nosotros hacemos el resto", "Vamos por tu vehículo, lo sigues en vivo y pagas el restante al final."],
];

export default function HowTo() {
  return (
    <section aria-labelledby="como-t" className="mx-auto max-w-7xl px-4 pb-9 sm:px-6 lg:pb-20">
      <SectionTag tone="blue" icon="steps">Cómo funciona</SectionTag>
      <h2 id="como-t" className="mt-3 font-heading text-[25px] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#141210] sm:text-[40px]">
        Así de fácil reservas
      </h2>
      <p className="mt-1 text-[15px] text-[#5a534b] sm:mt-2 sm:text-[17px]">Tres pasos y un minuto.</p>
      <ol className="mt-4 grid grid-cols-1 gap-2.5 md:mt-7 md:grid-cols-3 md:gap-5">
        {STEPS.map(([art, t, d], i) => (
          <li key={t} className="flex items-center gap-3 rounded-[20px] bg-white p-2 pr-3.5 md:rounded-[24px] ring-1 ring-[#141210]/[0.06] shadow-[0_18px_40px_-26px_rgba(90,60,10,0.5)] md:flex-col md:items-stretch md:gap-0 md:p-3">
            <div className="relative aspect-[4/3] w-[104px] shrink-0 overflow-hidden rounded-[18px] md:w-full">
              {React.createElement(art)}
            </div>
            <div className="min-w-0 md:px-3 md:pb-3 md:pt-5">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-[#8a650a]">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[#141210] font-heading text-[12px] font-bold text-[#F7D35A]">{i + 1}</span>
                Paso {i + 1}
              </p>
              <p className="mt-1.5 font-heading text-[19px] font-extrabold leading-tight tracking-[-0.02em] text-[#141210] md:text-[22px]">{t}</p>
              <p className="mt-1 text-[14.5px] leading-snug text-[#5a534b] md:text-[15px]">{d}</p>
            </div>
          </li>
        ))}
      </ol>
      <a href="#precios" className={`mt-4 h-12 w-full px-7 text-[16px] sm:mt-7 sm:h-14 sm:w-auto ${btnDark}`}>Elegir mi servicio <I.arrow /></a>
    </section>
  );
}

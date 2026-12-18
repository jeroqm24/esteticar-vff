import React from "react";

// Estilo "app" de toda la página: íconos con volumen (degradado, brillo y sombra suave) en recuadro dorado claro.
// <IconDefs /> va una sola vez por página: define los degradados que usan todos los íconos.
export const IconDefs = () => (
  <svg width="0" height="0" className="absolute" aria-hidden="true">
    <defs>
      <linearGradient id="pk-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F7D35A" /><stop offset=".55" stopColor="#D4A017" /><stop offset="1" stopColor="#B58508" /></linearGradient>
      <linearGradient id="pk-ink" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4a433b" /><stop offset=".5" stopColor="#1f1b17" /><stop offset="1" stopColor="#141210" /></linearGradient>
      <linearGradient id="pk-shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".6" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
    </defs>
  </svg>
);

export const ICONS = {
  car: <>
    <path d="M3 22.5v-4.2q0-2.2 2.2-2.8l3.4-1 3.6-3.6q1.1-1.1 2.7-1.1h6.6q1.6 0 2.7 1.1l3.6 3.6q2.2.6 2.2 2.8v4.2q0 1.5-1.5 1.5H4.5Q3 24 3 22.5Z" fill="url(#pk-ink)" />
    <path d="M11.8 15l2.5-2.5q.6-.6 1.5-.6h2v3.1Zm8-3.1h2.1q.9 0 1.5.6l2.5 2.5h-6.1Z" fill="#E8EEF2" />
    <path d="M6 17.6q10-1.4 20-.6" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="1.2" strokeLinecap="round" />
    <rect x="25.6" y="17.2" width="2.6" height="1.7" rx=".6" fill="#F7D35A" />
    <circle cx="9.5" cy="24" r="3.3" fill="#0c0a09" /><circle cx="9.5" cy="24" r="1.4" fill="#cfc8bc" />
    <circle cx="22.5" cy="24" r="3.3" fill="#0c0a09" /><circle cx="22.5" cy="24" r="1.4" fill="#cfc8bc" />
    <path d="M16 9.6s-3.6-3.1-3.6-5.9a3.6 3.6 0 0 1 7.2 0c0 2.8-3.6 5.9-3.6 5.9Z" fill="url(#pk-gold)" />
    <circle cx="16" cy="3.7" r="1.4" fill="#fff" />
  </>,
  shield: <>
    <path d="M16 2.5 27 6.8v7.8c0 7-4.7 11.9-11 14.2C9.7 26.5 5 21.6 5 14.6V6.8Z" fill="url(#pk-gold)" />
    <path d="M16 2.5 27 6.8v4.4C22 9.6 10 9.6 5 11.2V6.8Z" fill="url(#pk-shine)" opacity=".7" />
    <path d="m11.2 15.6 3.4 3.4 6.4-6.7" fill="none" stroke="#141210" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </>,
  live: <>
    <rect x="8.5" y="2.5" width="15" height="27" rx="4" fill="url(#pk-ink)" />
    <rect x="10.5" y="6" width="11" height="19" rx="2" fill="#fff" />
    <path d="M12.6 21.5c2-1 2.2-4.6 4.6-5.2 1.6-.4 2.2-1.6 2.4-3" fill="none" stroke="#D9C79E" strokeWidth="1.3" strokeDasharray="1.6 1.6" strokeLinecap="round" />
    <circle cx="19.6" cy="11.6" r="3.2" fill="#14804a" opacity=".2" /><circle cx="19.6" cy="11.6" r="1.7" fill="#14804a" />
    <circle cx="12.8" cy="21.6" r="1.6" fill="url(#pk-gold)" />
    <rect x="9" y="3" width="14" height="8" rx="3.5" fill="url(#pk-shine)" opacity=".25" />
  </>,
  tag: <>
    <path d="M3.5 6.2v8.3q0 1.2.9 2.1l11.3 11.3q1.6 1.6 3.2 0l8.2-8.2q1.6-1.6 0-3.2L15.8 5.2q-.9-.9-2.1-.9H5.4q-1.9 0-1.9 1.9Z" fill="url(#pk-gold)" />
    <path d="M3.5 6.2q0-1.9 1.9-1.9h8.3q1.2 0 2.1.9l3 3C13 7.5 7 9 3.5 12Z" fill="url(#pk-shine)" opacity=".7" />
    <circle cx="9" cy="9.8" r="2.2" fill="#fff" />
    <path d="m13.4 21 7.4-7.4" stroke="#141210" strokeWidth="2" strokeLinecap="round" />
    <circle cx="14.6" cy="14.9" r="1.7" fill="#141210" /><circle cx="19.6" cy="19.9" r="1.7" fill="#141210" />
  </>,
  card: <>
    <rect x="2.5" y="6.5" width="27" height="19" rx="4" fill="url(#pk-ink)" />
    <rect x="3" y="7" width="26" height="7" rx="3.5" fill="url(#pk-shine)" opacity=".2" />
    {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={7.6 + i * 4.2} cy="14" r="1.6" fill={i < 3 ? "#F7D35A" : "#5a534b"} />)}
    {[0, 1, 2, 3, 4].map((i) => <circle key={`b${i}`} cx={7.6 + i * 4.2} cy="19.6" r="1.6" fill="#5a534b" />)}
    <circle cx="25.5" cy="23.5" r="5.5" fill="url(#pk-gold)" stroke="#fff" strokeWidth="1.6" />
    <path d="m23.1 23.6 1.6 1.6 3-3.1" fill="none" stroke="#141210" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </>,
  wallet: <>
    <path d="M5 9.5 20.5 4.2q2-.6 2.6 1.4L24.3 9.5Z" fill="url(#pk-gold)" />
    <rect x="3" y="9" width="25" height="18" rx="4" fill="url(#pk-ink)" />
    <rect x="3.5" y="9.5" width="24" height="6" rx="3" fill="url(#pk-shine)" opacity=".2" />
    <rect x="19" y="15" width="10" height="7" rx="3" fill="#2d2823" />
    <circle cx="23" cy="18.5" r="1.7" fill="#F7D35A" />
  </>,
  doc: <>
    <path d="M7 3h12.5L25 8.5V27q0 2-2 2H7q-2 0-2-2V5q0-2 2-2Z" fill="#fff" stroke="#141210" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M19.5 3v5.5H25" fill="#EFE6D3" stroke="#141210" strokeWidth="1.6" strokeLinejoin="round" />
    <rect x="9" y="11" width="10" height="1.8" rx=".9" fill="#141210" /><rect x="9" y="15" width="12" height="1.8" rx=".9" fill="#c2b8a8" /><rect x="9" y="19" width="7" height="1.8" rx=".9" fill="#c2b8a8" />
    <circle cx="22.5" cy="23.5" r="5.5" fill="url(#pk-gold)" stroke="#fff" strokeWidth="1.6" />
    <path d="m20.1 23.6 1.6 1.6 3-3.1" fill="none" stroke="#141210" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </>,
  spray: <>
    <path d="M11 4h8q2 0 2.6 1.8l.9 2.7H11Z" fill="url(#pk-ink)" />
    <path d="M22.5 6.2h3.2" stroke="#141210" strokeWidth="2" strokeLinecap="round" />
    <circle cx="28" cy="4.5" r=".9" fill="#D4A017" /><circle cx="28.6" cy="7.4" r=".9" fill="#D4A017" opacity=".6" />
    <rect x="13" y="8.5" width="6" height="3.5" fill="#2d2823" />
    <path d="M11.5 12h9q2.5 0 2.5 2.5v12.5q0 2-2 2H11q-2 0-2-2V14.5q0-2.5 2.5-2.5Z" fill="url(#pk-gold)" />
    <rect x="10.5" y="13" width="3" height="14" rx="1.5" fill="url(#pk-shine)" opacity=".7" />
    <rect x="12" y="18" width="8" height="6" rx="1.5" fill="#fff" opacity=".9" />
  </>,
  clock: <>
    <circle cx="16" cy="16" r="12.5" fill="url(#pk-ink)" />
    <circle cx="16" cy="16" r="9.6" fill="#fff" />
    <path d="M16 10v6l4 2.6" fill="none" stroke="url(#pk-gold)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="16" cy="16" r="1.5" fill="#141210" />
  </>,
  pin: <>
    <ellipse cx="16" cy="27.5" rx="7" ry="2" fill="#6b4a08" opacity=".2" />
    <path d="M16 27s-9-7.6-9-14.4a9 9 0 0 1 18 0C25 19.4 16 27 16 27Z" fill="url(#pk-gold)" />
    <path d="M7.4 10.5A9 9 0 0 1 24.6 10.5C20 8.6 12 8.6 7.4 10.5Z" fill="url(#pk-shine)" opacity=".7" />
    <circle cx="16" cy="12.6" r="3.6" fill="#fff" />
  </>,
};

// Recuadro del ícono. size: "md" (58 px) o "sm" (48 px)
export function AppIcon({ name, size = "md", className = "" }) {
  const box = size === "sm" ? "h-12 w-12 rounded-[15px]" : "h-[58px] w-[58px] rounded-[18px]";
  const px = size === "sm" ? 27 : 32;
  return (
    <span className={`grid shrink-0 place-items-center bg-gradient-to-b from-[#FFF9EA] to-[#F3E2B8] shadow-[inset_0_1px_0_#fff,0_10px_22px_-12px_rgba(107,74,8,0.55)] ring-1 ring-[#D4A017]/25 ${box} ${className}`}>
      <svg width={px} height={px} viewBox="0 0 32 32" aria-hidden="true">{ICONS[name]}</svg>
    </span>
  );
}

// Tarjeta blanca con sombra suave (la base de todo el estilo)
export const card = "rounded-[22px] bg-white ring-1 ring-[#141210]/[0.06] shadow-[0_18px_40px_-28px_rgba(90,60,10,0.45)]";

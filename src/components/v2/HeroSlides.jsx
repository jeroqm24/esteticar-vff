import React, { useEffect, useRef, useState } from "react";
import { srcSetOf } from "./shared";

// Portada deslizable estilo app: 1) tarjeta de fidelidad por reservar en la web, 2) foto del taller.
// Deslizar es nativo (scroll-snap), así se siente igual de suave en Android y iPhone.

const Gift = (p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v7.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V12M12 8v12.5" />
    <path d="M12 8S10.6 3.5 8 3.5a2.25 2.25 0 0 0 0 4.5h4ZM12 8s1.4-4.5 4-4.5a2.25 2.25 0 0 1 0 4.5h-4Z" />
  </svg>
);

function CardMock() {
  return (
    <div className="relative aspect-[1.586] w-full rotate-[-7deg] rounded-[18px] bg-[linear-gradient(140deg,#26211b_0%,#120f0c_55%,#1d1813_100%)] p-[6%] shadow-[0_50px_80px_-30px_rgba(0,0,0,0.95),0_0_0_1px_rgba(212,160,23,0.45),inset_0_1px_0_rgba(255,236,180,0.14)]">
      {/* brillo metálico */}
      <span className="pointer-events-none absolute inset-0 rounded-[18px] bg-[linear-gradient(115deg,transparent_28%,rgba(255,226,150,0.13)_44%,transparent_58%)]" />
      <span className="pointer-events-none absolute inset-[5px] rounded-[14px] ring-1 ring-[#D4A017]/20" />
      <div className="relative flex h-full flex-col justify-between">
        <div className="flex items-start justify-between">
          <img src="/logo-hero.webp" alt="" width="504" height="160" className="h-[22%] min-h-6 w-auto max-w-[45%]" />
          <span className="font-heading text-[clamp(10px,2.4vw,13px)] font-bold tracking-[0.2em] text-[#D4A017]">10&nbsp;=&nbsp;1</span>
        </div>
        <div className="grid grid-cols-5 gap-[5%] px-[2%]">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i}
              className={`grid aspect-square place-items-center rounded-full ${i === 0
                ? "bg-[linear-gradient(145deg,#F1CF6A,#D4A017_55%,#A97C0C)] text-[#141210] shadow-[0_4px_12px_-4px_rgba(212,160,23,0.9)]"
                : i === 9 ? "border border-[#D4A017]/70 text-[#D4A017]" : "border border-dashed border-white/20"}`}>
              {(i === 0 || i === 9) && <Gift className="h-[52%] w-[52%]" />}
            </span>
          ))}
        </div>
        <div className="flex items-end justify-end gap-2 sm:justify-between">
          <p className="hidden whitespace-nowrap sm:block text-[clamp(7px,1.9vw,11px)] font-semibold uppercase tracking-[0.12em] text-white/55 sm:tracking-[0.22em]">Tarjeta de fidelidad</p>
          <p className="whitespace-nowrap text-[clamp(10px,2vw,12px)] font-semibold text-[#E9C766]">Lavada gratis</p>
        </div>
      </div>
    </div>
  );
}

export default function HeroSlides() {
  const track = useRef(null);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = 2;

  const go = (i) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  const prev = () => go((idx - 1 + total) % total);
  const next = () => go((idx + 1) % total);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setIdx(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Pasa sola cada 6 s, salvo que la persona esté tocando o pida menos movimiento
  useEffect(() => {
    if (paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (!document.hidden) go((idx + 1) % total); }, 6000);
    return () => clearInterval(t);
  }, [idx, paused]);

  return (
    <div className="relative order-1 lg:order-2" role="region" aria-roledescription="carrusel" aria-label="Novedades de Esteticar"
      onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)} onTouchStart={() => setPaused(true)}>
      <div ref={track}
        className="flex aspect-[4/3] snap-x sm:aspect-[6/5] snap-mandatory overflow-x-auto overscroll-x-contain rounded-[22px] bg-[#141210] shadow-[0_30px_70px_-30px_rgba(20,14,6,0.65)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

        {/* 1. Tarjeta de fidelidad */}
        <a href="#precios" aria-label={`1 de ${total}: Reserva en la web y recibe tu tarjeta Esteticar`}
          className="relative h-full w-full shrink-0 snap-start overflow-hidden bg-[radial-gradient(90%_80%_at_78%_78%,rgba(212,160,23,0.28)_0%,rgba(212,160,23,0.06)_45%,transparent_70%),linear-gradient(160deg,#1c1814_0%,#100d0b_100%)] text-white">
          <div className="relative z-10 max-w-[88%] p-4 sm:max-w-[78%] sm:p-8 lg:py-9 lg:pl-[76px]">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[#D4A017] px-2.5 py-1 text-[11px] font-bold text-[#141210] sm:text-[12px]">
              <Gift className="h-3.5 w-3.5" /> Solo reservando en la web
            </p>
            <h2 className="mt-2.5 font-heading text-[23px] font-extrabold leading-[1.05] tracking-[-0.03em] [text-wrap:balance] min-[400px]:text-[26px] sm:mt-4 sm:text-[36px] lg:text-[38px]">
              Te damos tu tarjeta Esteticar.
            </h2>
            <p className="mt-1.5 max-w-[17rem] text-[14px] leading-snug text-white/70 sm:mt-3 sm:text-[16px]">
              El primer sello va de regalo. Con 10, tu Lavada Esencial es gratis.
            </p>
          </div>
          <div className="absolute bottom-[8%] right-[6%] w-[42%] sm:bottom-[12%] sm:right-[7%] sm:w-[52%]">
            <CardMock />
          </div>
        </a>

        {/* 2. El taller. Foto: Rodrigo Rodrigues (WOLF ART), Unsplash */}
        <figure className="relative h-full w-full shrink-0 snap-start" aria-label={`2 de ${total}`}>
          <img src="/hero-taller-moto.webp" srcSet={srcSetOf("/hero-taller-moto.webp")} sizes="(min-width: 1024px) 50vw, 100vw"
            alt="Moto Triumph negra y camioneta negra en un taller de detailing, con productos y paño de microfibra" width="1400" height="1167"
            loading="lazy" decoding="async" fetchPriority="low" className="loaded h-full w-full object-cover object-[50%_55%]" />
        </figure>
      </div>

      {/* Indicadores (en celular, con flechas pequeñas a los lados) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-start pl-3 lg:bottom-3 lg:justify-center lg:pl-0">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#141210]/60 p-1 lg:gap-1.5 lg:px-2 lg:py-1.5">
          <button type="button" onClick={prev} aria-label="Anterior" className="grid h-7 w-7 place-items-center rounded-full text-white active:bg-white/15 lg:hidden"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></button>
          {Array.from({ length: total }, (_, i) => (
            <button key={i} type="button" onClick={() => go(i)} aria-label={`Ver ${i + 1} de ${total}`} aria-current={idx === i}
              className={`h-1.5 rounded-full transition-all duration-300 ease-out ${idx === i ? "w-5 bg-white" : "w-1.5 bg-white/45"}`} />
          ))}
          <button type="button" onClick={next} aria-label="Siguiente" className="grid h-7 w-7 place-items-center rounded-full text-white active:bg-white/15 lg:hidden"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></button>
        </div>
      </div>

      {/* Flechas en computador: las dos siempre visibles */}
      {[["Anterior", prev, "left-4", "M15 6l-6 6 6 6"], ["Siguiente", next, "right-4", "M9 6l6 6-6 6"]].map(([label, fn, pos, d]) => (
        <button key={label} type="button" onClick={fn} aria-label={label}
          className={`absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[#141210] shadow-[0_10px_24px_-10px_rgba(20,14,6,0.6)] transition-transform duration-200 ease-out hover:scale-105 active:scale-95 lg:grid ${pos}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
        </button>
      ))}
    </div>
  );
}

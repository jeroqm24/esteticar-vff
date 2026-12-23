// Calendario del panel: mes en español, lunes primero, festivos de Colombia, domingos cerrados y puntos con las citas.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { addDays, weekday, holidaysCO } from "../../lib/agenda";
import { closedReason, blockLevel } from "./lib";
import { Icon } from "./ui";

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const WEEK = ["L", "M", "M", "J", "V", "S", "D"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const pad = (n) => String(n).padStart(2, "0");
/** Rayado que marca lo bloqueado en todo el panel */
export const HATCH = "bg-[repeating-linear-gradient(135deg,rgba(20,18,16,.16)_0_1.5px,transparent_1.5px_6px)]";
const monthOf = (iso) => iso.slice(0, 7);
const shiftMonth = (ym, n) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
export const prettyDate = (iso) => { if (!iso) return ""; const [, m, d] = iso.split("-").map(Number); return `${DIAS[weekday(iso)]} ${d} de ${MONTHS[m - 1].toLowerCase()}`; };

/** Mes completo. counts: { 'YYYY-MM-DD': número de citas } */
export function MonthCalendar({ value, onChange, today, cfg, counts = {}, blocks, size = "md" }) {
  const [ym, setYm] = useState(monthOf(value || today));
  useEffect(() => { if (value) setYm(monthOf(value)); }, [value]);
  const [y, m] = ym.split("-").map(Number);
  const first = `${ym}-01`;
  const lead = (weekday(first) + 6) % 7; // lunes = 0
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${ym}-${pad(i + 1)}`)];
  const hol = useMemo(() => Object.entries(holidaysCO(y)).filter(([d]) => d.startsWith(ym)).sort(), [y, ym]);
  const big = size === "lg";
  const gridRef = useRef(null);

  const onKey = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step || !value) return;
    e.preventDefault();
    const next = addDays(value, step);
    onChange(next);
    requestAnimationFrame(() => gridRef.current?.querySelector(`[data-d="${next}"]`)?.focus());
  };

  return (
    <div className="select-none">
      <div className="mb-3 flex items-center gap-2">
        <p className="flex-1 font-heading text-[19px] font-extrabold tracking-[-0.02em] text-[#141210]">
          {MONTHS[m - 1]} <span className="font-bold text-[#a39b90]">{y}</span>
        </p>
        <button type="button" onClick={() => setYm(shiftMonth(ym, -1))} aria-label="Mes anterior"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#141210] transition hover:bg-[#141210]/[0.06] active:scale-95"><Icon name="left" size={18} /></button>
        <button type="button" onClick={() => setYm(shiftMonth(ym, 1))} aria-label="Mes siguiente"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#141210] transition hover:bg-[#141210]/[0.06] active:scale-95"><Icon name="right" size={18} /></button>
      </div>

      <div className="grid grid-cols-7 pb-1">
        {WEEK.map((d, i) => <span key={i} className={`text-center text-[12px] font-semibold ${i === 6 ? "text-[#c9c1b6]" : "text-[#8a8278]"}`}>{d}</span>)}
      </div>

      <div ref={gridRef} role="grid" onKeyDown={onKey} className="grid grid-cols-7 gap-y-1">
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const closed = cfg ? closedReason(cfg, d) : weekday(d) === 0 ? "Domingo" : null;
          const sel = d === value;
          const isToday = d === today;
          const n = counts[d] || 0;
          const holiday = closed?.startsWith("Festivo");
          const level = cfg ? blockLevel(cfg, blocks, d) : null;
          return (
            <div key={d} className="flex justify-center">
              <button type="button" data-d={d} onClick={() => onChange(d)} tabIndex={sel || (!value && isToday) ? 0 : -1}
                aria-pressed={sel} aria-label={`${prettyDate(d)}${closed ? `, ${closed.toLowerCase()}` : ""}${level ? `, ${level === "full" ? "bloqueado" : "con horas bloqueadas"}` : ""}${n ? `, ${n} cita${n === 1 ? "" : "s"}` : ""}`}
                title={closed || (level === "full" ? "Bloqueado" : level ? "Con horas bloqueadas" : undefined)}
                className={`relative flex flex-col items-center justify-center rounded-full font-semibold tabular-nums outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-[#D4A017] ${big ? "aspect-square w-full max-w-[48px] text-[17px]" : "h-10 w-10 text-[15px]"} ${
                  sel ? "bg-[#141210] text-white shadow-[0_6px_16px_-6px_rgba(20,18,16,.6)]"
                  : isToday ? "text-[#8a650a] ring-2 ring-inset ring-[#D4A017] hover:bg-[#D4A017]/10"
                  : closed ? "text-[#c9c1b6] hover:bg-[#141210]/[0.04]"
                  : level === "full" ? `text-[#756d63] ${HATCH}`
                  : "text-[#141210] hover:bg-[#141210]/[0.06]"}`}>
                <span className={holiday && !sel ? "text-[#c0503a]/70" : ""}>{Number(d.slice(8))}</span>
                {n > 0 && (
                  <span className={`absolute flex gap-[3px] ${big ? "bottom-[7px]" : "bottom-[5px]"}`}>
                    {Array.from({ length: Math.min(3, n) }, (_, k) => <span key={k} className={`h-[4px] w-[4px] rounded-full ${sel ? "bg-white/80" : "bg-[#D4A017]"}`} />)}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-3 space-y-2 border-t border-[#141210]/[0.07] pt-3">
        {hol.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {hol.map(([d, name]) => (
              <li key={d}>
                <button type="button" onClick={() => onChange(d)} className="rounded-full bg-[#c0503a]/[0.08] px-2.5 py-1 text-[12px] font-medium text-[#a2432f] transition hover:bg-[#c0503a]/[0.14]">
                  {Number(d.slice(8))} · {name}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#8a8278]">
          <span className="inline-flex items-center gap-1.5"><span className="h-[5px] w-[5px] rounded-full bg-[#D4A017]" />Con citas</span>
          <span className="inline-flex items-center gap-1.5"><span className="font-semibold text-[#c9c1b6]">12</span>No se trabaja</span>
          <span className="inline-flex items-center gap-1.5"><span className="font-semibold text-[#c0503a]/70">12</span>Festivo</span>
          {blocks?.length > 0 && <span className="inline-flex items-center gap-1.5"><span className={`h-3.5 w-3.5 rounded-full ring-1 ring-[#141210]/10 ${HATCH}`} />Bloqueado</span>}
        </p>
      </div>
    </div>
  );
}

/** Botón con ícono que abre el calendario: en el celular sube desde abajo, en computador cae debajo del botón. */
export function DatePopover({ value, onChange, today, cfg, counts, blocks, label = "Elegir fecha" }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const mobile = window.matchMedia("(max-width: 767px)").matches;
    if (mobile) document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);
  const pick = (d) => { onChange(d); setOpen(false); };

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={label} aria-expanded={open} title={label}
        className={`inline-flex h-10 w-10 items-center justify-center rounded-full ring-1 transition active:scale-95 lg:h-9 lg:w-9 ${open ? "bg-[#141210] text-white ring-[#141210]" : "bg-white text-[#141210] ring-[#141210]/10 hover:ring-[#141210]/25"}`}>
        <Icon name="calendar" size={17} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[60] bg-[#141210]/35 backdrop-blur-[2px] animate-[fadeIn_.15s_ease-out] md:bg-transparent md:backdrop-blur-0" onClick={() => setOpen(false)} />
          <div role="dialog" aria-label={label}
            className="fixed inset-x-0 bottom-0 z-[61] rounded-t-[26px] bg-[#FDFCF9] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-2.5 shadow-2xl animate-[sheetUp_.22s_cubic-bezier(.2,.8,.2,1)] md:absolute md:inset-x-auto md:bottom-auto md:right-0 md:top-full md:mt-2 md:w-[340px] md:rounded-[22px] md:p-4 md:shadow-[0_24px_60px_-20px_rgba(20,18,16,.35)] md:ring-1 md:ring-[#141210]/[0.08] md:animate-[fadeIn_.12s_ease-out]">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#141210]/15 md:hidden" />
            <div className="mx-auto max-w-[380px]">
              <div className="md:hidden"><MonthCalendar value={value} onChange={pick} today={today} cfg={cfg} counts={counts} blocks={blocks} size="lg" /></div>
              <div className="hidden md:block"><MonthCalendar value={value} onChange={pick} today={today} cfg={cfg} counts={counts} blocks={blocks} /></div>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => pick(today)} className="h-11 flex-1 rounded-full bg-[#141210] text-[15px] font-semibold text-white transition hover:bg-black active:scale-[.98] md:h-10 md:text-[14px]">Ir a hoy</button>
                <button type="button" onClick={() => setOpen(false)} className="h-11 flex-1 rounded-full bg-[#141210]/[0.06] text-[15px] font-semibold text-[#141210] transition hover:bg-[#141210]/[0.1] active:scale-[.98] md:hidden">Cerrar</button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Campo de fecha para formularios: muestra la fecha bonita y despliega el mes ahí mismo. */
export function DateField({ value, onChange, today, cfg, counts, blocks, placeholder = "Elegir día", invalid }) {
  const [open, setOpen] = useState(false);
  const closed = value && cfg ? closedReason(cfg, value) : null;
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={`flex h-12 w-full items-center gap-3 rounded-2xl bg-white px-3.5 text-left ring-1 transition ${open ? "ring-2 ring-[#141210]" : invalid ? "ring-red-400" : "ring-[#141210]/12 hover:ring-[#141210]/30"}`}>
        <Icon name="calendar" size={18} />
        <span className={`min-w-0 flex-1 truncate text-[15px] ${value ? "font-medium text-[#141210]" : "text-[#a39b90]"}`}>
          {value ? <>{prettyDate(value).replace(/^./, (c) => c.toUpperCase())}{value === today && <span className="text-[#8a650a]"> · hoy</span>}</> : placeholder}
        </span>
        {closed && <span className="shrink-0 rounded-full bg-[#c0503a]/[0.08] px-2 py-0.5 text-[11px] font-semibold text-[#a2432f]">{closed.startsWith("Festivo") ? "Festivo" : closed}</span>}
        <span className={`shrink-0 text-[#8a8278] transition ${open ? "rotate-90" : ""}`}><Icon name="right" size={16} /></span>
      </button>
      {open && (
        <div className="mt-2 rounded-[20px] bg-[#FDFCF9] p-4 ring-1 ring-[#141210]/[0.08] animate-[fadeIn_.15s_ease-out]">
          <div className="mx-auto max-w-[380px]">
            <MonthCalendar value={value} onChange={(d) => { onChange(d); setOpen(false); }} today={today} cfg={cfg} counts={counts} blocks={blocks} />
          </div>
        </div>
      )}
    </div>
  );
}

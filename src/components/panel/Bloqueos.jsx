// Bloqueos de la agenda: un día, un rango, unas horas o cada semana; todo el taller o solo algunos puestos.
// La página deja de ofrecer esas horas al instante. Las citas que ya existen no se tocan: se avisa cuáles se cruzan.
import React, { useCallback, useMemo, useRef, useState } from "react";
import { addDays, weekday, fmtDate, blockWhen, blockHoursText, blockRepeats, blockEnd } from "../../lib/agenda";
import { api, cap, blockImpact, blockLevel, blocksOf, closedReason, hourLabel, dayLabel, firstName, longDate, openWA, stageOf, weekStart } from "./lib";
import { Btn, Icon, Sheet, Segmented, Empty, inputCls, useUI } from "./ui";
import { DateField, HATCH } from "./DatePicker";

const URL = "/api/appointments?action=blocks";
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const WEEKDAYS = [[1, "Lun", "lunes"], [2, "Mar", "martes"], [3, "Mié", "miércoles"], [4, "Jue", "jueves"], [5, "Vie", "viernes"], [6, "Sáb", "sábado"]];
const REASONS = ["Vacaciones", "Mantenimiento", "Almuerzo", "Falta personal", "Evento"];
const pad = (n) => String(n).padStart(2, "0");
const send = (method, body) => api(URL, { method, body: JSON.stringify(body) });

/** "Todo el taller" / "1 puesto" */
export const blockScope = (b) => (Number(b.bays) > 0 ? `${b.bays} ${Number(b.bays) === 1 ? "puesto" : "puestos"}` : "Todo el taller");

/** Quitar un bloqueo, o abrir solo un día de un bloqueo largo. Las dos cosas se pueden deshacer. */
export function useBlockActions(reload) {
  const ui = useUI();
  const run = async (fn) => { try { await fn(); await reload(); return true; } catch (e) { ui.toast(e.message, { tone: "error" }); return false; } };
  return {
    remove: async (b) => {
      if (await run(() => send("DELETE", { id: b.id }))) ui.toast("Bloqueo quitado", { undo: () => run(() => send("POST", b)) });
    },
    openDay: async (b, iso) => {
      if (await run(() => send("PUT", { ...b, skip: [...(b.skip || []), iso] }))) ui.toast(`Quitaste este bloqueo solo para el ${fmtDate(iso)}`, { undo: () => run(() => send("PUT", b)) });
    },
  };
}

// ─── Aviso de bloqueo dentro del día ────────────────────────────────────────
export function DayBlocks({ blocks, day, onBlock, reload, className = "" }) {
  const { remove, openDay } = useBlockActions(reload);
  const all = blocksOf(blocks, day);
  // Si el día entero está cerrado, los bloqueos de unas horas sobran
  const whole = all.filter((b) => b.period === "full" && !Number(b.bays));
  const list = whole.length ? whole : all;
  if (!list.length) return null;
  return (
    <ul className={`space-y-2 ${className}`}>
      {list.map((b) => {
        const long = blockRepeats(b) || (b.to && b.to !== b.date);
        return (
          <li key={b.id} className={`flex items-center gap-3 rounded-[18px] bg-[#ece8e0] p-2.5 pl-3 ring-1 ring-[#141210]/[0.08] ${HATCH}`}>
            <button onClick={() => onBlock({ edit: b })} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl bg-[#F7F5F0] px-3 py-2 text-left" aria-label="Cambiar este bloqueo">
              <Icon name="lock" size={18} className="text-[#141210]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug text-[#141210]">{Number(b.bays) > 0 ? `${cap(blockScope(b))} sin servicio` : "Bloqueado"} {blockHoursText(b)}</span>
                {(b.reason || long) && <span className="block truncate text-[13px] text-[#5a534b]">{[b.reason, long && cap(blockWhen(b))].filter(Boolean).join(" · ")}</span>}
              </span>
            </button>
            <Btn v="white" className="!h-11 shrink-0 !px-3.5" aria-label={long ? `Abrir solo el ${fmtDate(day)}` : "Quitar bloqueo"} onClick={() => (long ? openDay(b, day) : remove(b))}>{long ? "Abrir" : "Quitar"}</Btn>
          </li>
        );
      })}
    </ul>
  );
}

// ─── Lista de bloqueos vigentes ─────────────────────────────────────────────
export function BlockList({ blocks, today, onEdit, reload }) {
  const { remove } = useBlockActions(reload);
  const list = (blocks || []).filter((b) => !blockEnd(b) || blockEnd(b) >= today).sort((a, b) => blockRepeats(b) - blockRepeats(a) || a.date.localeCompare(b.date));
  if (!list.length) return null;
  return (
    <ul className="divide-y divide-[#141210]/[0.06] overflow-hidden rounded-[20px] bg-white ring-1 ring-[#141210]/[0.07]">
      {list.map((b) => {
        const away = Math.round((Date.parse(b.date) - Date.parse(today)) / 864e5);
        const state = blockRepeats(b) && away <= 0 ? "Se repite" : away <= 0 ? "Vigente" : away === 1 ? "Mañana" : `En ${away} días`;
        return (
          <li key={b.id} className="flex items-center gap-1 pr-2">
            <button onClick={() => onEdit(b)} className="flex min-w-0 flex-1 items-start gap-3 py-3.5 pl-4 text-left" aria-label={`Cambiar bloqueo: ${blockWhen(b)}`}>
              <Icon name={blockRepeats(b) ? "repeat" : "lock"} size={18} className="mt-0.5 text-[#6b645b]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug text-[#141210]">{cap(blockWhen(b))}</span>
                <span className="block text-[14px] leading-snug text-[#5a534b]">{cap(blockHoursText(b))}{Number(b.bays) > 0 ? ` · ${blockScope(b)}` : ""}{b.reason ? ` · ${b.reason}` : ""}</span>
                <span className={`mt-0.5 block text-[13px] font-semibold ${away <= 0 ? "text-[#8a650a]" : "text-[#756d63]"}`}>{state}</span>
              </span>
            </button>
            <button onClick={() => remove(b)} aria-label={`Quitar bloqueo: ${blockWhen(b)}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#756d63] transition hover:bg-red-50 hover:text-red-700 active:scale-95"><Icon name="trash" size={18} /></button>
          </li>
        );
      })}
    </ul>
  );
}

// ─── Calendario de rango: toca el primer día y luego el último (o arrastra con el mouse) ──
function RangeCalendar({ from, to, onRange, today, cfg, blocks, counts }) {
  const [ym, setYm] = useState((from || today).slice(0, 7));
  const drag = useRef(null);
  const [y, m] = ym.split("-").map(Number);
  const lead = (weekday(`${ym}-01`) + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${ym}-${pad(i + 1)}`)];
  const shift = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setYm(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`); };
  const end = to || from;
  const over = (e) => {
    if (!drag.current) return;
    const d = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-day]")?.dataset.day;
    if (!d || d < today || d === drag.current.last) return;
    drag.current.last = d; drag.current.moved = true;
    const s = drag.current.start;
    onRange(d < s ? d : s, d < s ? s : d === s ? null : d, true);
  };
  const click = (d) => {
    if (drag.current?.moved) { drag.current = null; return; }
    drag.current = null;
    onRange(d);
  };
  return (
    <div className="select-none rounded-[20px] bg-white p-3 ring-1 ring-[#141210]/[0.07] sm:p-4">
      <div className="mb-2 flex items-center">
        <p className="flex-1 pl-1.5 font-heading text-[18px] font-extrabold tracking-[-0.02em] text-[#141210]">{MONTHS[m - 1]} <span className="text-[#8a8278]">{y}</span></p>
        <button type="button" onClick={() => shift(-1)} disabled={ym <= today.slice(0, 7)} aria-label="Mes anterior" className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#141210]/[0.06] disabled:opacity-25"><Icon name="left" size={18} /></button>
        <button type="button" onClick={() => shift(1)} aria-label="Mes siguiente" className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#141210]/[0.06]"><Icon name="right" size={18} /></button>
      </div>
      <div className="grid grid-cols-7">{["L", "M", "M", "J", "V", "S", "D"].map((l, i) => <span key={i} className="pb-1 text-center text-[12px] font-semibold text-[#756d63]">{l}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1" onPointerMove={over} onPointerLeave={() => { if (!drag.current?.moved) drag.current = null; }}>
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const closed = closedReason(cfg, d), past = d < today, level = blockLevel(cfg, blocks, d), n = counts[d] || 0;
          const inR = from && d >= from && d <= end, edge = d === from || d === end;
          const wide = inR && end !== from;
          return (
            <div key={d} className={`flex justify-center ${wide ? `bg-[#D4A017]/20 ${d === from ? "rounded-l-full" : ""} ${d === end ? "rounded-r-full" : ""}` : ""}`}>
              <button type="button" data-day={d} disabled={past} aria-pressed={!!inR}
                aria-label={`${longDate(d)}${closed ? `, ${closed.toLowerCase()}` : ""}${n ? `, ${n} ${n === 1 ? "cita" : "citas"}` : ""}${level ? ", ya tiene bloqueo" : ""}`}
                onPointerDown={(e) => { drag.current = e.pointerType === "mouse" ? { start: d, last: d, moved: false } : null; }} onClick={() => click(d)}
                className={`relative grid h-11 w-11 place-items-center rounded-full text-[16px] font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#D4A017] ${
                  edge && inR ? "bg-[#141210] text-white" : past ? "text-[#cfc8bd]" : closed ? "text-[#a39b90]" : level === "full" ? `text-[#6b645b] ${HATCH}` : "text-[#141210] hover:bg-[#141210]/[0.06]"} ${d === today && !(edge && inR) ? "ring-2 ring-inset ring-[#D4A017]" : ""}`}>
                {Number(d.slice(8))}
                {n > 0 && !past && <span className={`absolute bottom-[5px] h-[5px] w-[5px] rounded-full ${edge && inR ? "bg-[#F1CF6A]" : "bg-[#D4A017]"}`} />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const Title = ({ children, hint }) => (
  <p className="mb-2 flex items-baseline justify-between gap-3 text-[15px] font-semibold text-[#141210]">{children}{hint && <span className="text-right text-[13px] font-medium text-[#756d63]">{hint}</span>}</p>
);
const chip = (on) => `inline-flex h-11 items-center justify-center rounded-full px-4 text-[14px] font-semibold transition active:scale-[0.97] ${on ? "bg-[#141210] text-white" : "bg-white text-[#4a443d] ring-1 ring-inset ring-[#141210]/10 hover:ring-[#141210]/30"}`;
const scroller = "-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden";

const draftOf = (pre, today) => {
  const b = pre.edit;
  return {
    mode: b && blockRepeats(b) ? "semana" : "dias",
    date: b?.date || (pre.date && pre.date >= today ? pre.date : today), to: b?.to || null,
    weekdays: b?.weekdays || [], until_: !!b?.to,
    period: b?.period || "full", from: b?.from ?? null, until: b?.until ?? null,
    bays: Number(b?.bays) || 0, reason: b?.reason || "",
  };
};

// ─── Hoja de bloqueo ────────────────────────────────────────────────────────
export function BlockSheet({ pre, data, cfg, today, onClose, reload, onOpen }) {
  const ui = useUI();
  const [edit, setEdit] = useState(pre.edit || null);
  const [f, setF] = useState(() => draftOf(pre, today));
  const [view, setView] = useState(pre.view || "nuevo");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null); // citas por avisar después de guardar
  const [jump, setJump] = useState(0); // lleva el calendario al mes de un atajo
  const [told, setTold] = useState(() => new Set());
  // Lo que ya viene elegido se reemplaza con el primer toque; desde ahí, el segundo toque completa el rango
  const freshDay = useRef(true), freshHour = useRef(true);
  const set = (x) => setF((p) => ({ ...p, ...x }));
  const { remove } = useBlockActions(reload);
  const blocks = data.blocks || [];
  const now = Number(data.now) || 0;
  const close = useCallback(() => onClose(), [onClose]);

  const counts = useMemo(() => { const c = {}; for (const a of data.appts) if (a.iso && !a.cancelled) c[a.iso] = (c[a.iso] || 0) + 1; return c; }, [data.appts]);
  const openDays = Object.values(cfg.open).filter(Boolean);
  const first = Math.min(...openDays.map((o) => o[0])), last = Math.max(...openDays.map((o) => o[1]));
  const hours = Array.from({ length: last - first }, (_, i) => first + i);

  const draft = useMemo(() => {
    const week = f.mode === "semana";
    const d = { id: edit?.id, date: f.date, period: f.period, reason: f.reason.trim() || null };
    if (week) { d.weekdays = [...f.weekdays].sort(); if (f.until_ && f.to) d.to = f.to; }
    else if (f.to && f.to !== f.date) d.to = f.to;
    if (f.period === "hours") { d.from = f.from; d.until = f.until; }
    if (f.bays) d.bays = f.bays;
    if (edit?.skip) d.skip = edit.skip;
    return d;
  }, [f, edit]);
  const missing = f.mode === "semana" && !f.weekdays.length ? "Elige los días de la semana"
    : f.mode === "semana" && f.until_ && !f.to ? "Elige hasta qué día"
    : f.period === "hours" && f.from == null ? "Elige las horas" : null;
  const impact = useMemo(() => (missing ? null : blockImpact(cfg, data.appts, blocks, draft, today, now)), [missing, cfg, data.appts, blocks, draft, today, now]);

  const pickDay = (d, end, dragged) => {
    if (dragged) { freshDay.current = true; return set({ date: d, to: end }); }
    if (freshDay.current || f.to || d <= f.date) { freshDay.current = false; return set({ date: d, to: null }); }
    freshDay.current = true;
    set({ to: d });
  };
  const pickHour = (h) => {
    if (freshHour.current || f.from == null || h < f.from) { freshHour.current = false; return set({ from: h, until: h + 1 }); }
    freshHour.current = true;
    set({ until: h + 1 });
  };

  // Atajos: lo que más se usa, en un toque
  const quick = useMemo(() => {
    const out = [], o = closedReason(cfg, today) ? null : cfg.open[weekday(today)], h = Math.max(o?.[0] ?? 0, Math.ceil(now));
    if (o && h < o[1]) out.push(["Lo que queda de hoy", { date: today, to: null, period: "hours", from: h, until: o[1] }]);
    let t = addDays(today, 1);
    while (closedReason(cfg, t)) t = addDays(t, 1);
    out.push([t === addDays(today, 1) ? "Mañana todo el día" : `${cap(fmtDate(t))} todo el día`, { date: t, to: null, period: "full" }]);
    const mon = addDays(weekStart(today), 7);
    out.push(["La próxima semana", { date: mon, to: addDays(mon, 5), period: "full" }]);
    out.push(["Próximos 15 días", { date: today, to: addDays(today, 14), period: "full" }]);
    return out;
  }, [cfg, today, now]);

  const save = async () => {
    setBusy(true);
    try {
      const saved = await send(edit ? "PUT" : "POST", draft);
      const pend = impact?.conflicts || [];
      await reload();
      ui.toast(edit ? "Bloqueo actualizado" : "Listo: la página ya no ofrece esas horas", {
        undo: async () => { try { await (edit ? send("PUT", edit) : send("DELETE", { id: saved.id })); await reload(); } catch (e) { ui.toast(e.message, { tone: "error" }); } },
      });
      if (pend.length) setDone(pend); else onClose();
    } catch (e) { ui.toast(e.message, { tone: "error" }); }
    setBusy(false);
  };

  const notify = (a) => {
    openWA(a.client_phone, `Hola ${firstName(a.client_name)}, te escribimos de Esteticar. El ${longDate(a.iso)} a las ${hourLabel(a.hour ?? 8)} no podremos atenderte como estaba agendado. ¿Qué otro día te queda bien para reprogramar tu cita?`);
    setTold((s) => new Set(s).add(a.id));
  };
  const conflicts = (list, action) => (
    <ul className="divide-y divide-[#141210]/[0.06] overflow-hidden rounded-[18px] bg-white ring-1 ring-[#141210]/[0.07]">
      {list.map((a) => (
        <li key={a.id} className="flex items-center gap-2 pr-2.5">
          <button onClick={() => { onClose(); onOpen(a); }} className="min-w-0 flex-1 py-3 pl-3.5 text-left">
            <span className="block truncate text-[15px] font-semibold text-[#141210]">{a.client_name || "Cliente"}</span>
            <span className="block truncate text-[13px] text-[#5a534b]">{dayLabel(a.iso, today)}, {hourLabel(a.hour ?? 8)} · {a.service}</span>
          </button>
          {action && (stageOf(a) !== "agendado" ? <span className="shrink-0 pr-1 text-[13px] font-semibold text-[#756d63]">En el taller</span>
            : a.client_phone ? <Btn v={told.has(a.id) ? "soft" : "green"} className="!h-11 shrink-0" onClick={() => notify(a)}><Icon name={told.has(a.id) ? "check" : "chat"} size={16} />{told.has(a.id) ? "Avisado" : "Avisarle"}</Btn>
            : <span className="shrink-0 pr-1 text-[13px] text-[#756d63]">Sin celular</span>)}
        </li>
      ))}
    </ul>
  );

  if (done) {
    return (
      <Sheet open wide onClose={close} title={done.length === 1 ? "Falta mover una cita" : `Falta mover ${done.length} citas`} subtitle="El bloqueo ya está activo. Estas citas siguen en pie: avísales o cámbialas de día."
        footer={<Btn v="dark" s="lg" className="w-full" onClick={close}>Terminar</Btn>}>
        {conflicts(done, true)}
        <p className="mt-3 text-[13px] text-[#5a534b]">"Avisarle" abre WhatsApp con el mensaje escrito; tú lo envías. Toca el nombre para cambiar la cita de día.</p>
      </Sheet>
    );
  }

  const activeCount = blocks.filter((b) => !blockEnd(b) || blockEnd(b) >= today).length;
  const summary = missing ? missing : `${cap(blockWhen(draft))}, ${blockHoursText(draft)}`;
  const nothing = impact && impact.hours === 0;

  return (
    <Sheet open wide onClose={close} title={edit ? "Cambiar bloqueo" : "Bloquear agenda"} subtitle={edit ? undefined : "La página deja de ofrecer esas horas al instante."}
      footer={view === "nuevo" && (
        <div>
          <p aria-live="polite" className="text-[15px] font-semibold leading-snug text-[#141210]">{summary}{f.bays && !missing ? ` · ${blockScope(f)}` : ""}</p>
          {impact && <p className="text-[13px] text-[#5a534b]">{nothing ? "El taller ya está cerrado en ese horario." : `${impact.hours} ${impact.hours === 1 ? "hora" : "horas"} de taller en ${impact.days} ${impact.days === 1 ? "día" : "días"}${impact.open ? " durante los próximos 3 meses" : ""}`}</p>}
          <div className="mt-3 flex gap-2">
            {edit && <Btn v="dangerSoft" s="lg" onClick={() => { remove(edit); onClose(); }}>Quitar</Btn>}
            <Btn v="dark" s="lg" className="flex-1" disabled={busy || !!missing || nothing} onClick={save}><Icon name="lock" size={17} />{busy ? "Guardando…" : edit ? "Guardar cambios" : "Bloquear"}</Btn>
          </div>
        </div>
      )}>
      {!edit && activeCount > 0 && (
        <Segmented className="mb-5 flex w-full [&>button]:flex-1" value={view} onChange={setView} options={[["nuevo", "Nuevo"], ["lista", `Bloqueos activos · ${activeCount}`]]} />
      )}
      {view === "lista" ? (
        activeCount ? <BlockList blocks={blocks} today={today} reload={reload} onEdit={(b) => { setEdit(b); setF(draftOf({ edit: b }, today)); freshDay.current = freshHour.current = true; setJump((n) => n + 1); setView("nuevo"); }} />
          : <Empty icon="lock" title="No hay bloqueos" text="Toda la agenda está abierta en su horario normal." action={<Btn onClick={() => setView("nuevo")}>Bloquear agenda</Btn>} />
      ) : (
        <div className="space-y-6">
          {!edit && (
            <div className={scroller}>
              {quick.map(([label, x]) => (
                <button key={label} type="button" className={`${chip(false)} shrink-0 whitespace-nowrap`} onClick={() => { freshDay.current = freshHour.current = true; set({ mode: "dias", from: null, until: null, ...x }); setJump((n) => n + 1); }}>{label}</button>
              ))}
            </div>
          )}

          <section>
            <Title hint={f.mode === "dias" ? (f.to ? null : "Para varios días, toca también el último") : null}>¿Qué días?</Title>
            <Segmented className="mb-3 flex w-full [&>button]:flex-1" value={f.mode} onChange={(mode) => { freshDay.current = true; set({ mode, to: null, until_: false, weekdays: mode === "semana" && !f.weekdays.length && weekday(f.date) ? [weekday(f.date)] : f.weekdays, ...(mode === "semana" ? { date: edit?.date || today } : {}) }); }} options={[["dias", "Un día o varios"], ["semana", "Cada semana"]]} />
            {f.mode === "dias" ? (
              <RangeCalendar key={jump} from={f.date} to={f.to} onRange={pickDay} today={today} cfg={cfg} blocks={blocks.filter((b) => b.id !== edit?.id)} counts={counts} />
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-6 gap-1.5">
                  {WEEKDAYS.map(([d, short, name]) => {
                    const on = f.weekdays.includes(d);
                    return <button key={d} type="button" aria-pressed={on} aria-label={name} disabled={!cfg.open[d]} onClick={() => set({ weekdays: on ? f.weekdays.filter((x) => x !== d) : [...f.weekdays, d] })} className={`${chip(on)} !h-12 !px-0 disabled:opacity-40`}>{short}</button>;
                  })}
                </div>
                <Segmented className="flex w-full [&>button]:flex-1" value={f.until_ ? "fecha" : "siempre"} onChange={(v) => set({ until_: v === "fecha", to: v === "fecha" ? f.to : null })} options={[["siempre", "Hasta que yo lo quite"], ["fecha", "Hasta una fecha"]]} />
                {f.until_ && <DateField value={f.to || ""} onChange={(d) => (d >= today ? set({ to: d }) : ui.toast("Elige una fecha de hoy en adelante", { tone: "error" }))} today={today} cfg={cfg} placeholder="Último día" />}
              </div>
            )}
          </section>

          <section>
            <Title hint={f.period === "hours" ? "Toca la primera hora y la última" : null}>¿Qué horas?</Title>
            <Segmented className="flex w-full [&>button]:flex-1" value={f.period} onChange={(period) => { freshHour.current = true; set({ period }); }} options={[["full", "Todo el día"], ["morning", "Mañana"], ["afternoon", "Tarde"], ["hours", "Horas"]]} />
            {f.period === "hours" && (
              <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {hours.map((h) => {
                  const on = f.from != null && h >= f.from && h < f.until;
                  return <button key={h} type="button" aria-pressed={on} onClick={() => pickHour(h)} aria-label={`De ${hourLabel(h)} a ${hourLabel(h + 1)}`} className={`h-12 rounded-xl text-[14px] font-semibold tabular-nums transition active:scale-[0.97] ${on ? "bg-[#141210] text-white" : "bg-white text-[#141210] ring-1 ring-inset ring-[#141210]/10 hover:ring-[#141210]/30"}`}>{hourLabel(h)}</button>;
                })}
              </div>
            )}
            {f.period === "hours" && impact?.pause && <p className="mt-2 text-[13px] text-[#5a534b]">Pausa corta: no llegan carros en ese rato, pero los trabajos que ya empezaron siguen.</p>}
          </section>

          {cfg.bays > 1 && (
            <section>
              <Title>¿Cuánto del taller?</Title>
              <div className={scroller}>
                {[0, ...Array.from({ length: cfg.bays - 1 }, (_, i) => i + 1)].map((n) => (
                  <button key={n} type="button" aria-pressed={f.bays === n} onClick={() => set({ bays: n })} className={`${chip(f.bays === n)} shrink-0 whitespace-nowrap`}>{n ? `Solo ${n} ${n === 1 ? "puesto" : "puestos"}` : "Todo el taller"}</button>
                ))}
              </div>
              {f.bays > 0 && <p className="mt-2 text-[13px] text-[#5a534b]">La página sigue recibiendo reservas para {cfg.bays - f.bays === 1 ? "el puesto que queda" : `los ${cfg.bays - f.bays} puestos que quedan`}.</p>}
            </section>
          )}

          <section>
            <Title hint="Solo lo ven ustedes">Motivo</Title>
            <div className={`${scroller} mb-2`}>
              {REASONS.map((r) => <button key={r} type="button" aria-pressed={f.reason === r} onClick={() => set({ reason: f.reason === r ? "" : r })} className={`${chip(f.reason === r)} shrink-0 whitespace-nowrap`}>{r}</button>)}
            </div>
            <input className={inputCls} maxLength={80} placeholder="Otro motivo (opcional)" aria-label="Motivo" value={f.reason} onChange={(e) => set({ reason: e.target.value })} />
          </section>

          {impact?.conflicts.length > 0 && (
            <section>
              <p className="mb-2 flex items-start gap-2 text-[14px] font-medium leading-snug text-amber-800"><Icon name="alert" size={18} className="mt-px" />{impact.conflicts.length === 1 ? "Hay una cita en ese horario. No se cancela sola: al bloquear te ayudamos a avisarle." : `Hay ${impact.conflicts.length} citas en ese horario. No se cancelan solas: al bloquear te ayudamos a avisarles.`}</p>
              {conflicts(impact.conflicts)}
            </section>
          )}
        </div>
      )}
    </Sheet>
  );
}

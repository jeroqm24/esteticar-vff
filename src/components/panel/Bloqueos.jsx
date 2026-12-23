// Bloqueos de la agenda. Una pregunta por pantalla: qué bloquear, qué días, qué horas y listo.
// La página deja de ofrecer esas horas al instante. Las citas que ya existen no se tocan: se avisa cuáles se cruzan.
import React, { useMemo, useState } from "react";
import { weekday, fmtDate, blockWhen, blockHoursText, blockRepeats, blockEnd } from "../../lib/agenda";
import { api, newId, cap, blockImpact, blockLevel, blocksOf, closedReason, hourLabel, dayLabel, firstName, longDate, openWA, stageOf } from "./lib";
import { Btn, Icon, Sheet, inputCls, useUI } from "./ui";
import { DateField, HATCH } from "./DatePicker";
import { putBlock, dropBlock } from "./sync";

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const WEEKDAYS = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"]];
const pad = (n) => String(n).padStart(2, "0");
// Repetir el mismo envío no duplica nada (el id ya va puesto), así que un tropiezo de la red se reintenta solo.
const send = async (method, body) => {
  const go = () => api("/api/appointments?action=blocks", { method, keepalive: true, wait: 12000, body: JSON.stringify(body) });
  try { return await go(); } catch (e) { if (e.status && e.status < 500) throw e; return go(); }
};
const saveBlock = (change, b, isNew) => change("bloqueos", putBlock(b), () => send(isNew ? "POST" : "PUT", b));
const removeBlock = (change, b) => change("bloqueos", dropBlock(b.id), () => send("DELETE", { id: b.id }));

const isLong = (b) => blockRepeats(b) || !!(b.to && b.to !== b.date);
/** "Miércoles, 30 de diciembre" · "Del miércoles, 30 de diciembre al viernes, 8 de enero" · "De lunes a viernes" */
const whenText = (b) => {
  if (blockRepeats(b)) return cap(blockWhen(b));
  const skip = b.skip?.length ? ` (menos ${b.skip.slice(0, 3).map(fmtDate).join(", ")}${b.skip.length > 3 ? " y otros" : ""})` : "";
  return `${isLong(b) ? `Del ${longDate(b.date).replace(",", "")} al ${longDate(b.to).replace(",", "")}` : cap(longDate(b.date).replace(",", ""))}${skip}`;
};
const scopeText = (b) => (Number(b.bays) > 0 ? `Solo ${b.bays} ${Number(b.bays) === 1 ? "puesto" : "puestos"}` : "Todo el taller");
export const activeBlocks = (blocks, today) => (blocks || []).filter((b) => !blockEnd(b) || blockEnd(b) >= today).sort((a, b) => a.date.localeCompare(b.date));

// ─── Aviso dentro del día ───────────────────────────────────────────────────
export function DayBlocks({ blocks, day, onBlock }) {
  const all = blocksOf(blocks, day);
  // Si el día entero está cerrado, los bloqueos de unas horas sobran
  const whole = all.filter((b) => b.period === "full" && !Number(b.bays));
  const list = whole.length ? whole : all;
  if (!list.length) return null;
  return (
    <ul className="space-y-2">
      {list.map((b) => (
        <li key={b.id} className="flex items-center gap-3 rounded-[18px] bg-[#e9e4da] py-2.5 pl-4 pr-2.5">
          <Icon name="lock" size={19} className="text-[#141210]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug text-[#141210]">Bloqueado {blockHoursText(b)}{Number(b.bays) > 0 ? `, ${scopeText(b).toLowerCase()}` : ""}</span>
            {b.reason && <span className="block truncate text-[14px] text-[#5a534b]">{b.reason}</span>}
          </span>
          <Btn v="white" className="!h-11 shrink-0" onClick={() => onBlock({ remove: b, day })}>Quitar</Btn>
        </li>
      ))}
    </ul>
  );
}

// ─── Pantalla "Bloqueos": todo lo que está bloqueado, en un solo lugar ──────
export function BlocksPage({ blocks, today, onBlock }) {
  const list = activeBlocks(blocks, today);
  const groups = [
    ["Bloqueado ahora", list.filter((b) => !blockRepeats(b) && b.date <= today)],
    ["Próximos", list.filter((b) => !blockRepeats(b) && b.date > today)],
    ["Se repiten cada semana", list.filter(blockRepeats)],
  ].filter(([, l]) => l.length);
  return (
    <div className="max-w-[720px]">
      <Btn v="dark" s="lg" className="w-full sm:w-auto sm:px-7" onClick={() => onBlock({})}><Icon name="plus" size={18} />Bloquear días u horas</Btn>
      {!list.length && (
        <div className="mt-4 rounded-[20px] bg-white p-5 ring-1 ring-[#141210]/[0.07]">
          <p className="text-[16px] font-semibold text-[#141210]">No tienes nada bloqueado</p>
          <p className="mt-1 text-[15px] leading-relaxed text-[#5a534b]">La página recibe reservas en el horario normal. Domingos y festivos ya están cerrados solos.</p>
        </div>
      )}
      {groups.map(([name, l]) => (
        <section key={name} className="mt-6">
          <h2 className="mb-2 text-[15px] font-semibold text-[#141210]">{name}</h2>
          <ul className="space-y-2.5">
            {l.map((b) => (
              <li key={b.id} className="rounded-[20px] bg-white p-4 ring-1 ring-[#141210]/[0.07] sm:flex sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-heading text-[17px] font-extrabold leading-snug tracking-[-0.01em] text-[#141210]">{whenText(b)}</p>
                  <p className="mt-0.5 text-[15px] text-[#5a534b]">{cap(blockHoursText(b))}{Number(b.bays) > 0 ? `, ${scopeText(b).toLowerCase()}` : ""}{b.reason ? ` · ${b.reason}` : ""}</p>
                </div>
                <div className="mt-3 flex gap-2 sm:mt-0">
                  <Btn v="soft" className="flex-1 sm:flex-none" onClick={() => onBlock({ edit: b })}>Cambiar</Btn>
                  <Btn v="dangerSoft" className="flex-1 sm:flex-none" onClick={() => onBlock({ remove: b })}>Quitar</Btn>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ─── Quitar: si dura varios días, pregunta si es solo ese día o todo ────────
function RemoveSheet({ b, day, onClose, change }) {
  const ui = useUI();
  const run = (saving, ok) => {
    onClose(); ui.toast(ok);
    saving.catch((e) => ui.toast(`El bloqueo no se quitó: ${e.message}`, { tone: "error" }));
  };
  const one = day && isLong(b);
  return (
    <Sheet open onClose={onClose} title="¿Quitar el bloqueo?" subtitle="La página vuelve a ofrecer esas horas.">
      <div className="rounded-[18px] bg-white p-4 ring-1 ring-[#141210]/[0.07]">
        <p className="text-[16px] font-semibold leading-snug text-[#141210]">{whenText(b)}</p>
        <p className="mt-0.5 text-[15px] text-[#5a534b]">{cap(blockHoursText(b))}{b.reason ? ` · ${b.reason}` : ""}</p>
      </div>
      <div className="mt-4 space-y-2">
        {one && <Btn v="dark" s="lg" className="w-full" onClick={() => run(saveBlock(change, { ...b, skip: [...(b.skip || []), day] }), `Listo, se quitó solo el ${fmtDate(day)}`)}>Solo el {longDate(day).replace(",", "")}</Btn>}
        <Btn v={one ? "dangerSoft" : "dark"} s="lg" className="w-full" onClick={() => run(removeBlock(change, b), "Listo, se quitó el bloqueo")}>{one ? "Quitarlo todo" : "Sí, quitar"}</Btn>
        <Btn v="soft" s="lg" className="w-full" onClick={onClose}>No, dejarlo así</Btn>
      </div>
    </Sheet>
  );
}

// ─── Calendario para elegir días ────────────────────────────────────────────
function DaysCalendar({ from, to, onPick, today, cfg, blocks, counts }) {
  const [ym, setYm] = useState((from || today).slice(0, 7));
  const [y, m] = ym.split("-").map(Number);
  const lead = (weekday(`${ym}-01`) + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${ym}-${pad(i + 1)}`)];
  const shift = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setYm(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`); };
  const end = to || from;
  const marked = cells.some((d) => d && d >= today && blockLevel(cfg, blocks, d) === "full"), busy = cells.some((d) => d && d >= today && counts[d]);
  return (
    <div className="select-none rounded-[20px] bg-white p-3 ring-1 ring-[#141210]/[0.07] sm:p-4">
      <div className="mb-2 flex items-center">
        <p className="flex-1 pl-1.5 font-heading text-[18px] font-extrabold tracking-[-0.02em] text-[#141210]">{MONTHS[m - 1]} <span className="text-[#8a8278]">{y}</span></p>
        <button type="button" onClick={() => shift(-1)} disabled={ym <= today.slice(0, 7)} aria-label="Mes anterior" className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#141210]/[0.06] disabled:opacity-25"><Icon name="left" size={18} /></button>
        <button type="button" onClick={() => shift(1)} aria-label="Mes siguiente" className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#141210]/[0.06]"><Icon name="right" size={18} /></button>
      </div>
      <div className="grid grid-cols-7">{["L", "M", "M", "J", "V", "S", "D"].map((l, i) => <span key={i} className="pb-1 text-center text-[12px] font-semibold text-[#756d63]">{l}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const closed = closedReason(cfg, d), past = d < today, level = blockLevel(cfg, blocks, d), n = counts[d] || 0;
          const inR = from && d >= from && d <= end, edge = d === from || d === end;
          const wide = inR && end !== from;
          return (
            <div key={d} className={`flex justify-center ${wide ? `bg-[#D4A017]/20 ${d === from ? "rounded-l-full" : ""} ${d === end ? "rounded-r-full" : ""}` : ""}`}>
              <button type="button" data-day={d} disabled={past} aria-pressed={!!inR}
                aria-label={`${longDate(d)}${closed ? `, ${closed.toLowerCase()}` : ""}${n ? `, ${n} ${n === 1 ? "cita" : "citas"}` : ""}${level ? ", ya tiene bloqueo" : ""}`}
                onClick={() => onPick(d)}
                className={`relative grid h-11 w-11 place-items-center rounded-full text-[16px] font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#D4A017] ${
                  edge && inR ? "bg-[#141210] text-white" : past ? "text-[#cfc8bd]" : closed ? "text-[#a39b90]" : level === "full" ? `text-[#6b645b] ${HATCH}` : "text-[#141210] hover:bg-[#141210]/[0.06]"} ${d === today && !(edge && inR) ? "ring-2 ring-inset ring-[#D4A017]" : ""}`}>
                {Number(d.slice(8))}
                {n > 0 && !past && <span className={`absolute bottom-[5px] h-[5px] w-[5px] rounded-full ${edge && inR ? "bg-[#F1CF6A]" : "bg-[#D4A017]"}`} />}
              </button>
            </div>
          );
        })}
      </div>
      {(marked || busy) && (
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 px-1.5 text-[13px] text-[#5a534b]">
          {busy && <span className="inline-flex items-center gap-1.5"><span className="h-[6px] w-[6px] rounded-full bg-[#D4A017]" />Hay citas</span>}
          {marked && <span className="inline-flex items-center gap-1.5"><span className={`h-4 w-4 rounded-full ring-1 ring-[#141210]/15 ${HATCH}`} />Ya está bloqueado</span>}
        </p>
      )}
    </div>
  );
}


// ─── Piezas del paso a paso ─────────────────────────────────────────────────
const Option = ({ title, text, on, onClick }) => (
  <button type="button" onClick={onClick} aria-pressed={on} className={`flex min-h-[68px] w-full items-center gap-3 rounded-[18px] bg-white px-4 py-3 text-left transition active:scale-[0.99] ${on ? "ring-2 ring-[#141210]" : "ring-1 ring-[#141210]/[0.1] hover:ring-[#141210]/30"}`}>
    <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold leading-snug text-[#141210]">{title}</span>{text && <span className="block text-[14px] leading-snug text-[#5a534b]">{text}</span>}</span>
    <Icon name={on ? "check" : "right"} size={20} className={on ? "text-[#141210]" : "text-[#b3aca2]"} />
  </button>
);
const Row = ({ label, value, onClick }) => (
  <button type="button" onClick={onClick} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-[#F7F5F0]">
    <span className="min-w-0 flex-1"><span className="block text-[13px] text-[#5a534b]">{label}</span><span className="block text-[16px] font-semibold leading-snug text-[#141210]">{value}</span></span>
    <span className="shrink-0 text-[14px] font-semibold text-[#7a5800]">Cambiar</span>
  </button>
);

const draftOf = (b, day) => ({
  kind: b ? (blockRepeats(b) ? "semana" : isLong(b) ? "varios" : "dia") : null,
  date: b?.date || day || null, to: b?.to || null, weekdays: b?.weekdays || [], limit: !!b?.to,
  period: b?.period || null, from: b?.from ?? 12, until: b?.until ?? 13, bays: Number(b?.bays) || 0, reason: b?.reason || "",
});

// ─── Bloquear, paso a paso ──────────────────────────────────────────────────
function BlockForm({ edit, day, data, cfg, today, onClose, change, onOpen, onSeeAll }) {
  const ui = useUI();
  const [f, setF] = useState(() => draftOf(edit, day));
  const [step, setStep] = useState(edit ? "revisar" : "tipo");
  const [review, setReview] = useState(!!edit); // ya llegó al resumen: cada cambio vuelve ahí
  const [done, setDone] = useState(null); // { saved, conflicts, ok }: ok cuando el servidor confirma
  const [told, setTold] = useState(() => new Set());
  const set = (x) => setF((p) => ({ ...p, ...x }));
  const blocks = useMemo(() => data.blocks || [], [data.blocks]);
  const now = Number(data.now) || 0;
  const counts = useMemo(() => { const c = {}; for (const a of data.appts) if (a.iso && !a.cancelled) c[a.iso] = (c[a.iso] || 0) + 1; return c; }, [data.appts]);
  const openDays = Object.values(cfg.open).filter(Boolean);
  const first = Math.min(...openDays.map((o) => o[0])), last = Math.max(...openDays.map((o) => o[1]));
  const span = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

  const draft = useMemo(() => {
    const d = { id: edit?.id, date: f.date || today, period: f.period || "full", reason: f.reason.trim() || null };
    if (f.kind === "semana") { d.date = edit?.date || today; d.weekdays = [...f.weekdays].sort(); if (f.limit && f.to) d.to = f.to; }
    else if (f.kind === "varios" && f.to && f.to !== f.date) d.to = f.to;
    if (d.period === "hours") { d.from = f.from; d.until = f.until; }
    if (f.bays) d.bays = f.bays;
    if (edit?.skip && f.kind !== "dia") d.skip = edit.skip;
    return d;
  }, [f, edit, today]);
  const impact = useMemo(() => (step === "revisar" && !done ? blockImpact(cfg, data.appts, blocks, draft, today, now) : null), [step, done, cfg, data.appts, blocks, draft, today, now]);

  const goto = (s) => { setStep(s); if (s === "revisar") setReview(true); };
  const next = (s) => goto(review ? "revisar" : s);
  const back = { dias: review ? "revisar" : "tipo", horas: review ? "revisar" : "dias", taller: "revisar", revisar: edit ? null : "horas" }[step];

  // Hoy, lo que queda: va directo al resumen
  const todayOpen = closedReason(cfg, today) ? null : cfg.open[weekday(today)];
  const nowH = Math.max(todayOpen?.[0] ?? 0, Math.floor(now));
  const restOfDay = todayOpen && nowH < todayOpen[1];

  const pickKind = (kind) => { set({ kind, to: null, limit: false, ...(kind === "varios" ? { date: null } : kind === "dia" ? { date: f.date || null } : {}) }); setStep("dias"); };
  const pickDay = (d) => {
    if (f.kind === "dia") return set({ date: d });
    if (!f.date || f.to || d <= f.date) return set({ date: d, to: null });
    set({ to: d });
  };
  const pickPeriod = (period) => { set({ period }); if (period !== "hours") next("revisar"); };

  // La pantalla cambia de una vez; el servidor confirma por detrás. Si falla, vuelve al resumen con todo como estaba.
  const save = () => {
    const item = edit ? draft : { ...draft, id: newId() };
    setDone({ saved: item, conflicts: impact?.conflicts || [], ok: false });
    saveBlock(change, item, !edit).then(
      (saved) => setDone((d) => d && { ...d, saved, ok: true }),
      (e) => { setDone(null); ui.toast(`No quedó ${edit ? "guardado" : "bloqueado"}: ${e.message}`, { tone: "error" }); },
    );
  };
  const undo = () => {
    (edit ? saveBlock(change, edit) : removeBlock(change, done.saved)).catch((e) => ui.toast(`No se pudo deshacer: ${e.message}`, { tone: "error" }));
    onClose();
    ui.toast(edit ? "Listo, quedó como estaba antes" : "Listo, se quitó el bloqueo");
  };

  const notify = (a) => {
    openWA(a.client_phone, `Hola ${firstName(a.client_name)}, te escribimos de Esteticar. El ${longDate(a.iso)} a las ${hourLabel(a.hour ?? 8)} no podremos atenderte como estaba agendado. ¿Qué otro día te queda bien para reprogramar tu cita?`);
    setTold((s) => new Set(s).add(a.id));
  };
  const conflictList = (list, action) => (
    <ul className="divide-y divide-[#141210]/[0.06] overflow-hidden rounded-[18px] bg-white ring-1 ring-[#141210]/[0.07]">
      {list.map((a) => (
        <li key={a.id} className="flex items-center gap-2 pr-2.5">
          <button onClick={() => { onClose(); onOpen(a); }} className="min-w-0 flex-1 py-3 pl-4 text-left">
            <span className="block truncate text-[16px] font-semibold text-[#141210]">{a.client_name || "Cliente"}</span>
            <span className="block truncate text-[14px] text-[#5a534b]">{dayLabel(a.iso, today)}, {hourLabel(a.hour ?? 8)} · {a.service}</span>
          </button>
          {action && (stageOf(a) !== "agendado" ? <span className="shrink-0 pr-1 text-[14px] text-[#5a534b]">Ya está aquí</span>
            : a.client_phone ? <Btn v={told.has(a.id) ? "soft" : "green"} className="shrink-0" onClick={() => notify(a)}>{told.has(a.id) ? "Avisado" : "Avisarle"}</Btn>
            : <span className="shrink-0 pr-1 text-[14px] text-[#5a534b]">Sin celular</span>)}
        </li>
      ))}
    </ul>
  );

  // ── Ya quedó ──
  if (done) {
    const n = done.conflicts.length;
    return (
      <Sheet open onClose={onClose} title={edit ? "Cambio guardado" : "Quedó bloqueado"}
        footer={<div className="space-y-2">
          <Btn v="dark" s="lg" className="w-full" onClick={onClose}>Listo</Btn>
          <div className="flex gap-2">
            <Btn v="soft" className="flex-1 !px-2" onClick={undo}>Deshacer</Btn>
            <Btn v="soft" className="flex-1 !px-2" onClick={onSeeAll}>Ver bloqueos</Btn>
          </div>
        </div>}>
        <div className="flex items-start gap-3 rounded-[18px] bg-emerald-50 p-4 ring-1 ring-emerald-600/15">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#1a8f47] text-white"><Icon name="check" size={18} strokeWidth={2.4} /></span>
          <span className="min-w-0"><span className="block text-[16px] font-semibold leading-snug text-[#141210]">{whenText(done.saved)}, {blockHoursText(done.saved)}</span><span className="mt-0.5 block text-[15px] text-[#4a443d]">{!done.ok ? "Avisándole a la página…" : done.saved.bays ? `La página recibe menos reservas: ${scopeText(done.saved).toLowerCase()} fuera de servicio.` : "La página ya no ofrece esas horas."}</span></span>
        </div>
        {n > 0 && (
          <section className="mt-6">
            <h3 className="text-[17px] font-semibold text-[#141210]">{n === 1 ? "Hay una cita en esas horas" : `Hay ${n} citas en esas horas`}</h3>
            <p className="mb-3 mt-0.5 text-[15px] leading-relaxed text-[#5a534b]">{n === 1 ? "No se cancela sola." : "No se cancelan solas."} "Avisarle" abre WhatsApp con el mensaje ya escrito.</p>
            {conflictList(done.conflicts, true)}
          </section>
        )}
      </Sheet>
    );
  }

  const TITLES = {
    tipo: "¿Qué quieres bloquear?",
    dias: f.kind === "semana" ? "¿Qué días de la semana?" : f.kind === "dia" ? "¿Qué día?" : !f.date ? "Toca el primer día" : !f.to ? "Ahora toca el último día" : "¿Esos días?",
    horas: "¿A qué horas?", taller: "¿Cuánto del taller?", revisar: edit ? "Cambiar bloqueo" : "¿Todo bien?",
  };
  const order = ["tipo", "dias", "horas", "revisar"];
  const daysReady = f.kind === "semana" ? f.weekdays.length > 0 && (!f.limit || !!f.to) : f.kind === "varios" ? !!(f.date && f.to) : !!f.date;
  const dayText = f.kind === "semana" ? "" : f.kind === "varios" ? (f.date ? `Del ${longDate(f.date).replace(",", "")}${f.to ? ` al ${longDate(f.to).replace(",", "")}` : " al…"}` : "") : f.date ? cap(longDate(f.date).replace(",", "")) : "";
  const closedDay = f.kind === "dia" && f.date ? closedReason(cfg, f.date) : null;
  const nothing = impact?.hours === 0;

  return (
    <Sheet open onClose={onClose} title={TITLES[step]} subtitle={review ? undefined : `Paso ${order.indexOf(step) + 1} de 4`}
      footer={step === "tipo" ? null : (
        <div>
          {step === "dias" && dayText && <p aria-live="polite" className="mb-3 text-[16px] font-semibold leading-snug text-[#141210]">{dayText}{closedDay ? `: ${closedDay === "Domingo" ? "los domingos ya está cerrado" : closedDay.startsWith("Festivo") ? "es festivo, ya está cerrado" : "ya está cerrado"}` : ""}</p>}
          <div className="flex gap-2">
            {back && <Btn v="soft" s="lg" onClick={() => setStep(back)}><Icon name="left" size={18} />Atrás</Btn>}
            {step === "dias" && <Btn v="dark" s="lg" className="flex-1" disabled={!daysReady || !!closedDay} onClick={() => next("horas")}>Seguir</Btn>}
            {step === "horas" && f.period === "hours" && <Btn v="dark" s="lg" className="flex-1" onClick={() => next("revisar")}>Seguir</Btn>}
            {step === "revisar" && <Btn v="dark" s="lg" className="flex-1" disabled={nothing} onClick={save}>{edit ? "Guardar" : "Sí, bloquear"}</Btn>}
          </div>
        </div>
      )}>
      {step === "tipo" && (
        <div className="space-y-2.5">
          {restOfDay && <Option title="Lo que queda de hoy" text="La página no recibe más carros por hoy" onClick={() => { set({ kind: "dia", date: today, to: null, period: "hours", from: nowH, until: todayOpen[1] }); goto("revisar"); }} />}
          <Option title="Un día" text="Completo o solo unas horas" onClick={() => pickKind("dia")} />
          <Option title="Varios días seguidos" text="Vacaciones, un viaje, un arreglo del local" onClick={() => pickKind("varios")} />
          <Option title="Algo que se repite cada semana" text="El almuerzo, los sábados en la tarde" onClick={() => pickKind("semana")} />
        </div>
      )}

      {step === "dias" && f.kind !== "semana" && <DaysCalendar from={f.date} to={f.to} onPick={pickDay} today={today} cfg={cfg} blocks={blocks.filter((b) => b.id !== edit?.id)} counts={counts} />}
      {step === "dias" && f.kind === "semana" && (
        <div>
          <div className="grid grid-cols-2 gap-2">
            {WEEKDAYS.filter(([d]) => cfg.open[d]).map(([d, name]) => {
              const on = f.weekdays.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on} onClick={() => set({ weekdays: on ? f.weekdays.filter((x) => x !== d) : [...f.weekdays, d] })}
                  className={`flex h-14 items-center justify-between rounded-[16px] px-4 text-[16px] font-semibold transition active:scale-[0.98] ${on ? "bg-[#141210] text-white" : "bg-white text-[#141210] ring-1 ring-inset ring-[#141210]/[0.12]"}`}>{name}{on && <Icon name="check" size={18} />}</button>
              );
            })}
          </div>
          <h3 className="mb-2 mt-6 text-[17px] font-semibold text-[#141210]">¿Hasta cuándo?</h3>
          <div className="space-y-2">
            {[[false, "Siempre, hasta que yo lo quite"], [true, "Hasta una fecha"]].map(([v, t]) => (
              <button key={t} type="button" role="radio" aria-checked={f.limit === v} onClick={() => set({ limit: v, to: v ? f.to : null })} className={`flex h-14 w-full items-center gap-3 rounded-[16px] bg-white px-4 text-left text-[16px] font-medium text-[#141210] ${f.limit === v ? "ring-2 ring-[#141210]" : "ring-1 ring-[#141210]/[0.12]"}`}>
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 ${f.limit === v ? "ring-[#141210]" : "ring-[#b3aca2]"}`}>{f.limit === v && <span className="h-2.5 w-2.5 rounded-full bg-[#141210]" />}</span>{t}
              </button>
            ))}
            {f.limit && <DateField value={f.to || ""} onChange={(d) => (d >= today ? set({ to: d }) : ui.toast("Elige una fecha de hoy en adelante", { tone: "error" }))} today={today} cfg={cfg} placeholder="Elegir el último día" />}
          </div>
        </div>
      )}

      {step === "horas" && (
        <div className="space-y-2.5">
          <Option title="Todo el día" on={f.period === "full"} onClick={() => pickPeriod("full")} />
          <Option title="Solo la mañana" text="Desde que abren hasta las 12" on={f.period === "morning"} onClick={() => pickPeriod("morning")} />
          <Option title="Solo la tarde" text="De las 12 hasta que cierran" on={f.period === "afternoon"} onClick={() => pickPeriod("afternoon")} />
          <Option title="Otras horas" text="Tú dices desde y hasta qué hora" on={f.period === "hours"} onClick={() => pickPeriod("hours")} />
          {f.period === "hours" && (
            <div className="grid grid-cols-2 gap-3 pt-2">
              <label className="block text-[15px] font-semibold text-[#141210]">Desde las
                <select className={`${inputCls} mt-1.5 !h-14 font-semibold`} value={f.from} onChange={(e) => { const h = Number(e.target.value); set({ from: h, until: Math.max(h + 1, f.until) }); }}>{span(first, last - 1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select>
              </label>
              <label className="block text-[15px] font-semibold text-[#141210]">Hasta las
                <select className={`${inputCls} mt-1.5 !h-14 font-semibold`} value={f.until} onChange={(e) => set({ until: Number(e.target.value) })}>{span(f.from + 1, last).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select>
              </label>
            </div>
          )}
        </div>
      )}

      {step === "taller" && (
        <div className="space-y-2.5">
          <Option title="Todo el taller" text="La página no recibe ningún carro" on={!f.bays} onClick={() => { set({ bays: 0 }); setStep("revisar"); }} />
          {span(1, cfg.bays - 1).map((n) => <Option key={n} title={`Solo ${n} ${n === 1 ? "puesto" : "puestos"}`} text={`La página sigue recibiendo carros en ${cfg.bays - n === 1 ? "el otro puesto" : `los otros ${cfg.bays - n} puestos`}`} on={f.bays === n} onClick={() => { set({ bays: n }); setStep("revisar"); }} />)}
        </div>
      )}

      {step === "revisar" && (
        <div className="space-y-5">
          <div className="divide-y divide-[#141210]/[0.07] overflow-hidden rounded-[20px] bg-white ring-1 ring-[#141210]/[0.08]">
            <Row label="Días" value={whenText(draft)} onClick={() => setStep("dias")} />
            <Row label="Horas" value={cap(blockHoursText(draft))} onClick={() => setStep("horas")} />
            {cfg.bays > 1 && <Row label="Qué se bloquea" value={scopeText(draft)} onClick={() => setStep("taller")} />}
          </div>
          {nothing && <p className="text-[15px] font-medium text-amber-800">El taller ya está cerrado en ese horario. Cambia el día o las horas.</p>}
          {impact?.pause && <p className="text-[15px] leading-relaxed text-[#5a534b]">No llegan carros en ese rato, pero los trabajos que ya empezaron siguen.</p>}
          {impact?.conflicts.length > 0 && (
            <section>
              <p className="mb-2 text-[15px] leading-relaxed text-[#141210]"><strong>{impact.conflicts.length === 1 ? "Hay una cita en esas horas." : `Hay ${impact.conflicts.length} citas en esas horas.`}</strong> {impact.conflicts.length === 1 ? "No se cancela sola. Después de bloquear puedes avisarle." : "No se cancelan solas. Después de bloquear puedes avisarles."}</p>
              {conflictList(impact.conflicts)}
            </section>
          )}
          <label className="block text-[15px] font-semibold text-[#141210]">Motivo <span className="font-normal text-[#5a534b]">(opcional, solo lo ven ustedes)</span>
            <input className={`${inputCls} mt-1.5 font-normal`} maxLength={80} placeholder="Vacaciones, almuerzo…" value={f.reason} onChange={(e) => set({ reason: e.target.value })} />
          </label>
        </div>
      )}
    </Sheet>
  );
}

/** pre: {} o { date } para bloquear · { edit } para cambiar · { remove, day } para quitar */
export function BlockSheet({ pre, onSeeAll, ...p }) {
  if (pre.remove) return <RemoveSheet b={pre.remove} day={pre.day} onClose={p.onClose} change={p.change} />;
  return <BlockForm edit={pre.edit} day={pre.date} onSeeAll={onSeeAll} {...p} />;
}

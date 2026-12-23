import React, { useMemo, useState } from "react";
import { fmtDate, fmtHour, addDays, weekday } from "../../lib/agenda";
import { cap, dayLabel, hourLabel, longDate, weekStart, stageOf, STAGE, NEXT_STAGE, NEXT_LABEL, PAY, isPickup, norm, last10, prettyPhone, money, priceOf, loadByHour, daySpans, closedReason, blockedBays, blockLevel, blocksOf } from "./lib";
import { Btn, Icon, Chip, Card, Segmented, Empty } from "./ui";
import { DatePopover, HATCH } from "./DatePicker";
import { DayBlocks, BlocksPage, activeBlocks } from "./Bloqueos";
import { blockHoursText } from "../../lib/agenda";

const HOUR_PX = 64;

function Agenda({ data, cfg, today, day, setDay, view, setView, onOpen, onNew, onAdvance, onBlock }) {
  const appts = data.appts;
  const blocks = data.blocks || [];
  const nBlocks = activeBlocks(blocks, today).length;
  const dated = view === "dia" || view === "semana";
  const active = useMemo(() => appts.filter((a) => !a.cancelled && a.payment_status !== "rechazado"), [appts]);
  const counts = useMemo(() => { const c = {}; for (const a of active) if (a.iso) c[a.iso] = (c[a.iso] || 0) + 1; return c; }, [active]);
  const step = view === "semana" ? 7 : 1;
  const start = view === "semana" ? weekStart(day) : day;

  const title = view === "semana"
    ? `${cap(fmtDate(start))} – ${fmtDate(addDays(start, 6))}`
    : view === "bloqueos" ? "Bloqueos" : view === "lista" ? "Todas las citas" : day === today ? "Hoy" : cap(longDate(day));

  const dayCount = active.filter((a) => a.iso === day).length;

  return (
    <div>
      {/* Barra de la agenda (celular) */}
      <div className="mb-4 lg:hidden">
        <div className="flex min-h-[48px] items-center gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-heading text-[26px] max-[379px]:text-[20px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210]">
              {view === "semana" ? shortWeek(start) : view === "bloqueos" ? "Bloqueos" : view === "lista" ? "Citas" : day === today ? "Hoy" : cap(fmtDate(day))}
            </h1>
            {view === "dia" && <p className="truncate text-[14px] text-[#6b645b]">{day === today ? `${cap(fmtDate(day))} ` : dayLabel(day, today) !== cap(fmtDate(day)) ? `${dayLabel(day, today)} ` : ""}{day === today || dayLabel(day, today) !== cap(fmtDate(day)) ? countLabel(dayCount) : cap(countLabel(dayCount).slice(2))}</p>}
          </div>
          {dated && (
            <div className="flex shrink-0 items-center gap-1.5">
              {(view === "dia" ? day !== today : weekStart(today) !== start) && <Btn v="soft" className="!h-10 !px-3.5" onClick={() => setDay(today)}>Hoy</Btn>}
              <Btn v="white" s="icon" onClick={() => setDay(addDays(day, -7))} aria-label="Semana anterior"><Icon name="left" size={19} /></Btn>
              <Btn v="white" s="icon" onClick={() => setDay(addDays(day, 7))} aria-label="Semana siguiente"><Icon name="right" size={19} /></Btn>
              <DatePopover value={day} onChange={setDay} today={today} cfg={cfg} counts={counts} blocks={blocks} />
            </div>
          )}
        </div>
        <Segmented className="mt-3 flex w-full [&>button]:flex-1" value={view} onChange={setView} options={[["dia", "Día"], ["semana", "Semana"], ["lista", "Lista"], ["bloqueos", "Bloqueos"]]} />
        {view === "dia" && <DayStrip day={day} setDay={setDay} today={today} cfg={cfg} counts={counts} blocks={blocks} />}
        {view === "dia" && (
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-[14px] text-[#5a534b]">{hoursLine(cfg, blocks, day)}</p>
            <Btn v="white" className="!h-10 shrink-0 !px-3.5" onClick={() => onBlock({ date: day >= today ? day : null })}><Icon name="lock" size={16} />Bloquear</Btn>
          </div>
        )}
      </div>

      {/* Barra de la agenda (computador) */}
      <div className="mb-5 hidden flex-wrap items-center gap-3 lg:flex">
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <h1 className="font-heading text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210] sm:text-[34px]">{title}</h1>
          {view === "dia" && <p className="text-[14px] text-[#6b645b]">{day === today ? cap(longDate(day)) : dayLabel(day, today) !== cap(fmtDate(day)) ? dayLabel(day, today) : ""}{" "}{countLabel(active.filter((a) => a.iso === day).length)}</p>}
        </div>
        {dated && (
          <div className="flex items-center gap-1">
            <Btn v="white" s="iconSm" onClick={() => setDay(addDays(day, -step))} aria-label="Anterior"><Icon name="left" size={18} /></Btn>
            <Btn v={day === today ? "dark" : "white"} s="sm" onClick={() => setDay(today)}>Hoy</Btn>
            <Btn v="white" s="iconSm" onClick={() => setDay(addDays(day, step))} aria-label="Siguiente"><Icon name="right" size={18} /></Btn>
            <div className="ml-1"><DatePopover value={day} onChange={setDay} today={today} cfg={cfg} counts={counts} blocks={blocks} /></div>
          </div>
        )}
        {dated && <Btn v="white" s="sm" onClick={() => onBlock({ date: day >= today ? day : null })}><Icon name="lock" size={15} />Bloquear</Btn>}
        <Segmented value={view} onChange={setView} options={[["dia", "Día", "rows"], ["semana", "Semana", "grid"], ["lista", "Lista", "list"], ["bloqueos", nBlocks ? `Bloqueos · ${nBlocks}` : "Bloqueos", "lock"]]} />
      </div>

      {view === "dia" && <DayView appts={active} all={appts} blocks={blocks} cfg={cfg} day={day} today={today} onOpen={onOpen} onNew={onNew} onAdvance={onAdvance} onBlock={onBlock} />}
      {view === "semana" && <WeekView appts={active} blocks={blocks} onBlock={onBlock} cfg={cfg} start={start} today={today} onOpen={onOpen} onPick={(d) => { setDay(d); setView("dia"); }} />}
      {view === "bloqueos" && <BlocksPage blocks={blocks} today={today} onBlock={onBlock} />}
      {view === "lista" && <ListView appts={appts} today={today} onOpen={onOpen} />}
    </div>
  );
}

// Abrir una ficha o un aviso no vuelve a calcular toda la agenda: solo si cambian los datos, el día o la vista
export default React.memo(Agenda, (a, b) => ["data", "cfg", "today", "day", "view"].every((k) => a[k] === b[k]));

const shortWeek = (start) => {
  const [, d1, m1] = fmtDate(start).split(" "), [, d2, m2] = fmtDate(addDays(start, 6)).split(" ");
  return m1 === m2 ? `${d1} al ${d2} ${m2}` : `${d1} ${m1} al ${d2} ${m2}`;
};

// "Atiende de 8 a.m. a 5 p.m."
const hoursLine = (cfg, blocks, day) => {
  if (closedReason(cfg, day)) return "";
  if (blockLevel(cfg, blocks, day) === "full") return "No recibe reservas";
  const [o, c] = cfg.open[weekday(day)];
  return `Atiende de ${hourLabel(o)} a ${hourLabel(c)}`;
};

// Los siete días de la semana, para saltar de uno a otro con el pulgar
function DayStrip({ day, setDay, today, cfg, counts, blocks }) {
  const start = weekStart(day);
  return (
    <div className="mt-3 grid grid-cols-7 gap-1">
      {["L", "M", "M", "J", "V", "S", "D"].map((l, i) => {
        const d = addDays(start, i), on = d === day, closed = closedReason(cfg, d), n = counts[d] || 0, off = blockLevel(cfg, blocks, d) === "full";
        return (
          <button key={d} onClick={() => setDay(d)} aria-pressed={on} aria-label={`${longDate(d)}${n ? `, ${n} ${n === 1 ? "cita" : "citas"}` : ""}${closed ? `, ${closed}` : off ? ", bloqueado" : ""}`}
            className={`flex h-[62px] flex-col items-center justify-center rounded-2xl transition active:scale-[0.96] ${on ? "bg-[#141210] text-white" : off ? `text-[#6b645b] ${HATCH}` : d === today ? "bg-[#D4A017]/15 text-[#141210]" : closed ? "text-[#a39b90]" : "text-[#141210]"}`}>
            <span className={`text-[12px] font-medium ${on ? "text-white/75" : closed ? "" : "text-[#756d63]"}`}>{l}</span>
            <span className="font-heading text-[18px] font-extrabold leading-tight tabular-nums">{Number(d.slice(8))}</span>
            <span className="mt-0.5 flex h-[5px] gap-[3px]">{Array.from({ length: Math.min(3, n) }, (_, k) => <span key={k} className={`h-[5px] w-[5px] rounded-full ${on ? "bg-[#F1CF6A]" : "bg-[#D4A017]"}`} />)}</span>
          </button>
        );
      })}
    </div>
  );
}

const countLabel = (n) => (n ? `· ${n} ${n === 1 ? "cita" : "citas"}` : "· sin citas");

// ─── Día ────────────────────────────────────────────────────────────────────
function DayView({ appts, blocks, cfg, day, today, onOpen, onNew, onAdvance, onBlock }) {
  const spans = daySpans(cfg, appts, day);
  const list = spans.map((s) => ({ ...s.a, _from: s.from, _to: s.to, _carried: s.carried, _continues: s.continues }));
  const inList = new Set(list.map((a) => a.id));
  const stillIn = day === today ? appts.filter((a) => a.iso < today && !inList.has(a.id) && ["recibido", "en_proceso", "listo"].includes(stageOf(a))) : [];
  const closed = closedReason(cfg, day);
  const open = closed ? null : cfg.open[weekday(day)];
  const load = loadByHour(cfg, appts, blocks, day);
  const off = blockLevel(cfg, blocks, day) === "full";

  return (
    <div className="space-y-4 lg:space-y-5">
      <DayBlocks blocks={blocks} day={day} onBlock={onBlock} />
      {stillIn.length > 0 && (
        <section>
          <h2 className="mb-2 text-[13px] font-semibold text-[#6b645b]">Siguen en el taller · {stillIn.length}</h2>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">{stillIn.map((a) => <CitaRow key={a.id} a={a} today={today} onOpen={onOpen} onAdvance={onAdvance} showDay />)}</div>
        </section>
      )}

      {!open && !list.length ? (
        <Empty icon="calendar" title={closed === "Domingo" ? "Domingo: no se trabaja" : closed?.startsWith("Festivo") ? `${closed.replace("Festivo · ", "")}: es festivo` : "El taller está cerrado este día"} text="La página no ofrece citas este día. Puedes agendar a mano solo si es un caso especial." action={<Btn v="dark" onClick={() => onNew({ date: day, hour: 9 })}><Icon name="plus" size={17} />Agendar</Btn>} />
      ) : (
        <>
          {/* Celular: lista por hora */}
          <div className="space-y-2.5 lg:hidden">
            {list.length ? list.map((a) => <CitaRow key={a.id} a={a} today={today} onOpen={onOpen} onAdvance={onAdvance} />)
              : <Empty icon="calendar" title={off ? "Día bloqueado, sin citas" : "Sin citas este día"} text={off ? "La página no ofrece este día. Tú sí puedes agendar a mano." : "Las reservas de la página aparecen aquí solas."} action={<Btn v="dark" onClick={() => onNew({ date: day, hour: open?.[0] ?? 9 })}><Icon name="plus" size={17} />Agendar cita</Btn>} />}
          </div>
          {/* Computador: línea de tiempo por puesto */}
          <div className="hidden lg:block"><Timeline list={list} cfg={cfg} day={day} today={today} open={open} load={load} blocks={blocks} onBlock={onBlock} onOpen={onOpen} onNew={onNew} /></div>
        </>
      )}
    </div>
  );
}

function Timeline({ list, cfg, day, today, open, load, blocks, onBlock, onOpen, onNew }) {
  const from = Math.min(open?.[0] ?? 8, ...list.map((a) => a._from));
  const to = Math.max(open?.[1] ?? 17, ...list.map((a) => a._to));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const bays = Array.from({ length: cfg.bays }, (_, i) => `Puesto ${i + 1}`);
  // Citas sin puesto: se reparten en los puestos libres solo para mostrarlas
  const cols = bays.map(() => []);
  const unassigned = [];
  for (const a of list) {
    const i = bays.indexOf(a.bay);
    if (i >= 0) cols[i].push(a); else unassigned.push(a);
  }
  for (const a of unassigned) {
    const s = a._from, e = a._to;
    const free = cols.findIndex((c) => !c.some((x) => x._from < e && x._to > s));
    if (free >= 0) cols[free].push({ ...a, _auto: true }); else (cols.extra ||= []).push(a);
  }
  const allCols = cols.extra ? [...cols, cols.extra] : cols;
  // Un bloqueo de algunos puestos se dibuja en las últimas columnas
  const isOff = (ci, h) => { const n = open && h >= open[0] && h < open[1] ? blockedBays(blocks, day, h) : 0; return ci < bays.length && ci >= bays.length - n; };
  const blockAt = (h) => blocksOf(blocks, day).find((b) => blockedBays([b], day, h) > 0);
  const now = new Date(Date.now() - 5 * 3600e3);
  const nowH = now.getUTCHours() + now.getUTCMinutes() / 60;

  return (
    <Card className="overflow-hidden">
      <div className="grid border-b border-[#141210]/[0.07] bg-[#fbfaf7]" style={{ gridTemplateColumns: `64px repeat(${allCols.length}, minmax(0,1fr))` }}>
        <div />
        {allCols.map((_, i) => (
          <div key={i} className="border-l border-[#141210]/[0.06] px-3 py-2.5 text-[13px] font-semibold text-[#4a443d]">{i < bays.length ? bays[i] : "Sobrecupo"}</div>
        ))}
      </div>
      <div className="relative grid" style={{ gridTemplateColumns: `64px repeat(${allCols.length}, minmax(0,1fr))` }}>
        <div>
          {hours.map((h) => (
            <div key={h} style={{ height: HOUR_PX }} className="relative pr-2 text-right">
              <span className="relative top-1 text-[12px] font-medium text-[#8a8278]">{hourLabel(h)}</span>
            </div>
          ))}
        </div>
        {allCols.map((col, ci) => (
          <div key={ci} className="relative border-l border-[#141210]/[0.06]">
            {hours.map((h) => isOff(ci, h) ? (
              <button key={h} onClick={() => onBlock({ edit: blockAt(h) })} style={{ height: HOUR_PX }} title={`Bloqueado${blockAt(h).reason ? ` · ${blockAt(h).reason}` : ""}`} aria-label={`Bloqueado a las ${fmtHour(h)}. Cambiar`}
                className={`block w-full bg-[#f1eee8] px-2 pt-1.5 text-left align-top ${HATCH} ${isOff(ci, h - 1) ? "" : "border-t border-[#141210]/[0.05]"}`}>
                {!isOff(ci, h - 1) && <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-[#f1eee8] px-1.5 py-0.5 text-[12px] font-semibold text-[#5a534b]"><Icon name="lock" size={13} />{blockAt(h).reason || "Bloqueado"}</span>}
              </button>
            ) : (
              <button key={h} onClick={() => onNew({ date: day, hour: h, bay: ci < bays.length ? bays[ci] : "" })}
                style={{ height: HOUR_PX }}
                className="group block w-full border-t border-[#141210]/[0.05] text-left transition hover:bg-[#D4A017]/[0.06]" aria-label={`Agendar a las ${fmtHour(h)}`}>
                <span className="ml-2 hidden text-[12px] font-semibold text-[#8a650a] group-hover:inline">+ {hourLabel(h)}</span>
              </button>
            ))}
            {col.map((a) => {
              const st = STAGE[stageOf(a)];
              const top = (a._from - from) * HOUR_PX;
              const h = Math.max(1, a._to - a._from) * HOUR_PX;
              return (
                <button key={a.id} onClick={() => onOpen(a)} style={{ top: top + 2, height: h - 4 }}
                  className={`absolute inset-x-1.5 flex flex-col justify-start overflow-hidden rounded-xl border-l-[4px] px-2.5 py-1.5 text-left shadow-sm ring-1 ring-[#141210]/[0.06] transition hover:shadow-md ${st.block}`}>
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-bold text-[#141210]">{a.client_name || "Cliente"}</span>
                    {a.payment_status === "por_revisar" && <span className="h-2 w-2 shrink-0 rounded-full bg-[#D4A017]" title="Pago por revisar" />}
                  </span>
                  <span className="block truncate text-[12px] text-[#4a443d]">{a.service}</span>
                  {a._carried && <span className="block truncate text-[11px] font-semibold text-[#8a650a]">Viene del {fmtDate(a.iso)}</span>}
                  {a._continues && h > 64 && <span className="block truncate text-[11px] font-semibold text-[#8a650a]">Sigue el próximo día hábil</span>}
                  {h > 90 && <span className="mt-0.5 block truncate text-[11px] text-[#6b645b]">{hourLabel(a.hour ?? 8)} · {st.short}{a.placa ? ` · ${a.placa}` : ""}{a._auto ? " · sin puesto" : ""}</span>}
                </button>
              );
            })}
          </div>
        ))}
        {day === today && nowH >= from && nowH <= to && (
          <div className="pointer-events-none absolute left-[64px] right-0 z-10 flex items-center" style={{ top: (nowH - from) * HOUR_PX }}>
            <span className="-ml-1.5 h-3 w-3 rounded-full bg-red-500" /><span className="h-[2px] flex-1 bg-red-500/70" />
          </div>
        )}
      </div>
      {Object.values(load).some((n) => n > cfg.bays && n !== Infinity) && (
        <p className="flex items-center gap-2 border-t border-[#141210]/[0.07] bg-amber-50 px-4 py-2.5 text-[13px] font-medium text-amber-800"><Icon name="alert" size={16} />Hay horas con más carros que puestos (contando trabajos que vienen de días anteriores).</p>
      )}
    </Card>
  );
}

// ─── Fila de una cita (celular, listas) ─────────────────────────────────────
export function CitaRow({ a, today, onOpen, onAdvance, showDay }) {
  const stage = stageOf(a);
  const st = STAGE[stage];
  const next = NEXT_STAGE[stage];
  const pay = a.channel === "web" ? PAY[a.payment_status] : null;
  const meta = [a.placa, isPickup(a) && "Recogida", a._carried && `Viene del ${fmtDate(a.iso)}`, a._continues && "Sigue el próximo día hábil"].filter(Boolean).join(" · ");
  return (
    <Card className="p-3.5 transition hover:ring-[#141210]/20">
      <button onClick={() => onOpen(a)} className="flex w-full items-start gap-3 text-left">
        <span className="w-[62px] shrink-0 pt-0.5">
          <span className="block whitespace-nowrap font-heading text-[16px] font-extrabold leading-tight tabular-nums text-[#141210]">{hourLabel(a._carried ? a._from : a.hour ?? 8)}</span>
          {showDay && <span className="mt-0.5 block text-[12px] text-[#756d63]">{fmtDate(a.iso).split(" ").slice(1).join(" ")}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold leading-snug text-[#141210]">{a.client_name || "Cliente"}</span>
          <span className="line-clamp-2 text-[14px] leading-snug text-[#6b645b]">{a.service}</span>
          {meta && <span className="mt-0.5 block text-[13px] text-[#756d63]">{meta}</span>}
        </span>
        <Icon name="right" size={18} className="mt-0.5 text-[#b3aca2]" />
      </button>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#141210]/[0.06] pt-3">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Chip className={st.chip}>{st.short}</Chip>
          {pay && <Chip className={pay.chip}>{pay.label}</Chip>}
        </span>
        {next && onAdvance && <Btn v={next === "entregado" ? "gold" : "dark"} className="!h-10 shrink-0" onClick={() => onAdvance(a)}>{NEXT_LABEL[stage]}</Btn>}
      </div>
    </Card>
  );
}

// ─── Semana ─────────────────────────────────────────────────────────────────
function WeekView({ appts, blocks, onBlock, cfg, start, today, onOpen, onPick }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <div className="grid grid-cols-1 gap-2 lg:grid-cols-7">
      {days.map((d) => {
        const list = appts.filter((a) => a.iso === d).sort((a, b) => (a.hour ?? 0) - (b.hour ?? 0));
        const closed = closedReason(cfg, d);
        const off = closed ? [] : blocksOf(blocks, d);
        return (
          <section key={d} className={`rounded-[18px] p-2 ring-1 ${d === today ? "bg-white ring-[#D4A017]/60" : "bg-white/60 ring-[#141210]/[0.07]"}`}>
            <button onClick={() => onPick(d)} className="mb-2 flex w-full items-baseline justify-between rounded-xl px-1.5 py-1 text-left hover:bg-[#141210]/[0.04]">
              <span className="text-[13px] font-semibold text-[#6b645b]">{cap(fmtDate(d).split(" ")[0])}</span>
              <span className={`font-heading text-[20px] font-extrabold ${d === today ? "text-[#8a650a]" : "text-[#141210]"}`}>{Number(d.slice(8))}</span>
            </button>
            <div className="space-y-1.5">
              {off.map((b) => (
                <button key={b.id} onClick={() => onBlock({ edit: b })} className={`block w-full rounded-lg bg-[#ece8e0] p-1 text-left ${HATCH}`}>
                  <span className="flex items-start gap-1.5 rounded-md bg-[#F7F5F0] px-1.5 py-1"><Icon name="lock" size={13} className="mt-[3px] text-[#5a534b]" />
                    <span className="min-w-0"><span className="block text-[13px] font-semibold leading-snug text-[#141210]">{b.reason || "Bloqueado"}</span><span className="block text-[12px] leading-snug text-[#5a534b]">{cap(blockHoursText(b))}{Number(b.bays) > 0 ? `, ${b.bays} ${Number(b.bays) === 1 ? "puesto" : "puestos"}` : ""}</span></span>
                  </span>
                </button>
              ))}
              {list.map((a) => {
                const st = STAGE[stageOf(a)];
                return (
                  <button key={a.id} onClick={() => onOpen(a)} className={`block w-full rounded-lg border-l-[3px] px-2 py-1.5 text-left ${st.block}`}>
                    <span className="block text-[11px] font-semibold text-[#6b645b]">{hourLabel(a.hour ?? 8)}</span>
                    <span className="block truncate text-[13px] font-semibold text-[#141210]">{a.client_name || "Cliente"}</span>
                    <span className="block truncate text-[11px] text-[#6b645b]">{a.service}</span>
                  </button>
                );
              })}
              {!list.length && !off.length && <p className="px-1.5 py-2 text-[12px] text-[#a39b90]">{closed || "Libre"}</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ─── Lista con buscador ─────────────────────────────────────────────────────
function ListView({ appts, today, onOpen }) {
  const [q, setQ] = useState("");
  const [f, setF] = useState("proximas");
  const list = useMemo(() => {
    const n = norm(q.trim());
    return appts
      .filter((a) => f === "canceladas" ? a.cancelled : !a.cancelled && (f === "proximas" ? a.iso >= today : a.iso < today))
      .filter((a) => !n || norm(`${a.client_name} ${a.service} ${a.placa} ${a.confirmation_code}`).includes(n) || (q.replace(/\D/g, "").length >= 3 && last10(a.client_phone).includes(q.replace(/\D/g, ""))))
      .sort((a, b) => f === "proximas" ? `${a.iso}${String(a.hour).padStart(2, "0")}`.localeCompare(`${b.iso}${String(b.hour).padStart(2, "0")}`) : `${b.iso}${String(b.hour).padStart(2, "0")}`.localeCompare(`${a.iso}${String(a.hour).padStart(2, "0")}`));
  }, [appts, q, f, today]);
  const groups = [];
  for (const a of list.slice(0, 200)) {
    const g = groups[groups.length - 1];
    if (g && g.iso === a.iso) g.items.push(a); else groups.push({ iso: a.iso, items: [a] });
  }
  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8a8278]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, placa o celular" aria-label="Buscar por nombre, placa, celular o código"
            className="h-11 w-full rounded-full border border-[#141210]/10 bg-white pl-10 pr-4 text-[16px] outline-none lg:text-[15px] focus:border-[#D4A017] focus:ring-4 focus:ring-[#D4A017]/15" />
        </label>
        <Segmented className="flex [&>button]:flex-1 sm:inline-flex" value={f} onChange={setF} options={[["proximas", "Próximas"], ["pasadas", "Pasadas"], ["canceladas", "Canceladas"]]} />
      </div>
      {groups.length ? (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.iso}>
              <h3 className="mb-2 text-[13px] font-semibold text-[#6b645b]">{dayLabel(g.iso, today)}{g.iso !== today ? "" : ` · ${cap(longDate(g.iso))}`}</h3>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {g.items.map((a) => (
                  <Card key={a.id} className="p-0">
                    <button onClick={() => onOpen(a)} className="flex w-full items-center gap-3 p-3 text-left">
                      <span className="w-[54px] shrink-0 text-center font-heading text-[15px] font-extrabold text-[#141210]">{hourLabel(a.hour ?? 8)}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[15px] font-semibold ${a.cancelled ? "text-[#8a8278] line-through" : "text-[#141210]"}`}>{a.client_name || "Cliente"}</span>
                        <span className="block truncate text-[13px] text-[#6b645b]">{a.service}{a.client_phone ? ` · ${prettyPhone(a.client_phone)}` : ""}</span>
                      </span>
                      {priceOf(a) > 0 && <span className="shrink-0 text-[13px] tabular-nums text-[#6b645b]">{money(priceOf(a))}</span>}
                    </button>
                  </Card>
                ))}
              </div>
            </section>
          ))}
          {list.length > 200 && <p className="text-center text-[13px] text-[#8a8278]">Mostrando 200 de {list.length}. Usa el buscador para encontrar más.</p>}
        </div>
      ) : <Empty icon="search" title="No hay citas" text={q ? "Prueba con otro nombre, placa o celular." : "Aquí aparecen cuando existan."} />}
    </div>
  );
}

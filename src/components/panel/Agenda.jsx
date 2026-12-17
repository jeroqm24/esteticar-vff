import React, { useMemo, useState } from "react";
import { fmtDate, fmtHour, addDays, weekday } from "../../lib/agenda";
import { cap, dayLabel, hourLabel, longDate, weekStart, stageOf, STAGE, NEXT_STAGE, NEXT_LABEL, PAY, isPickup, norm, last10, prettyPhone, money, priceOf, loadByHour, daySpans, closedReason, isBlocked } from "./lib";
import { Btn, Icon, Chip, Card, Segmented, Empty } from "./ui";

const HOUR_PX = 64;

export default function Agenda({ data, cfg, today, day, setDay, view, setView, onOpen, onNew, onAdvance }) {
  const appts = data.appts;
  const active = useMemo(() => appts.filter((a) => !a.cancelled && a.payment_status !== "rechazado"), [appts]);
  const step = view === "semana" ? 7 : 1;
  const start = view === "semana" ? weekStart(day) : day;

  const title = view === "semana"
    ? `${cap(fmtDate(start))} – ${fmtDate(addDays(start, 6))}`
    : view === "lista" ? "Todas las citas" : day === today ? "Hoy" : cap(longDate(day));

  return (
    <div>
      {/* Barra de la agenda */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <h1 className="font-heading text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210] sm:text-[34px]">{title}</h1>
          {view === "dia" && <p className="text-[14px] text-[#6b645b]">{day === today ? cap(longDate(day)) : dayLabel(day, today) !== cap(fmtDate(day)) ? dayLabel(day, today) : ""}{" "}{countLabel(active.filter((a) => a.iso === day).length)}</p>}
        </div>
        {view !== "lista" && (
          <div className="flex items-center gap-1">
            <Btn v="white" s="iconSm" onClick={() => setDay(addDays(day, -step))} aria-label="Anterior"><Icon name="left" size={18} /></Btn>
            <Btn v={day === today ? "dark" : "white"} s="sm" onClick={() => setDay(today)}>Hoy</Btn>
            <Btn v="white" s="iconSm" onClick={() => setDay(addDays(day, step))} aria-label="Siguiente"><Icon name="right" size={18} /></Btn>
            <label className="relative ml-1 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white ring-1 ring-[#141210]/10 hover:ring-[#141210]/25" title="Elegir fecha">
              <Icon name="calendar" size={17} />
              <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Elegir fecha" />
            </label>
          </div>
        )}
        <Segmented value={view} onChange={setView} options={[["dia", "Día", "rows"], ["semana", "Semana", "grid"], ["lista", "Lista", "list"]]} />
      </div>

      {view === "dia" && <DayView appts={active} all={appts} blocks={data.blocks || []} cfg={cfg} day={day} today={today} onOpen={onOpen} onNew={onNew} onAdvance={onAdvance} />}
      {view === "semana" && <WeekView appts={active} cfg={cfg} start={start} today={today} onOpen={onOpen} onPick={(d) => { setDay(d); setView("dia"); }} />}
      {view === "lista" && <ListView appts={appts} today={today} onOpen={onOpen} />}
    </div>
  );
}

const countLabel = (n) => (n ? `· ${n} ${n === 1 ? "cita" : "citas"}` : "· sin citas");

// ─── Día ────────────────────────────────────────────────────────────────────
function DayView({ appts, blocks, cfg, day, today, onOpen, onNew, onAdvance }) {
  const spans = daySpans(cfg, appts, day);
  const list = spans.map((s) => ({ ...s.a, _from: s.from, _to: s.to, _carried: s.carried, _continues: s.continues }));
  const inList = new Set(list.map((a) => a.id));
  const stillIn = day === today ? appts.filter((a) => a.iso < today && !inList.has(a.id) && ["recibido", "en_proceso", "listo"].includes(stageOf(a))) : [];
  const closed = closedReason(cfg, day);
  const open = closed ? null : cfg.open[weekday(day)];
  const load = loadByHour(cfg, appts, blocks, day);
  const blockedHours = open ? Array.from({ length: open[1] - open[0] }, (_, i) => open[0] + i).filter((h) => isBlocked(blocks, day, h)) : [];

  return (
    <div className="space-y-5">
      {stillIn.length > 0 && (
        <section>
          <h2 className="mb-2 text-[13px] font-semibold text-[#6b645b]">Siguen en el taller · {stillIn.length}</h2>
          <div className="grid gap-2 md:grid-cols-2">{stillIn.map((a) => <CitaRow key={a.id} a={a} today={today} onOpen={onOpen} onAdvance={onAdvance} showDay />)}</div>
        </section>
      )}

      {!open && !list.length ? (
        <Empty icon="calendar" title={closed === "Domingo" ? "Domingo: no se trabaja" : closed?.startsWith("Festivo") ? `${closed.replace("Festivo · ", "")}: es festivo` : "El taller está cerrado este día"} text="La página no ofrece citas este día. Puedes agendar a mano solo si es un caso especial." action={<Btn v="dark" onClick={() => onNew({ date: day, hour: 9 })}><Icon name="plus" size={17} />Agendar</Btn>} />
      ) : (
        <>
          {/* Celular: lista por hora */}
          <div className="space-y-2 lg:hidden">
            {list.length ? list.map((a) => <CitaRow key={a.id} a={a} today={today} onOpen={onOpen} onAdvance={onAdvance} />)
              : <Empty icon="calendar" title="Sin citas este día" text="Las reservas de la página aparecen aquí solas." action={<Btn v="dark" onClick={() => onNew({ date: day, hour: open?.[0] ?? 9 })}><Icon name="plus" size={17} />Agendar cita</Btn>} />}
          </div>
          {/* Computador: línea de tiempo por puesto */}
          <div className="hidden lg:block"><Timeline list={list} cfg={cfg} day={day} today={today} open={open} load={load} blockedHours={blockedHours} onOpen={onOpen} onNew={onNew} /></div>
        </>
      )}
    </div>
  );
}

function Timeline({ list, cfg, day, today, open, load, blockedHours = [], onOpen, onNew }) {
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
            {hours.map((h) => blockedHours.includes(h) ? (
              <div key={h} style={{ height: HOUR_PX }} className="border-t border-[#141210]/[0.05] bg-[repeating-linear-gradient(135deg,#141210_0_1px,transparent_1px_9px)] bg-[#f1eee8] opacity-60" title="Bloqueado" />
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
  return (
    <Card className="flex items-center gap-3 p-3 transition hover:ring-[#141210]/20">
      <button onClick={() => onOpen(a)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="w-[54px] shrink-0 text-center">
          <span className="block whitespace-nowrap font-heading text-[15px] font-extrabold leading-none text-[#141210]">{hourLabel(a._carried ? a._from : a.hour ?? 8)}</span>
          {showDay && <span className="mt-1 block text-[11px] text-[#8a8278]">{fmtDate(a.iso).split(" ").slice(1).join(" ")}</span>}
        </span>
        <span className="h-10 w-[3px] shrink-0 rounded-full" style={{ background: st.dot }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-[#141210]">{a.client_name || "Cliente"}</span>
          <span className="block truncate text-[13px] text-[#6b645b]">{a.service}</span>
          <span className="mt-1 flex flex-wrap gap-1">
            <Chip className={st.chip}>{st.short}</Chip>
            {a._carried && <Chip className="bg-[#D4A017]/15 text-[#8a650a]">Viene del {fmtDate(a.iso)}</Chip>}
            {a._continues && <Chip className="bg-[#D4A017]/15 text-[#8a650a]">Sigue mañana</Chip>}
            {a.placa && <Chip className="bg-[#141210]/[0.05] text-[#4a443d]">{a.placa}</Chip>}
            {pay && <Chip className={pay.chip}>{pay.label}</Chip>}
            {isPickup(a) && <Chip className="bg-[#141210]/[0.05] text-[#4a443d]">Recogida</Chip>}
          </span>
        </span>
      </button>
      {next && onAdvance && (
        <Btn v={next === "entregado" ? "gold" : "dark"} s="sm" onClick={() => onAdvance(a)}>{NEXT_LABEL[stage]}</Btn>
      )}
    </Card>
  );
}

// ─── Semana ─────────────────────────────────────────────────────────────────
function WeekView({ appts, cfg, start, today, onOpen, onPick }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <div className="grid gap-2 md:grid-cols-7">
      {days.map((d) => {
        const list = appts.filter((a) => a.iso === d).sort((a, b) => (a.hour ?? 0) - (b.hour ?? 0));
        const closed = closedReason(cfg, d);
        return (
          <section key={d} className={`rounded-[18px] p-2 ring-1 ${d === today ? "bg-white ring-[#D4A017]/60" : "bg-white/60 ring-[#141210]/[0.07]"}`}>
            <button onClick={() => onPick(d)} className="mb-2 flex w-full items-baseline justify-between rounded-xl px-1.5 py-1 text-left hover:bg-[#141210]/[0.04]">
              <span className="text-[13px] font-semibold text-[#6b645b]">{cap(fmtDate(d).split(" ")[0])}</span>
              <span className={`font-heading text-[20px] font-extrabold ${d === today ? "text-[#8a650a]" : "text-[#141210]"}`}>{Number(d.slice(8))}</span>
            </button>
            <div className="space-y-1.5">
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
              {!list.length && <p className="px-1.5 py-2 text-[12px] text-[#a39b90]">{closed || "Libre"}</p>}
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
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, placa, celular o código"
            className="h-11 w-full rounded-full border border-[#141210]/10 bg-white pl-10 pr-4 text-[15px] outline-none focus:border-[#D4A017] focus:ring-4 focus:ring-[#D4A017]/15" />
        </label>
        <Segmented value={f} onChange={setF} options={[["proximas", "Próximas"], ["pasadas", "Pasadas"], ["canceladas", "Canceladas"]]} />
      </div>
      {groups.length ? (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.iso}>
              <h3 className="mb-2 text-[13px] font-semibold text-[#6b645b]">{dayLabel(g.iso, today)}{g.iso !== today ? "" : ` · ${cap(longDate(g.iso))}`}</h3>
              <div className="grid gap-2 md:grid-cols-2">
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

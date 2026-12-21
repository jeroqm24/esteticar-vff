import React, { useState } from "react";
import { fmtDate } from "../../lib/agenda";
import { money, shortMoney, cap } from "./lib";
import { Card, Segmented, Sheet, Empty, Icon } from "./ui";
import { CitaRow } from "./Agenda";

const GOLD = "#D4A017";

export default function Ventas({ data, today, onOpen }) {
  const [range, setRange] = useState("d30");
  const [detail, setDetail] = useState(null); // { title, ids }
  const st = data.stats || {};
  const s = st[range] || {};
  const origen = s.origen || [];
  const maxIng = Math.max(1, ...origen.map((o) => o.ingresos));
  const ids = s.ids || {};
  const periodo = range === "hoy" ? "hoy" : range === "d7" ? "últimos 7 días" : "últimos 30 días";
  const show = (title, key) => setDetail({ title, ids: ids[key] || [] });
  const byId = new Map(data.appts.map((a) => [a.id, a]));
  const detailList = detail ? detail.ids.map((id) => byId.get(id)).filter(Boolean).sort((x, y) => String(y.created_date).localeCompare(String(x.created_date))) : [];

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 lg:mb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210] sm:text-[34px]">Ventas</h1>
          <p className="hidden text-[14px] text-[#6b645b] lg:block">Cuánto entra y de dónde llegan los clientes.</p>
        </div>
        <Segmented className="flex [&>button]:flex-1 lg:inline-flex" value={range} onChange={setRange} options={[["hoy", "Hoy"], ["d7", "7 días"], ["d30", "30 días"]]} />
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        <Kpi label="Ingresos" value={shortMoney(s.ingresos)} sub={`${s.ventas || 0} ventas`} accent onClick={() => show("Ventas", "ventas")} />
        <Kpi label="Citas nuevas" value={s.citas || 0} sub={`${s.reservas || 0} por la página`} onClick={() => show("Citas nuevas", "citas")} />
        <Kpi label="Ticket promedio" value={shortMoney(s.ticket)} sub="por venta" />
        <Kpi label="Conversión" value={`${String(s.conversion ?? 0).replace(".", ",")} %`} sub={`${(s.visits || 0).toLocaleString("es-CO")} visitas`} />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="p-4 lg:p-5">
          <Title hint={range === "hoy" ? "hoy" : range === "d7" ? "7 días" : "30 días"}>Embudo de la página</Title>
          <Funnel onPick={show} steps={[["Visitas", s.visits || 0], ["Reservaron", s.reservas || 0, "reservas"], ["Enviaron comprobante", s.comprobantes || 0, "comprobantes"], ["Pago aprobado", s.aprobadas || 0, "aprobadas"]]} />
        </Card>
        <Card className="p-4 lg:p-5">
          <Title hint="citas · ventas · ingresos">Por origen</Title>
          {!origen.length && <p className="text-[14px] text-[#8a8278]">Aún no hay datos en este periodo.</p>}
          <ul className="space-y-3.5">
            {origen.map((o) => (
              <li key={o.canal}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="font-semibold text-[#141210]">{o.canal}</span>
                  <span className="tabular-nums text-[#6b645b]">{o.citas} · {o.ventas} · <strong className="text-[#141210]">{money(o.ingresos)}</strong></span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#141210]/[0.06]">
                  <div className="h-full rounded-full" style={{ width: `${o.ingresos ? Math.max(2, (o.ingresos / maxIng) * 100) : 0}%`, background: GOLD }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="p-4 lg:p-5"><Title hint="14 días">Ingresos por día</Title><Bars series={st.series || []} k="ingresos" fmt={money} /></Card>
        <Card className="p-4 lg:p-5"><Title hint="14 días">Visitas a la página</Title><Bars series={st.series || []} k="visitas" fmt={(v) => `${v} visitas`} /></Card>
      </div>
      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.title || ""} subtitle={detail ? `${detailList.length} ${detailList.length === 1 ? "cita" : "citas"} · ${periodo}. Toca una para verla, editarla o eliminarla.` : ""}>
        {detailList.length ? (
          <div className="space-y-2">{detailList.map((a) => <CitaRow key={a.id} a={a} today={today} showDay onOpen={(x) => { setDetail(null); onOpen?.(x); }} />)}</div>
        ) : <Empty icon="list" title="No hay citas aquí" text="Este número está en cero para el periodo elegido." />}
      </Sheet>
      <p className="mt-4 text-[12px] leading-relaxed text-[#8a8278]">Cada número se calcula con las citas guardadas: si eliminas o cancelas una, deja de contar. Cada pago aprobado y cada venta entregada se envían a Meta con su valor, para que los anuncios aprendan qué tipo de cliente compra.</p>
    </div>
  );
}

const Title = ({ children, hint }) => (
  <div className="mb-4 flex items-baseline justify-between gap-3"><h2 className="text-[15px] font-semibold text-[#141210]">{children}</h2>{hint && <span className="text-[12px] text-[#8a8278]">{hint}</span>}</div>
);
const Kpi = ({ label, value, sub, accent, onClick }) => {
  const body = (
    <>
      <p className={`flex items-center justify-between text-[13px] font-medium ${accent ? "font-semibold text-white" : "text-[#6b645b]"}`}>{label}{onClick && <Icon name="right" size={15} className="opacity-60" />}</p>
      <p className={`mt-2 font-heading text-[24px] font-extrabold leading-none tabular-nums sm:text-[30px] ${accent ? "text-[#D4A017]" : "text-[#141210]"}`}>{value}</p>
      <p className={`mt-2 text-[12px] ${accent ? "text-white/75" : "text-[#8a8278]"}`}>{sub}</p>
    </>
  );
  return (
    <Card className={`p-0 ${accent ? "!bg-[#141210] !ring-0" : ""}`}>
      {onClick ? <button type="button" onClick={onClick} className="block w-full rounded-[inherit] p-4 text-left transition hover:bg-[#141210]/[0.03] active:scale-[.99] sm:p-5">{body}</button> : <div className="p-4 sm:p-5">{body}</div>}
    </Card>
  );
};

function Funnel({ steps, onPick }) {
  const max = Math.max(1, ...steps.map(([, v]) => v));
  return (
    <ol className="space-y-3">
      {steps.map(([label, v, key], i) => {
        const prev = i ? steps[i - 1][1] : null;
        return (
          <li key={label}>
            <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
              {key && onPick ? <button type="button" onClick={() => onPick(label, key)} className="text-left font-medium text-[#4a443d] underline decoration-[#141210]/20 underline-offset-4 hover:text-[#141210] hover:decoration-[#D4A017]">{label}</button> : <span className="text-[#4a443d]">{label}</span>}
              <span className="tabular-nums"><strong className="text-[15px] font-semibold text-[#141210]">{v.toLocaleString("es-CO")}</strong>{prev !== null && <span className="ml-2 text-[#8a8278]">{prev ? Math.round((v / prev) * 100) : 0} %</span>}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[#141210]/[0.06]"><div className="h-full rounded-full" style={{ width: `${v ? Math.max(2, (v / max) * 100) : 0}%`, background: GOLD }} /></div>
          </li>
        );
      })}
    </ol>
  );
}

// Barras de un solo color; tocar o pasar el mouse muestra el valor del día
function Bars({ series, k, fmt }) {
  const [hover, setHover] = useState(null);
  if (!series.length) return <p className="text-[14px] text-[#8a8278]">Sin datos.</p>;
  const max = Math.max(1, ...series.map((d) => d[k]));
  const total = series.reduce((n, d) => n + d[k], 0);
  const W = 560, H = 140, bw = W / series.length;
  const cur = hover !== null ? series[hover] : null;
  return (
    <div>
      <p className="mb-3 text-[13px] text-[#6b645b]">{cur ? <><strong className="text-[15px] text-[#141210]">{fmt(cur[k])}</strong> · {cap(fmtDate(cur.date))}</> : <>Total <strong className="text-[15px] text-[#141210]">{fmt(total)}</strong></>}</p>
      <svg viewBox={`0 0 ${W} ${H + 20}`} className="w-full" role="img" aria-label={`${k} por día`} onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="rgba(20,18,16,0.1)" />
        {series.map((d, i) => {
          const h = d[k] ? Math.max(3, (d[k] / max) * (H - 10)) : 0;
          const x = i * bw + 3, w = bw - 6;
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} style={{ cursor: "pointer" }}>
              <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" />
              {h > 0 && <path d={`M${x},${H} V${H - h + 4} q0,-4 4,-4 h${w - 8} q4,0 4,4 V${H} Z`} fill={GOLD} opacity={hover === null || hover === i ? 1 : 0.35} />}
              {(i === 0 || i === series.length - 1 || i % 7 === 0) && <text x={i * bw + bw / 2} y={H + 15} textAnchor="middle" fill="#8a8278" fontSize="11">{fmtDate(d.date).split(" ").slice(1).join(" ")}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

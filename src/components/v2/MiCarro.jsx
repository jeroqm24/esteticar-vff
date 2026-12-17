import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { fmtDate, fmtHour, hourOf, nowBogota } from "../../lib/agenda";

// "Ver mi carro": el cliente abre su enlace privado y ve en qué va su vehículo,
// a qué hora se lo entregan y, mientras se trabaja, las cámaras del taller en vivo.

const WA = (text) => `https://wa.me/573156071041?text=${encodeURIComponent(text)}`;
const STEPS = [
  ["agendado", "Agendado", "Tenemos tu cita."],
  ["recibido", "Recibido", "Tu vehículo ya está en el taller, en manos de nuestro equipo."],
  ["en_proceso", "En proceso", "Lo estamos trabajando."],
  ["listo", "Listo", "Terminamos. Ya puedes pasar por él o te lo llevamos."],
  ["entregado", "Entregado", "Gracias por confiar en Esteticar."],
];

const TITLES = {
  agendado: "tu cita está lista.",
  recibido: "ya recibimos tu vehículo.",
  en_proceso: "estamos trabajando tu vehículo.",
  listo: "tu vehículo está listo.",
  entregado: "gracias por venir.",
};

export default function MiCarro() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/appointments?action=track&token=${encodeURIComponent(token)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j) => alive && (setData(j), setError(false)))
        .catch(() => alive && !data && setError(true));
    load();
    const t = setInterval(load, 30000); // se actualiza solo
    return () => { alive = false; clearInterval(t); };
  }, [token]); // eslint-disable-line

  useEffect(() => { document.title = "Mi carro · Esteticar"; }, []);

  if (error) {
    return (
      <Shell>
        <h1 className="font-heading text-[30px] font-extrabold tracking-[-0.02em] text-[#141210]">Este enlace no está activo</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-[#5a534b]">Puede que la cita se haya cancelado o que el enlace esté incompleto. Escríbenos y te ayudamos.</p>
        <a href={WA("Hola Esteticar, mi enlace de seguimiento no abre.")} className="mt-8 inline-flex h-14 items-center justify-center rounded-full bg-[#1FAF55] px-7 text-[16px] font-semibold text-white">Escribir por WhatsApp</a>
      </Shell>
    );
  }
  if (!data) return <Shell><p className="text-[16px] text-[#6b635a]">Cargando…</p></Shell>;

  const idx = Math.max(0, STEPS.findIndex(([k]) => k === data.stage));
  const done = data.stage === "entregado";
  const today = nowBogota().date;
  const when = (d) => (d.date === today ? "Hoy" : fmtDate(d.date));

  return (
    <Shell>
      <p className="text-[15px] font-semibold text-[#8a650a]">{data.vehicle || "Tu vehículo"}{data.plate ? ` · ${data.plate}` : ""}</p>
      <h1 className="mt-2 font-heading text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#141210] [text-wrap:balance] sm:text-[42px]">
        {data.name ? `${data.name}, ` : ""}{TITLES[data.stage] || TITLES.agendado}
      </h1>
      <p className="mt-3 text-[16px] text-[#5a534b]">{data.service}</p>

      {data.delivery && !done && (
        <div className="mt-8 rounded-[20px] bg-[#141210] p-6 text-white">
          <p className="text-[14px] text-white/60">Entrega estimada</p>
          <p className="mt-1 font-heading text-[34px] font-extrabold leading-tight tracking-[-0.02em]">
            <span className="capitalize">{when(data.delivery)}</span>, {fmtHour(hourOf(data.delivery.time) ?? 17)}
          </p>
          <p className="mt-2 text-[14px] text-white/60">Te escribimos por WhatsApp apenas esté listo.</p>
        </div>
      )}

      {data.cameras?.length > 0 && <Camaras cams={data.cameras} />}

      <ol className="mt-10">
        {STEPS.map(([k, label, desc], i) => {
          const state = i < idx ? "done" : i === idx ? "now" : "next";
          return (
            <li key={k} className="relative grid grid-cols-[28px_1fr] gap-4 pb-7 last:pb-0">
              {i < STEPS.length - 1 && <span className={`absolute left-[13px] top-7 h-[calc(100%-20px)] w-0.5 ${i < idx ? "bg-[#D4A017]" : "bg-[#141210]/10"}`} />}
              <span className={`relative z-[1] mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold ${state === "now" ? "bg-[#D4A017] text-[#141210] ring-4 ring-[#D4A017]/25" : state === "done" ? "bg-[#141210] text-[#D4A017]" : "bg-[#EFEBE3] text-[#857d73]"}`}>
                {state === "done" ? "✓" : i + 1}
              </span>
              <div>
                <p className={`text-[17px] font-semibold ${state === "next" ? "text-[#857d73]" : "text-[#141210]"}`}>{label}</p>
                {state !== "next" && <p className="mt-0.5 text-[15px] leading-relaxed text-[#5a534b]">{desc}</p>}
              </div>
            </li>
          );
        })}
      </ol>

      {data.stage === "listo" && (
        <p className="mt-8 rounded-2xl bg-white p-5 text-[15px] leading-relaxed text-[#4a443d] ring-1 ring-[#141210]/[0.08]">
          Puedes pagar con Nequi, Daviplata, Bre-B, tarjeta o efectivo.
        </p>
      )}

      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        <a href={WA(`Hola Esteticar, te escribo por mi ${data.vehicle ? data.vehicle.toLowerCase() : "vehículo"} (${data.service}).`)}
          className="inline-flex h-14 items-center justify-center rounded-full bg-[#1FAF55] px-6 text-[16px] font-semibold text-white">
          Hablar con el taller
        </a>
        <a href="https://www.google.com/maps/search/?api=1&query=Carrera+27+%2348-26+Manizales"
          className="inline-flex h-14 items-center justify-center rounded-full px-6 text-[16px] font-semibold text-[#141210] ring-1 ring-[#141210]/20">
          Cómo llegar
        </a>
      </div>
      <p className="mt-8 text-[13px] leading-relaxed text-[#857d73]">Tu vehículo tiene garantía escrita de hasta $5.000.000 mientras está con nosotros. Esta página se actualiza sola.</p>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="min-h-[100dvh] bg-[#F7F5F0] font-body text-[#2b2723] antialiased">
      <header className="border-b border-[#141210]/[0.07]">
        <div className="mx-auto flex h-16 max-w-xl items-center px-5">
          <a href="/" aria-label="Esteticar, inicio"><img src="/logo-hero.webp" alt="Esteticar" className="h-10 w-auto" /></a>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 pb-16 pt-10">{children}</main>
    </div>
  );
}

function Camaras({ cams }) {
  const [i, setI] = useState(0);
  const cam = cams[Math.min(i, cams.length - 1)];
  return (
    <section className="mt-6 overflow-hidden rounded-[20px] bg-[#141210]">
      <div className="flex items-center gap-2 px-4 pt-3.5 text-white">
        <i className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
        <span className="text-[14px] font-semibold">En vivo desde el taller</span>
      </div>
      {cams.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 pt-3" role="tablist">
          {cams.map((c, k) => (
            <button key={c.name} role="tab" aria-selected={k === i} onClick={() => setI(k)}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${k === i ? "bg-[#D4A017] text-[#141210]" : "bg-white/10 text-white/80 hover:bg-white/15"}`}>
              Cámara {k + 1}
            </button>
          ))}
        </div>
      )}
      <iframe key={cam.url} title={`Cámara en vivo ${i + 1}`} src={cam.url} allow="autoplay; fullscreen" allowFullScreen className="mt-3 aspect-video w-full border-0" />
    </section>
  );
}

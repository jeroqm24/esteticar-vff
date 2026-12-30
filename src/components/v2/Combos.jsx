import React from "react";
import { Link } from "react-router-dom";
import { COMBOS, regularOn } from "../../lib/constants";
import { I, fmt, press, btnGold, ServiceThumb, shortOf } from "./shared";

// Combos estilo cine: tres niveles, el del medio resaltado. Oferta solo en la página web.
// En celular van en filas compactas (como en las apps de domicilios), los tres a la vista.

const Check = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>
);

function ComboCard({ c, price, regular, added, onWant, onDetails }) {
  const hot = c.recommended;
  const save = regular - price;
  const pct = Math.round((save / regular) * 100);
  return (
    <li className={`relative flex flex-col rounded-[26px] p-2.5 ${hot
      ? "bg-[#FDFBF6] text-[#141210] shadow-[0_40px_80px_-30px_rgba(212,160,23,0.55)] ring-2 ring-[#D4A017] lg:-my-4 lg:py-3.5"
      : "bg-white/[0.06] text-white ring-1 ring-white/[0.12]"}`}>
      {hot && (
        <span className="absolute -top-[17px] left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-[linear-gradient(180deg,#FBE08A_0%,#E5B323_55%,#C8940E_100%)] py-1.5 px-4 font-heading text-[12.5px] font-extrabold uppercase tracking-[0.16em] text-[#141210] shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_12px_26px_-10px_rgba(212,160,23,0.9)] ring-[3px] ring-[#141210]">
          Recomendado
        </span>
      )}
      <div className="relative">
        <ServiceThumb s={c} w={600} labels className="aspect-[16/10] w-full overflow-hidden rounded-[18px]" />
        {save > 0 && <span className="absolute left-2.5 top-2.5 rounded-[8px] bg-[#D4A017] px-2 py-1 font-heading text-[14px] font-extrabold leading-none tabular-nums text-[#141210] shadow-[0_8px_18px_-8px_rgba(0,0,0,0.6)]">−{pct} %</span>}
      </div>

      <div className="flex flex-1 flex-col px-2.5 pb-2 pt-4 sm:px-3">
        <h3 className="font-heading text-[24px] font-extrabold leading-none tracking-[-0.03em]">{c.name.replace(/ Moto$/, "")}</h3>
        <p className={`mt-2 text-[14px] leading-snug ${hot ? "text-[#5a534b]" : "text-white/65"}`}>{c.tagline}</p>

        <ul className="mt-4 space-y-2">
          {c.items.map((id) => (
            <li key={id} className="flex items-center gap-2.5 text-[14.5px] font-medium leading-tight">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${hot ? "bg-[#D4A017]/15 text-[#8a650a]" : "bg-white/10 text-[#E9C766]"}`}><Check /></span>
              {FULL[id] || shortOf(id)}
            </li>
          ))}
        </ul>

        <div className="mt-auto pt-5">
          {save > 0 && <p className={`text-[13px] ${hot ? "text-[#857d73]" : "text-white/50"}`}>
            Por separado <span className="tabular-nums line-through decoration-[#D4A017] decoration-2">{fmt(regular)}</span>
          </p>}
          <div className="mt-1 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
            <p className="font-heading text-[38px] font-extrabold leading-none tracking-[-0.035em] tabular-nums">{fmt(price)}</p>
            {save > 0 && <p className={`pb-1 text-[14px] font-bold tabular-nums ${hot ? "text-[#8a650a]" : "text-[#E9C766]"}`}>Ahorras {fmt(save)}</p>}
          </div>
          {hot && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#141210] px-3 py-1 text-[12.5px] font-bold text-[#F1CF6A]">El combo con el que más ahorras</p>}
          <button type="button" onClick={onWant}
            className={`mt-4 h-[52px] w-full text-[16px] ${hot ? btnGold : `inline-flex items-center justify-center gap-2 rounded-full font-semibold ${added ? "bg-white/20 text-white" : "bg-white text-[#141210] hover:bg-[#F7F5F0]"} ${press}`}`}>
            {added ? <><I.check /> Agregado</> : <>Lo quiero <I.arrow /></>}
          </button>
          <Link to={`/servicios/${c.id}`} onClick={onDetails}
            className={`mt-1 flex h-11 items-center justify-center gap-1 text-[14px] font-semibold ${hot ? "text-[#8a650a] hover:text-[#141210]" : "text-white/70 hover:text-white"}`}>
            Ver qué incluye <I.chevron width="14" height="14" />
          </Link>
        </div>
      </div>
    </li>
  );
}

// Celular: fila compacta (texto a la izquierda, foto y botón a la derecha) para ver los tres combos de una vez
function ComboRow({ c, price, regular, added, onWant, onDetails }) {
  const hot = c.recommended;
  const save = regular - price;
  return (
    <li className={`relative flex items-center gap-3 rounded-[20px] p-3 ${hot ? "bg-[#FDFBF6] pt-5 text-[#141210] ring-2 ring-[#D4A017]" : "bg-white/[0.07] text-white ring-1 ring-white/[0.12]"}`}>
      {hot && (
        <span className="absolute -top-3 left-3 whitespace-nowrap rounded-full bg-[linear-gradient(180deg,#FBE08A_0%,#E5B323_55%,#C8940E_100%)] px-3 py-1 font-heading text-[12px] font-extrabold uppercase leading-none tracking-[0.1em] text-[#141210] ring-[3px] ring-[#141210]">
          Recomendado
        </span>
      )}
      <Link to={`/servicios/${c.id}`} onClick={onDetails} className="min-w-0 flex-1" aria-label={`${c.name}: ver qué incluye`}>
        <h3 className="font-heading text-[18px] font-extrabold leading-tight tracking-[-0.02em]">{c.name.replace(/ Moto$/, "")}</h3>
        <p className={`mt-1 text-[14px] leading-snug ${hot ? "text-[#5a534b]" : "text-white/75"}`}>{c.items.map((id) => (id.includes("3en1-manual") ? "3 en 1 manual" : id.includes("3en1-maquina") ? "3 en 1 a máquina" : id === "descontaminacion-vidrios" ? "Todos los vidrios" : shortOf(id))).join(" + ")}</p>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
          <span className="font-heading text-[21px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{fmt(price)}</span>
          {save > 0 && <span className={`text-[13px] tabular-nums line-through ${hot ? "text-[#756d63]" : "text-white/60"}`}>{fmt(regular)}</span>}
        </p>
        {save > 0 && <p className={`mt-1 text-[14px] font-bold tabular-nums ${hot ? "text-[#8a650a]" : "text-[#E9C766]"}`}>Ahorras {fmt(save)}</p>}
      </Link>
      <div className="w-[112px] shrink-0">
        <div className="relative">
          <ServiceThumb s={c} w={300} className="h-[84px] w-full overflow-hidden rounded-[14px]" />
          {save > 0 && <span className="absolute left-1.5 top-1.5 rounded-[7px] bg-[#D4A017] px-1.5 py-1 font-heading text-[12px] font-extrabold leading-none tabular-nums text-[#141210]">−{Math.round((save / regular) * 100)} %</span>}
        </div>
        <button type="button" onClick={onWant} aria-label={`${added ? "Agregado" : "Lo quiero"}: ${c.name}`}
          className={`mt-2 h-11 w-full text-[14px] ${hot ? btnGold : `inline-flex items-center justify-center gap-1.5 rounded-full font-semibold ${added ? "bg-white/20 text-white" : "bg-white text-[#141210]"} ${press}`}`}>
          {added ? <><I.check /> Agregado</> : "Lo quiero"}
        </button>
      </div>
    </li>
  );
}

// Nombre completo y corto para la lista de cada combo
const FULL = {
  "lavada-esencial-carro": "Lavada Esencial", "brillado-maquina": "Brillado a máquina", "descontaminacion-vidrios": "Descontaminación de todos los vidrios", "descontaminacion-panoramico": "Descontaminación del panorámico",
  "lavado-cojineria": "Lavado de cojinería", "mantenimiento-interior-alfombrado": "Interior con levantamiento del alfombrado",
  "restauracion-farolas": "Restauración de farolas", "limpieza-motor": "Limpieza técnica de motor", "lavado-chasis": "Lavado de chasis",
  "lavada-esencial-moto": "Lavada Esencial", "brillado-tanque-moto": "Brillado de tanque", "brillado-farolas-moto": "Brillado de farolas",
  "descontaminacion-tuberia": "Descontaminación de tubería", "restauracion-farola-moto": "Restauración de farola",
  "tratamiento-3en1-maquina": "Tratamiento 3 en 1 a máquina", "tratamiento-3en1-manual-moto": "Tratamiento 3 en 1 manual",
  "tratamiento-3en1-maquina-moto": "Tratamiento 3 en 1 a máquina",
};

export default function Combos({ vehicle, onVehicle, priceFor, inCart, onWant, onDetails }) {
  const moto = vehicle === "moto";
  const all = COMBOS.filter((c) => c.category === (moto ? "moto" : "car"));
  // El recomendado (el que más ahorra) siempre en la mitad
  const rest = all.filter((c) => !c.recommended);
  const list = [rest[0], ...all.filter((c) => c.recommended), ...rest.slice(1)].filter(Boolean);
  const maxSave = Math.max(...list.map((c) => regularOn(c, vehicle) - priceFor(c)));

  return (
    <section id="combos" aria-labelledby="combos-t" className="relative scroll-mt-20 overflow-hidden bg-[#141210] py-9 text-white lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(212,160,23,0.22)_0%,transparent_70%),radial-gradient(40%_40%_at_90%_100%,rgba(212,160,23,0.10)_0%,transparent_70%)]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:gap-5 lg:items-end lg:justify-between">
          <div className="max-w-2xl lg:max-w-none">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[#D4A017] px-3 py-1.5 text-[13px] font-bold text-[#141210]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9a2 2 0 0 0 2-2V5h14v2a2 2 0 0 0 0 4v2a2 2 0 0 0 0 4v2H5v-2a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4Z" /></svg>
              Oferta solo en la página web
            </p>
            <h2 id="combos-t" className="mt-3 font-heading text-[27px] font-extrabold leading-[1.06] lg:mt-4 lg:leading-[1.02] tracking-[-0.035em] [text-wrap:balance] sm:text-[52px]">
              Combos Esteticar.<span className="block text-[#E9C766] lg:whitespace-nowrap">Más servicio, menos precio.</span>
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-white/75 lg:mt-3 lg:text-[17px]">Varios servicios en una sola visita. Ahorra hasta <strong className="font-bold tabular-nums text-white">{fmt(maxSave)}</strong>.</p>
          </div>
          <div role="tablist" aria-label="Tipo de vehículo" className="flex rounded-full bg-white/[0.08] max-sm:[&>button]:flex-1 sm:inline-flex sm:self-start p-1 ring-1 ring-white/10 lg:self-auto">
            {[["car", "Carro"], ["truck", "Camioneta"], ["seven", "7 puestos"], ["moto", "Moto"]].map(([id, label]) => (
              <button key={id} role="tab" aria-selected={vehicle === id} onClick={() => onVehicle(id)}
                className={`h-10 whitespace-nowrap rounded-full px-2 text-[14px] sm:px-4 font-semibold transition-colors ${vehicle === id ? "bg-white text-[#141210]" : "text-white/70 hover:text-white"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <ul className="mt-5 grid grid-cols-1 gap-3 lg:hidden">
          {list.map((c) => (
            <ComboRow key={c.id} c={c} price={priceFor(c)} regular={regularOn(c, vehicle)} added={inCart(c.id)}
              onWant={() => onWant(c)} onDetails={onDetails} />
          ))}
        </ul>

        <ul className={`mt-9 hidden items-stretch gap-5 py-6 lg:grid ${list.length > 1 ? "grid-cols-3" : "mx-auto max-w-md grid-cols-1"}`}>
          {list.map((c) => (
            <ComboCard key={c.id} c={c} price={priceFor(c)} regular={regularOn(c, vehicle)} added={inCart(c.id)}
              onWant={() => onWant(c)} onDetails={onDetails} />
          ))}
        </ul>

        <p className="mt-4 text-center text-[13px] text-white/65 lg:mt-12">
          Oferta solo reservando en esta página web. Separas con el 10 % y la recogida es gratis.
        </p>
      </div>
    </section>
  );
}

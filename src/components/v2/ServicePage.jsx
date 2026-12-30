import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { SERVICES, priceOn, regularOn } from "../../lib/constants";
import { track } from "../../lib/track";
import BookingPanel from "./LazyBooking";
import PaymentLogos from "./PaymentLogos";
import { I, btnDark, btnGold, press, H2, fmt, CERAMIC_PROMO, WebPerks, ServiceThumb, processOf, useNextSlot, LiveDot, DirectionsButton } from "./shared";
import { EXPLAIN } from "./explain";
import { IconDefs, AppIcon, card, SectionTag } from "./appkit";
import { Delivery } from "./HowTo";

// Página de aterrizaje por servicio, para anuncios de Meta (una por servicio).
// Lo que hacen las páginas de anuncios que más convierten:
//  · El mismo mensaje del anuncio arriba (servicio + promesa + precio).
//  · Un objetivo claro: reservar. Sin menú; solo el logo y "otros servicios" al final para explorar.
//  · Prueba real (antes/después del taller), garantía y cupo real disponible.
//  · Botón fijo abajo en el celular y reserva en el mismo lugar, con el servicio ya elegido.
//  · Medición completa: ViewContent → AddToCart → InitiateCheckout → Schedule → Purchase,
//    siempre con el id del servicio (content_ids) y deduplicada navegador + servidor.

// Titulares con promesa concreta (el anuncio debe decir lo mismo). Lo demás sale del catálogo.
const COPY = {
  "recubrimiento-ceramico": { h1: "Recubrimiento cerámico a mitad de precio", promise: "Hasta 5 años de protección contra sol, lluvia ácida, químicos y micro-rayones, con brillo de concesionario.", photo: "ceramic",
    bullets: ["Protección hasta por 5 años", "Brillo profundo y efecto hidrofóbico: el agua y el polvo resbalan", "Más resistencia contra químicos, rayos UV y micro-rayones", "Precio fijo: carro $1.400.000 y camioneta $1.650.000, sin sorpresas"] },
  "recubrimiento-ceramico-moto": { h1: "Recubrimiento cerámico para tu moto", promise: "Protección de alta gama contra UV, químicos y micro-rayones hasta por 5 años.", photo: "moto" },
  "tratamiento-3en1-maquina": { h1: "Quita los micro-rayones y recupera el brillo en un día", promise: "Descontaminamos, corregimos con pulidora orbital y sellamos la pintura. Listo el mismo día.", photo: "paint",
    bullets: ["Descontaminación con arcilla", "Corrección con pulidora orbital de doble acción", "Quita swirls y micro-rayones", "Sellado protector final"] },
  "tratamiento-3en1-manual": { h1: "Tu pintura descontaminada, corregida y sellada en una sesión", promise: "Triple intervención para devolverle el brillo a tu carro el mismo día.", photo: "paint",
    bullets: ["Descontaminación de la pintura", "Corrección de brillo manual", "Sellado protector", "Listo el mismo día"] },
  "brillado-maquina": { h1: "Brillo tipo espejo en 2 a 3 horas", promise: "Pulido profesional con máquina para que tu carro refleje como nuevo.", photo: "paint" },
  "lavada-esencial-carro": { h1: "Tu carro limpio sin moverte de la casa", promise: "Lavada Esencial con protocolo de dos baldes. Pasamos por él y te lo devolvemos gratis.", photo: "car",
    bullets: ["Lavado exterior con protocolo de dos baldes", "Secado con microfibra premium", "Limpieza de rines", "Recogida y entrega gratis en Manizales reservando aquí"] },
  "mantenimiento-interior-cojineria": { h1: "Sillas y techo como nuevos", promise: "Lavado profundo de la cojinería y el techo, con limpieza y aspirada de carteras.", photo: "car" },
  "mantenimiento-interior-alfombrado": { h1: "El interior de tu carro, limpio hasta debajo del alfombrado", promise: "Desmontamos el alfombrado, lavamos sillas y techo y dejamos todo como nuevo.", photo: "car" },
  "porcelanizado": { h1: "Brillo que repele el polvo y el agua por meses", promise: "Porcelanizado con protección de 6 meses a 1 año que resalta el color original.", photo: "paint" },
  "porcelanizado-moto": { h1: "Tu moto brillante y protegida por meses", promise: "Porcelanizado que repele el polvo y el agua, con protección de 6 meses a 1 año.", photo: "moto" },
};

const bulletsFrom = (desc) =>
  String(desc || "").split(/(?:\. |\+|, y | y |, )/).map((x) => x.trim().replace(/\.$/, "")).filter((x) => x.length > 3)
    .map((x) => x[0].toUpperCase() + x.slice(1)).slice(0, 4);

// Preguntas que frenan la compra, primero las propias de cada servicio. Solo datos que ya publicamos.
const FAQS = (s) => {
  const vehicle = s.category === "moto" ? "tu moto" : "tu carro";
  const long = (s.durationHours || 0) >= 8;
  const own = [];
  if (s.combo && s.regular > s.price) own.push(["¿Por qué el combo sale más barato?", "Porque hacemos todo en una sola visita. Es una oferta solo para quienes reservan en esta página web: por WhatsApp o en el taller no aplica."]);
  if (s.id.startsWith("recubrimiento-ceramico")) own.push(["¿Cuánto dura la protección?", "Hasta 5 años, según el uso y el cuidado que le des. Te explicamos cómo lavarlo para que dure al máximo."]);
  if (s.id.startsWith("porcelanizado")) own.push(["¿Cuánto dura el porcelanizado?", "Entre 6 y 12 meses según el uso y el cuidado. Recomendamos renovarlo cada año."]);
  if (s.cotizacion) own.push(["¿Por qué no tiene precio fijo?", `El valor depende del tipo, el tamaño y el estado de ${vehicle}. Te lo confirmamos al revisarlo, antes de empezar, y solo sigues si estás de acuerdo.`]);
  if (s.truckSurcharge || s.sevenSurcharge) {
    const more = [s.truckSurcharge && `${fmt(s.truckSurcharge)} más en camioneta`, s.sevenSurcharge && `${fmt(s.sevenSurcharge)} más en una de 7 puestos`].filter(Boolean).join(" y ");
    own.push([s.truckSurcharge ? "¿Cuesta más en camioneta?" : "¿Cuesta más en una de 7 puestos?", `Sí: ${more}. Lo eliges arriba, junto al precio, y ves el total antes de reservar.`]);
  }
  own.push(["¿Cuánto se demora?", `${s.time.replace("-", " a ")}.${long ? " Por eso conviene dejarlo: lo recogemos y te lo llevamos gratis." : ""} Antes de reservar ves la hora de entrega, y después lo sigues desde el celular.`]);
  return [
    ...own,
    ["¿Cómo separo mi cupo?", "Eliges día y hora y transfieres solo el 10 % por Nequi o Bre-B. Subes la foto del comprobante y te confirmamos. El resto lo pagas al recibir tu vehículo con Nequi, Daviplata, Bre-B o tarjeta."],
    ["¿Recogen el vehículo?", "Sí. Reservando por esta página, la recogida y la entrega dentro de Manizales son gratis. Si prefieres, lo traes a Carrera 27 #48-26."],
    ["¿Y si algo le pasa mientras está con ustedes?", "Tienes garantía escrita: respondemos hasta por $5.000.000 durante todo el tiempo que tu vehículo esté con nosotros."],
    ["¿Qué es la tarjeta de fidelidad?", "Arranca con el primer sello de regalo y cada servicio que reservas por esta página suma otro. Con 10 sellos, tu siguiente Lavada Esencial es gratis."],
  ];
};

// Se monta de nuevo por cada servicio: precio, cupo y medición arrancan limpios.
export default function ServicePage() {
  const { id } = useParams();
  return <ServiceView key={id} id={id} />;
}

function ServiceView({ id }) {
  const service = SERVICES.find((s) => s.id === id && (s.category === "car" || s.category === "moto"));
  const isMoto = service?.category === "moto";
  const ceramic = !!service?.webPrice; // solo el cerámico de carro tiene la promo web −50 %
  const combo = !!service?.combo; // combos: oferta solo en la web, con el precio por separado tachado
  const comboParts = combo ? service.items.map((x) => SERVICES.find((s) => s.id === x)).filter(Boolean) : [];
  const [size, setSize] = useState("car"); // car | truck | seven
  const [open, setOpen] = useState(false);
  const seen = useRef(null);
  const navigate = useNavigate();
  // Volver: a la página anterior si vino de la web; si entró directo (anuncio), a la lista de servicios
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/#precios"));

  // Abre arriba al instante, como una página nueva (sin deslizar)
  useLayoutEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, []);

  const price = !service ? 0 : service.cotizacion ? 0 : priceOn(service, size);
  const regular = service?.combo ? regularOn(service, size) : 0; // lo mismo por separado
  const copy = (service && COPY[service.id]) || {};
  const bullets = copy.bullets || (combo ? [...comboParts.map((p) => p.name), "Oferta solo en la página web"] : bulletsFrom(service?.description));
  const ex = service && EXPLAIN[service.id];
  const vehicleType = isMoto ? "moto" : size;
  const steps = processOf(service, 900);
  const rank = (r) => (r.id.startsWith("recubrimiento-ceramico") ? 3 : ["lavada-esencial-carro", "tratamiento-3en1-maquina", "porcelanizado-moto"].includes(r.id) ? 2 : COPY[r.id] ? 1 : 0);
  // Otros del mismo tipo: primero los destacados, sin repetir el actual
  const related = !service ? [] : SERVICES
    .filter((r) => r.category === service.category && r.id !== service.id && !r.hidden && !r.combo)
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 4);
  const cartItem = service && { ...service, price, priceDisplay: service.cotizacion ? "Precio por confirmar" : fmt(price) };

  // Título y descripción de la pestaña (también ayuda a la vista previa del enlace)
  useEffect(() => {
    if (!service) return;
    document.title = `${service.name} en Manizales · Esteticar`;
    const m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute("content", `${copy.h1 || service.name}. ${copy.promise || service.description}`.slice(0, 160));
  }, [service]); // eslint-disable-line react-hooks/exhaustive-deps

  // ViewContent una sola vez por página, con el id del servicio
  useEffect(() => {
    if (!service || seen.current === service.id) return;
    seen.current = service.id;
    track("ViewContent", { content_name: service.name, content_ids: [service.id], value: price || undefined });
  }, [service]); // eslint-disable-line react-hooks/exhaustive-deps

  // Próximo cupo real (lo mismo que verá al reservar)
  const slotText = useNextSlot(service?.durationHours || 3);

  if (!service) return <Navigate to="/" replace />;

  const reserve = () => {
    track("AddToCart", { content_name: service.name, content_ids: [service.id], value: price || undefined });
    track("InitiateCheckout", { num_items: 1, content_ids: [service.id], value: price || undefined });
    setOpen(true);
  };


  const priceBlock = (dark = false) => (
    <div>
      {combo ? (
        <>
          {regular > price && <p className={`text-[15px] ${dark ? "text-white/60" : "text-[#6b635a]"}`}>Por separado <span className="tabular-nums line-through decoration-[#D4A017]">{fmt(regular)}</span></p>}
          <p className="mt-1 font-heading text-[48px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[56px]">{fmt(price)}</p>
          {regular > price && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#D4A017] px-3 py-1 text-[13px] font-bold tabular-nums text-[#141210]">Ahorras {fmt(regular - price)} ({Math.round((1 - price / regular) * 100)} %)</p>}
        </>
      ) : ceramic ? (
        <>
          <p className={`text-[15px] ${dark ? "text-white/60" : "text-[#6b635a]"}`}>Antes <span className="tabular-nums line-through decoration-[#D4A017]">{fmt(price * 2)}</span> · −50 % web</p>
          <p className="mt-1 font-heading text-[44px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[52px]">
            {fmt(price)}
          </p>
        </>
      ) : service.cotizacion ? (
        <p className="font-heading text-[34px] font-extrabold leading-none tracking-[-0.03em]">A cotizar</p>
      ) : (
        <p className="font-heading text-[48px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[56px]">{fmt(price)}</p>
      )}
      <p className={`mt-2 text-[14px] ${dark ? "text-white/60" : "text-[#6b635a]"}`}>Tiempo: {service.time.replace("-", " a ")}</p>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-white font-body text-[#2b2723] antialiased">
      <IconDefs />
      {/* Encabezado mínimo: sin menú, un solo objetivo */}
      <header className="sticky top-0 z-40 border-b border-[#141210]/[0.07] bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button type="button" onClick={goBack}
              className={`-ml-2 flex h-11 shrink-0 items-center gap-1 rounded-full pl-2 pr-3 text-[15px] font-semibold text-[#141210] hover:bg-[#141210]/[0.06] ${press}`}>
              <I.chevron width="18" height="18" className="rotate-180" />Volver
            </button>
            <span aria-hidden="true" className="hidden h-6 w-px bg-[#141210]/15 min-[360px]:block" />
            <Link to="/" aria-label="Ir al inicio de Esteticar" className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A7009]">
              <img src="/logo-hero.webp" alt="Esteticar" width="504" height="160" className="h-7 w-auto min-[360px]:h-9" />
            </Link>
          </div>
          <button onClick={reserve} className={`h-11 px-4 text-[14px] min-[360px]:px-5 min-[360px]:text-[15px] ${btnDark}`}>Reservar</button>
        </div>
      </header>

      <main>
        {/* Hero: mismo mensaje del anuncio */}
        <section className="mx-auto grid max-w-6xl gap-8 px-4 pb-14 pt-6 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14 lg:pb-20 lg:pt-12">
          <figure className="lg:order-2">
            <ServiceThumb s={service} w={1200} labels priority className="aspect-[4/3] w-full overflow-hidden rounded-[20px] shadow-[0_24px_60px_-24px_rgba(60,40,10,0.45)]" />
          </figure>
          <div className="lg:order-1">
            <SectionTag tone="gold" icon="gift">
              {combo ? "Oferta solo en la página web" : <>Reservando aquí: {ceramic ? "−50 % y recogida gratis" : "recogida gratis"}</>}
            </SectionTag>
            <h1 className="mt-4 font-heading text-[36px] font-extrabold leading-[1.03] tracking-[-0.035em] text-[#141210] [text-wrap:balance] sm:text-[52px]">
              {copy.h1 || (combo ? service.name : `${service.name} en Manizales`)}
            </h1>
            <p className="mt-4 max-w-[34rem] text-[17px] leading-relaxed text-[#5a534b] [text-wrap:pretty] sm:text-[18px]">{copy.promise || (combo ? service.tagline : service.description)}</p>

            <div className={`mt-6 p-5 sm:p-6 ${card}`}>
              {!isMoto && (service.truckSurcharge || service.sevenSurcharge) ? (
                <div role="tablist" aria-label="Tipo de vehículo" className="mb-4 inline-flex rounded-full bg-[#F7F5F0] p-1">
                  {[["car", "Carro"], ["truck", "Camioneta"], ...(service.sevenSurcharge || combo ? [["seven", "7 puestos"]] : [])].map(([v, l]) => (
                    <button key={l} role="tab" aria-selected={size === v} onClick={() => setSize(v)}
                      className={`h-9 rounded-full px-4 text-[14px] font-semibold transition-colors ${size === v ? "bg-white text-[#141210] shadow-[0_1px_3px_rgba(60,40,10,0.15)]" : "text-[#5a534b]"}`}>{l}</button>
                  ))}
                </div>
              ) : null}
              <div className="text-[#141210]">{priceBlock()}</div>
              {slotText && (
                <p className="mt-4 flex items-center gap-2 text-[15px] font-semibold text-[#14804a]">
                  <LiveDot />
                  Próximo cupo: {slotText}
                </p>
              )}
              <button onClick={reserve} className={`mt-5 h-14 w-full px-7 text-[17px] ${btnGold}`}>Reservar ahora <I.arrow /></button>
              <p className="mt-3 text-center text-[13px] text-[#6b635a]">Separas con solo el 10 %. El resto, al recibir tu vehículo.</p>
            </div>
          </div>
        </section>

        {/* Explicado fácil: qué es, para quién y qué vas a notar */}
        {ex && (
          <section aria-labelledby="explicado" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-20">
            <div className="rounded-[26px] bg-[#F1F6FC] p-4 ring-1 ring-[#234b78]/10 sm:p-8">
              <div className="px-1 pt-1 sm:p-0">
                <SectionTag tone="blue" icon="info" className="bg-white"><span id="explicado">Explicado fácil</span></SectionTag>
                <p className="mt-3 max-w-3xl font-heading text-[22px] font-extrabold leading-[1.2] tracking-[-0.02em] text-[#141210] [text-wrap:balance] sm:text-[30px]">{ex.simple}</p>
              </div>
              <div className="mt-6 grid gap-3 md:grid-cols-2 md:gap-4">
                <div className={`p-5 ${card}`}>
                  <h3 className="text-[15px] font-bold text-[#234b78]">Es para ti si…</h3>
                  <ul className="mt-3 space-y-2.5">
                    {ex.para.map((t) => (
                      <li key={t} className="flex items-center gap-3 text-[16px] leading-snug text-[#2b2723]">
                        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#E4EDF8] text-[#234b78]"><I.arrow width="14" height="14" /></span>{t}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={`p-5 ${card}`}>
                  <h3 className="text-[15px] font-bold text-[#17603a]">Lo que vas a notar</h3>
                  <ul className="mt-3 space-y-2.5">
                    {ex.notas.map((t) => (
                      <li key={t} className="flex items-center gap-3 text-[16px] leading-snug text-[#2b2723]">
                        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#DFF1E6] text-[#17603a]"><I.check width="15" height="15" /></span>{t}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:grid-cols-4 sm:gap-4">
                {[
                  ["clock", "Tiempo", service.time.replace("-", " a ")],
                  ex.dura ? ["shield", "Protección", ex.dura] : ["shield", "Garantía", "Escrita"],
                  ["car", "Recogida y entrega", "Gratis"],
                  ["wallet", "Separas con", "El 10 %"],
                ].map(([icon, k, v]) => (
                  <div key={k} className={`p-4 sm:p-5 ${card}`}>
                    <AppIcon name={icon} size="sm" />
                    <dt className="mt-3 text-[13px] text-[#6b635a]">{k}</dt>
                    <dd className="mt-0.5 font-heading text-[17px] font-extrabold tracking-[-0.01em] text-[#141210]">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        )}

        {/* Así lo hacemos: cada etapa con su foto */}
        {steps && (
          <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-20">
            <H2>Así lo hacemos, paso a paso</H2>
            <ol className="mt-7 grid gap-4 sm:grid-cols-3">
              {steps.map((p, i) => (
                <li key={p.label} className={`overflow-hidden p-2.5 ${card}`}>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-[16px]">
                    <img src={p.src} alt={p.desc} loading="lazy" className="loaded h-full w-full object-cover" />
                    <span className="absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#141210] font-heading text-[14px] font-bold text-[#F7D35A] shadow-[0_6px_14px_-6px_rgba(20,14,6,0.6)]">{i + 1}</span>
                  </div>
                  <div className="px-3 pb-3 pt-4">
                    <p className="font-heading text-[21px] font-extrabold tracking-[-0.02em] text-[#141210]">{p.label}</p>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-[#5a534b]">{p.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Qué incluye */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-20">
          <H2>Qué incluye</H2>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {bullets.map((b) => (
              <li key={b} className={`flex items-center gap-3 p-4 text-[16px] leading-snug text-[#2b2723] ${card}`}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#FFF9EA] to-[#F3E2B8] text-[#8a650a] ring-1 ring-[#D4A017]/25"><I.check width="16" height="16" /></span>{b}
              </li>
            ))}
          </ul>
          {service.why && <p className="mt-6 max-w-2xl text-[16px] leading-relaxed text-[#5a534b]">{service.why}</p>}
        </section>

        <WebPerks id="beneficios" cta="Reservar con estos beneficios" onCta={reserve} />

        {/* Confianza */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <H2>Lo que te respaldamos</H2>
          <ol className="mt-8 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {[
              ["shield", "Garantía escrita", "Respondemos hasta por $5.000.000 mientras tu vehículo está con nosotros."],
              ["live", "Sigues tu vehículo", "Desde el celular ves en qué va y a qué hora te lo entregamos."],
              ["wallet", "Pagas al final", "Separas con el 10 % y el resto lo pagas al recibirlo."],
            ].map(([icon, t, d]) => (
              <li key={t} className={`p-5 ${card}`}>
                <AppIcon name={icon} />
                <div className="h-4" />
                <p className="font-heading text-[21px] font-extrabold tracking-[-0.02em] text-[#141210]">{t}</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-[#5a534b]">{d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10">
            <p className="mb-3 text-[14px] font-semibold text-[#6b635a]">Pagas con</p>
            <PaymentLogos />
          </div>
        </section>

        {/* Preguntas */}
        <section className="bg-[#F7F5F0] py-14 lg:py-18">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <H2>Preguntas frecuentes</H2>
            <div className="mt-7 grid gap-3">
              {FAQS(service).map(([q, a]) => (
                <details key={q} className={`group px-5 ${card}`}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] font-semibold text-[#141210] [&::-webkit-details-marker]:hidden">
                    {q}
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#FFF9EA] to-[#F3E2B8] text-[#141210] ring-1 ring-[#D4A017]/25 transition-transform duration-200 group-open:rotate-45"><I.plus /></span>
                  </summary>
                  <p className="pb-5 pr-10 text-[15px] leading-relaxed text-[#5a534b]">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Otros servicios: como una tienda, para pasar de uno a otro */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="flex items-end justify-between gap-4">
            <H2>También te puede interesar</H2>
            <Link to="/#precios" className="hidden shrink-0 items-center gap-1 text-[15px] font-semibold text-[#8a650a] hover:text-[#141210] sm:inline-flex">Ver todos <I.chevron /></Link>
          </div>
          <ul className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {related.map((r) => (
              <li key={r.id}>
                <Link to={`/servicios/${r.id}`} className={`group block h-full overflow-hidden p-2 ${card} hover:ring-[#141210]/20 ${press}`}>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-[15px]">
                    <ServiceThumb s={r} w={500} labels className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04]" />
                    {r.webPrice ? <span className="absolute left-2 top-2 whitespace-nowrap rounded-[4px] bg-[#D4A017] px-1.5 py-0.5 text-[12px] font-bold text-[#141210]">−50 % web</span> : null}
                  </div>
                  <div className="px-2 pb-2 pt-3 sm:px-2.5">
                    <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-[#141210]">{r.name}</p>
                    <p className="mt-1 text-[14px] font-bold tabular-nums text-[#141210]">
                      {r.cotizacion ? "A cotizar" : fmt(r.price)}
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-[#8a650a]">Ver detalles <I.chevron width="14" height="14" /></p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/#precios" className={`mt-6 flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-white text-[15px] font-semibold text-[#141210] shadow-[0_10px_24px_-18px_rgba(60,40,10,0.5)] ring-1 ring-[#141210]/10 hover:ring-[#141210]/30 sm:hidden ${press}`}>
            Ver todos los servicios <I.chevron />
          </Link>
        </section>

        {/* Cierre: tarjeta estilo app */}
        <section className="px-4 pb-16 sm:px-6 lg:pb-20">
          <div className="mx-auto grid max-w-6xl items-center gap-6 overflow-hidden rounded-[28px] bg-[radial-gradient(120%_90%_at_85%_10%,#FFF9EA_0%,#F3E2B8_100%)] p-6 ring-1 ring-[#D4A017]/20 shadow-[0_24px_50px_-30px_rgba(107,74,8,0.55)] sm:p-10 lg:grid-cols-[1.15fr_1fr] lg:p-12">
            <div>
              <p className="text-[15px] font-semibold text-[#8a650a]">{service.name}</p>
              <h2 className="mt-2 max-w-3xl font-heading text-[32px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#141210] [text-wrap:balance] sm:text-[46px]">
                Separa tu cupo hoy y recíbelo impecable.
              </h2>
              <div className="mt-6 text-[#141210]">{priceBlock()}</div>
              <button onClick={reserve} className={`mt-7 h-14 w-full px-8 text-[16px] sm:w-auto ${btnDark}`}>Reservar ahora <I.arrow /></button>
            </div>
            <div className="hidden aspect-[4/3] overflow-hidden rounded-[22px] shadow-[0_18px_40px_-26px_rgba(107,74,8,0.6)] lg:block"><Delivery p="s3" /></div>
          </div>
        </section>
      </main>

      <footer className="bg-[#141210] px-4 pb-36 text-[13px] text-white/50 sm:px-6 sm:pb-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6">
          <p>© {new Date().getFullYear()} Esteticar Manizales · Carrera 27 #48-26</p>
          <a href="/privacidad" className="hover:text-white">Privacidad</a>
        </div>
      </footer>

      {/* Botón fijo en celular */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#141210]/[0.08] bg-white px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5 sm:hidden">
        {slotText && <p className="mb-2 flex items-center justify-center gap-2 text-[13px] font-semibold text-[#14804a]"><LiveDot /> Próximo cupo: {slotText}</p>}
        <div className="flex gap-2">
        <DirectionsButton onPick={(app) => track("FindLocation", { app })} />
        <button onClick={reserve} className={`h-[58px] min-w-0 flex-1 flex-col !gap-0 leading-tight shadow-[0_12px_26px_-12px_rgba(154,112,9,0.7)] ${btnGold}`}>
          {price > 0 ? (
            <>
              <span className="text-[15px] font-bold tabular-nums min-[380px]:text-[16px]">Separa tu cupo con el 10 %</span>
              <span className="text-[12px] font-medium tabular-nums text-[#141210]/70">{service.cotizacion ? `Desde ${fmt(Math.round(price * 0.1))}` : `${fmt(Math.round(price * 0.1))} de ${fmt(price)}`}<span className="hidden min-[375px]:inline"> · el resto al recibirlo</span></span>
            </>
          ) : <span className="text-[16px] font-bold">Reservar · a cotizar</span>}
        </button>
        </div>
      </div>

      <BookingPanel isOpen={open} onClose={() => setOpen(false)} services={cartItem ? [cartItem] : []}
        onRemoveService={() => setOpen(false)} vehicleType={vehicleType} />
    </div>
  );
}


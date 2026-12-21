import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { fmtDate } from "../../lib/agenda";
import { api, cap } from "./lib";
import { Btn, Icon, Card, Field, inputCls, Segmented, Skeleton, useUI } from "./ui";
import { DateField } from "./DatePicker";
import { SERVICES } from "../../lib/constants";

const DAYS = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"]];
const HOURS = Array.from({ length: 17 }, (_, i) => i + 6);
const hl = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "a.m." : "p.m."}`;
const PERIOD = { full: "Todo el día", morning: "Mañana", afternoon: "Tarde" };

// Celular: cada tema se abre al tocarlo, para no bajar por una página eterna. Computador: todo a la vista.
function Section({ title, text, children, className = "" }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className={`lg:p-5 ${className}`}>
      <h2 className="font-heading text-[16px] font-bold text-[#141210] lg:text-[18px]">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 text-left lg:hidden">
          {title}<Icon name="right" size={18} className={`text-[#8a8278] transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
        </button>
        <span className="hidden lg:inline">{title}</span>
      </h2>
      <div className={`${open ? "" : "hidden"} px-4 pb-4 lg:block lg:p-0`}>
        {text && <p className="text-[14px] text-[#6b645b] lg:mt-0.5">{text}</p>}
        <div className="mt-4">{children}</div>
      </div>
    </Card>
  );
}

export default function Ajustes({ data, cfg, email, reload }) {
  const ui = useUI();
  const run = async (fn, ok) => { try { await fn(); ui.toast(ok); reload(); } catch (e) { ui.toast(e.message, { tone: "error" }); } };

  return (
    <div>
      <div className="mb-4 lg:mb-5">
        <h1 className="font-heading text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210] sm:text-[34px]">Ajustes</h1>
        <p className="text-[14px] text-[#6b645b]">Sesión: {email}</p>
      </div>
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 lg:gap-3">
        <div className="min-w-0 space-y-2.5 lg:space-y-3">
          <Redes />
          <WhatsApp run={run} />
          <Horario cfg={cfg} run={run} />
          <Cerrados cfg={cfg} today={data?.today} />
        </div>
        <div className="min-w-0 space-y-2.5 lg:space-y-3">
          <Paginas />
          <Recogida />
          <Cuentas pagos={data.pagos || {}} run={run} />
          <Equipo email={email} />
          <Section title="Cuenta">
            <div className="space-y-2">
              <a href="/admin/completo" className="flex h-12 items-center justify-between rounded-2xl bg-[#F7F5F0] px-4 text-[14px] font-medium text-[#4a443d] hover:bg-[#efebe4]">Panel anterior (archivo)<Icon name="right" size={17} /></a>
              <button onClick={() => supabase.auth.signOut()} className="flex h-12 w-full items-center justify-between rounded-2xl bg-red-50 px-4 text-[14px] font-semibold text-red-700 hover:bg-red-100">Cerrar sesión<Icon name="logout" size={17} /></button>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}

// Quien escribe por WhatsApp, Instagram o Facebook sin reserva recibe solo el enlace a la página.
function Redes() {
  const [ig, setIg] = useState(null);
  useEffect(() => { fetch("/api/instagram?action=status").then((r) => r.json()).then(setIg).catch(() => setIg({ error: true })); }, []);
  const until = ig?.expires_at ? fmtDate(String(ig.expires_at).slice(0, 10)) : "";
  return (
    <Section title="Mensajes y redes" text="A quien escribe sin reserva le llega al instante este mensaje con el enlace para reservar (máximo una vez cada 6 horas por persona). Te avisa por Telegram.">
      <p className="whitespace-pre-line rounded-2xl bg-[#F7F5F0] p-3.5 text-[14px] leading-relaxed text-[#4a443d]">{"Hola Juan, gracias por escribirnos a Esteticar Manizales.\n\nPara reservar entra aquí y elige día y hora en 1 minuto:\nwww.esteticarmanizales.com\n\nAllí ves todos los precios, separas tu cupo con el 10 % y te recogemos el vehículo gratis."}</p>
      <ul className="mt-3 space-y-2 text-[15px]">
        <li className="flex items-center justify-between gap-3"><span>WhatsApp</span><span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-700">Activo</span></li>
        <li className="flex items-center justify-between gap-3">
          <span>Instagram</span>
          {!ig ? <Skeleton className="h-5 w-24" /> : ig.connected
            ? <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-700">Conectado</span>
            : <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[12px] font-semibold text-red-700">Desconectado</span>}
        </li>
      </ul>
      {ig?.connected && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {until && <p className="text-[12px] text-[#8a8278]">Se renueva sola cada semana (vigente hasta el {until}).</p>}
          <a href={ig.reconnect_url || "/api/ig-auth"} className="text-[13px] font-semibold text-[#141210] underline underline-offset-4">¿No llegan los mensajes? Volver a conectar</a>
        </div>
      )}
      {ig && !ig.connected && (
        <div className="mt-3 rounded-2xl bg-[#FBF3DC] p-3.5 text-[13px] leading-relaxed text-[#6b4d00] ring-1 ring-[#D4A017]/35">
          <p className="font-semibold text-[#141210]">Instagram no está recibiendo mensajes</p>
          <p className="mt-1">Toca el botón, entra con la cuenta de Instagram de Esteticar y acepta los permisos. Toma 1 minuto y te llega la confirmación por Telegram.</p>
          <a href={ig.reconnect_url || "/api/ig-auth"} className="mt-3 inline-flex h-11 items-center justify-center rounded-full bg-[#141210] px-5 text-[14px] font-semibold text-white">Conectar Instagram</a>
        </div>
      )}
    </Section>
  );
}

function WhatsApp({ run }) {
  const [wa, setWa] = useState(null);
  const [wabaId, setWabaId] = useState("");
  const load = () => api("/api/appointments?action=wa-setup").then(setWa).catch(() => setWa({ error: "No se pudo consultar" }));
  useEffect(() => { load(); }, []);
  const TPL = { reserva_web_recibida: "Recibimos tu comprobante", reserva_web_confirmada: "Reserva confirmada", reserva_web_pago_rechazado: "Pago no verificado" };
  const STATUS = { APPROVED: ["Activo", "bg-emerald-50 text-emerald-700"], PENDING: ["Meta lo revisa", "bg-amber-50 text-amber-800"], REJECTED: ["Rechazado", "bg-red-50 text-red-700"] };
  const missing = wa && (!wa.waba || Object.values(wa.templates || {}).some((v) => !v));
  return (
    <Section title="Mensajes automáticos de WhatsApp" text="Modo gratis: el cliente abre el chat con su código de reserva y el bot le responde al instante si su pago está confirmado o en revisión. Como el cliente escribe primero, Meta no cobra.">
      {!wa ? <Skeleton className="h-24" /> : (
        <ul className="space-y-2">
          {Object.entries(TPL).map(([k, l]) => {
            const s = wa.templates?.[k];
            const [txt, cls] = STATUS[s] || [s ? String(s).toLowerCase() : "Sin crear", "bg-[#141210]/[0.05] text-[#6b645b]"];
            return <li key={k} className="flex items-center justify-between gap-3 text-[15px]"><span>{l}</span><span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${cls}`}>{txt}</span></li>;
          })}
        </ul>
      )}
      {wa && wa.waba === null && (
        <div className="mt-4 rounded-2xl bg-[#FBF3DC] p-4 ring-1 ring-[#D4A017]/35">
          <p className="text-[14px] font-semibold text-[#141210]">Falta un dato para activarlos: el ID de tu cuenta de WhatsApp Business</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px] text-[#4a443d]">
            <li>Entra a <a className="font-semibold underline" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com/apps</a> y abre la app de WhatsApp de Esteticar.</li>
            <li>Ve a <strong>WhatsApp → Configuración de la API</strong> (API Setup).</li>
            <li>Copia el número que dice <strong>"Identificador de la cuenta de WhatsApp Business"</strong> y pégalo aquí.</li>
          </ol>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input inputMode="numeric" className={`${inputCls} min-w-0 sm:flex-1`} placeholder="Ej.: 102938475610293" value={wabaId} onChange={(e) => setWabaId(e.target.value.replace(/\D/g, ""))} aria-label="ID de la cuenta de WhatsApp Business" />
            <Btn v="dark" disabled={wabaId.length < 8} onClick={() => run(async () => { const r = await api("/api/appointments?action=wa-setup", { method: "PUT", body: JSON.stringify({ waba_id: wabaId }) }); await load(); if (r.errors?.length) throw new Error(r.errors.join(" · ")); }, "Cuenta conectada y mensajes enviados a Meta")}>Conectar</Btn>
          </div>
          <p className="mt-2 text-[12px] text-[#6b645b]">También aparece en business.facebook.com → Configuración → Cuentas de WhatsApp.</p>
        </div>
      )}
      {missing && wa?.waba && (
        <Btn v="dark" className="mt-4 w-full" onClick={() => run(async () => { const r = await api("/api/appointments?action=wa-setup", { method: "POST" }); await load(); if (r.error) throw new Error(r.error); if (r.errors?.length) throw new Error(r.errors.join(" · ")); }, "Mensajes enviados a Meta para aprobación")}>
          Activar mensajes automáticos
        </Btn>
      )}
      <p className="mt-3 text-[12px] text-[#8a8278]">Estas plantillas quedan listas pero apagadas, porque Meta cobra por cada una. Si el cliente no ha escrito, al confirmar se abre WhatsApp con el texto listo para enviarlo desde tu celular, gratis.</p>
    </Section>
  );
}

function Horario({ cfg, run }) {
  const [open, setOpen] = useState(() => ({ ...cfg.open }));
  const [bays, setBays] = useState(cfg.bays);
  const set = (d, v) => setOpen((o) => ({ ...o, [d]: v }));
  return (
    <Section title="Horario y puestos" text="La página solo ofrece horas dentro de este horario y según los puestos libres.">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex-1 text-[15px] font-medium">Carros al mismo tiempo</span>
        <Btn v="soft" s="iconSm" onClick={() => setBays((b) => Math.max(1, b - 1))} aria-label="Menos">−</Btn>
        <span className="w-8 text-center font-heading text-[22px] font-extrabold tabular-nums">{bays}</span>
        <Btn v="soft" s="iconSm" onClick={() => setBays((b) => Math.min(20, b + 1))} aria-label="Más"><Icon name="plus" size={16} /></Btn>
      </div>
      <ul className="divide-y divide-[#141210]/[0.06]">
        {DAYS.map(([d, name]) => {
          const v = open[d];
          return (
            <li key={d} className="flex flex-wrap items-center gap-2 py-2.5">
              <label className="flex w-[108px] items-center gap-2 text-[15px] lg:w-32">
                <input type="checkbox" className="h-5 w-5 accent-[#141210]" checked={!!v} onChange={(e) => set(d, e.target.checked ? [8, 17] : null)} />{name}
              </label>
              {v ? (
                <span className="ml-auto flex items-center gap-1.5 text-[14px] lg:ml-0">
                  <select className="h-11 rounded-xl border border-[#141210]/12 bg-white px-1.5 text-[16px] lg:h-10 lg:px-2 lg:text-[14px]" value={v[0]} onChange={(e) => set(d, [Number(e.target.value), v[1]])}>{HOURS.map((h) => <option key={h} value={h}>{hl(h)}</option>)}</select>
                  a
                  <select className="h-11 rounded-xl border border-[#141210]/12 bg-white px-1.5 text-[16px] lg:h-10 lg:px-2 lg:text-[14px]" value={v[1]} onChange={(e) => set(d, [v[0], Number(e.target.value)])}>{HOURS.filter((h) => h > v[0]).map((h) => <option key={h} value={h}>{hl(h)}</option>)}</select>
                </span>
              ) : <span className="text-[14px] text-[#8a8278]">Cerrado</span>}
            </li>
          );
        })}
        <li className="flex items-center gap-2 py-2.5 text-[15px]"><span className="w-[108px] shrink-0 lg:w-32">Domingos y festivos</span><span className="text-[14px] text-[#8a8278]">Cerrado siempre (festivos de Colombia ya cargados)</span></li>
      </ul>
      <Btn v="dark" className="mt-4 w-full" onClick={() => run(() => api("/api/appointments?action=agenda-config", { method: "PUT", body: JSON.stringify({ ...cfg, bays, open }) }), "Horario guardado")}>Guardar horario</Btn>
    </Section>
  );
}

function Cerrados({ cfg, today }) {
  const ui = useUI();
  const [list, setList] = useState(null);
  const [f, setF] = useState({ date: "", period: "full", reason: "" });
  const load = () => api("/api/appointments?action=blocks").then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!f.date) return;
    try { await api("/api/appointments?action=blocks", { method: "POST", body: JSON.stringify(f) }); setF({ date: "", period: "full", reason: "" }); ui.toast("Día bloqueado"); load(); }
    catch (e) { ui.toast(e.message, { tone: "error" }); }
  };
  const del = async (b) => {
    try { await api("/api/appointments?action=blocks", { method: "DELETE", body: JSON.stringify({ id: b.id }) }); ui.toast("Bloqueo quitado"); load(); }
    catch (e) { ui.toast(e.message, { tone: "error" }); }
  };
  return (
    <Section title="Días cerrados" text="Vacaciones, mantenimiento o una mañana ocupada: la página no ofrecerá esas horas. Domingos y festivos ya están cerrados solos.">
      <div className="grid grid-cols-1 gap-2">
        <DateField value={f.date} onChange={(d) => setF((x) => ({ ...x, date: d }))} today={today || new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10)} cfg={cfg} placeholder="Elegir el día a bloquear" />
        <Segmented value={f.period} onChange={(v) => setF((x) => ({ ...x, period: v }))} options={Object.entries(PERIOD)} className="flex w-full [&>button]:flex-1 [&>button]:justify-center" />
      </div>
      <input className={`${inputCls} mt-2`} placeholder="Motivo (opcional)" value={f.reason} onChange={(e) => setF((x) => ({ ...x, reason: e.target.value }))} />
      <Btn v="soft" className="mt-2 w-full" disabled={!f.date} onClick={add}>Bloquear</Btn>
      {list?.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {list.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 rounded-2xl bg-[#F7F5F0] px-3.5 py-2.5 text-[14px]">
              <span><strong>{cap(fmtDate(b.date))}</strong> · {PERIOD[b.period]}{b.reason ? ` · ${b.reason}` : ""}</span>
              <button onClick={() => del(b)} className="rounded-full p-1.5 text-[#8a8278] hover:bg-white hover:text-red-600" aria-label="Quitar bloqueo"><Icon name="x" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Cuentas({ pagos, run }) {
  const [p, setP] = useState({ nequi: pagos.nequi || "", breb: pagos.breb || "", bancolombia: pagos.bancolombia || "", holder: pagos.holder || "", deposit_pct: pagos.deposit_pct || 10 });
  const set = (k) => (e) => setP((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Section title="Cuentas para el anticipo" text="Las ve el cliente al pagar. La app también las usa para verificar los comprobantes.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Nequi"><input className={inputCls} inputMode="numeric" value={p.nequi} onChange={set("nequi")} /></Field>
        <Field label="Llave Bre-B"><input className={inputCls} value={p.breb} onChange={set("breb")} /></Field>
        <Field label="Bancolombia · ahorros"><input className={inputCls} inputMode="numeric" value={p.bancolombia} onChange={set("bancolombia")} /></Field>
        <Field label="A nombre de"><input className={inputCls} value={p.holder} onChange={set("holder")} /></Field>
        <Field label="Anticipo (%)" hint="Hoy: 10 %"><input className={inputCls} inputMode="numeric" value={p.deposit_pct} onChange={set("deposit_pct")} /></Field>
      </div>
      <Btn v="gold" className="mt-4 w-full" onClick={() => run(() => api("/api/appointments?action=payment-info", { method: "PUT", body: JSON.stringify(p) }), "Cuentas guardadas")}>Guardar cuentas</Btn>
    </Section>
  );
}

// Quién va por los vehículos: su nombre sale en el mensaje de confirmación de cada recogida.
function Recogida() {
  const ui = useUI();
  const [st, setSt] = useState(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api("/api/appointments?action=pickup").then(setSt).catch(() => setSt({ team: [], note: "" })); }, []);
  const save = async (team, ok) => {
    setBusy(true);
    try { setSt(await api("/api/appointments?action=pickup", { method: "PUT", body: JSON.stringify({ team }) })); ui.toast(ok); }
    catch (e) { ui.toast(e.message, { tone: "error" }); }
    setBusy(false);
  };
  const team = st?.team || [];
  const makeMain = (n) => save(team.map((m) => ({ ...m, main: m.name === n, active: m.name === n ? true : m.active })), `Ahora recoge ${n}`);
  const remove = async (m) => {
    if (!(await ui.confirm({ title: `¿Quitar a ${m.name}?`, text: "Dejará de aparecer en los mensajes de recogida.", confirm: "Quitar", danger: true }))) return;
    save(team.filter((x) => x.name !== m.name), "Persona quitada");
  };
  const add = () => {
    const n = name.trim();
    if (n.length < 2 || team.some((m) => m.name.toLowerCase() === n.toLowerCase())) return;
    save([...team, { name: n, active: true, main: !team.some((m) => m.main) }], `${n} agregado`);
    setName("");
  };
  return (
    <Section title="Quién recoge los vehículos" text="La persona marcada sale en el mensaje que confirma cada recogida, para que el cliente sepa a quién entregarle el vehículo.">
      {!st ? <Skeleton className="h-20" /> : (
        <>
          <ul className="space-y-1.5">
            {team.map((m) => (
              <li key={m.name} className={`flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 ${m.main ? "bg-[#FBEFC9] ring-1 ring-[#D4A017]/30" : "bg-[#F7F5F0]"}`}>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold text-[#141210]">{m.name}</span>
                  <span className="text-[12px] text-[#6b645b]">{m.main ? "Es quien recoge los vehículos" : "Del equipo"}</span>
                </span>
                <span className="flex shrink-0 gap-1.5">
                  {!m.main && <Btn v="soft" s="sm" disabled={busy} onClick={() => makeMain(m.name)}>Que recoja él</Btn>}
                  <Btn v="dangerSoft" s="sm" disabled={busy} onClick={() => remove(m)}><Icon name="trash" size={15} /></Btn>
                </span>
              </li>
            ))}
          </ul>
          {st.note && (
            <div className="mt-4 rounded-2xl bg-[#EFF8F2] p-3.5 ring-1 ring-[#17603a]/10">
              <p className="text-[12px] font-semibold text-[#17603a]">Así le llega al cliente</p>
              <p className="mt-1 text-[14px] leading-relaxed text-[#141210]">{st.note}</p>
            </div>
          )}
          <div className="mt-4 flex gap-2 border-t border-[#141210]/[0.06] pt-4">
            <input className={inputCls} placeholder="Nombre y apellido" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
            <Btn v="soft" disabled={busy || name.trim().length < 2} onClick={add}><Icon name="plus" size={16} />Agregar</Btn>
          </div>
        </>
      )}
    </Section>
  );
}

function Equipo({ email }) {
  const ui = useUI();
  const [team, setTeam] = useState(null);
  const [nu, setNu] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const load = () => api("/api/appointments?action=team").then(setTeam).catch(() => setTeam({ members: [] }));
  useEffect(() => { load(); }, []);
  const add = async () => {
    setBusy(true);
    try { await api("/api/appointments?action=team", { method: "POST", body: JSON.stringify(nu) }); ui.toast(`${nu.email} ya puede entrar`); setNu({ email: "", password: "" }); load(); }
    catch (e) { ui.toast(e.message, { tone: "error" }); }
    setBusy(false);
  };
  const remove = async (m) => {
    const ok = await ui.confirm({ title: `¿Quitar a ${m.email}?`, text: "Ya no podrá entrar al panel. Puedes volver a agregarlo cuando quieras.", confirm: "Quitar acceso", danger: true });
    if (!ok) return;
    try { await api("/api/appointments?action=team", { method: "DELETE", body: JSON.stringify({ email: m.email }) }); ui.toast("Acceso quitado"); load(); }
    catch (e) { ui.toast(e.message, { tone: "error" }); }
  };
  const me = (team?.me || email || "").toLowerCase();
  return (
    <Section title="Quién puede entrar" text="Cada persona entra con su propio correo.">
      {!team ? <Skeleton className="h-20" /> : (
        <ul className="space-y-1.5">
          {team.members.map((m) => (
            <li key={m.email} className="flex items-center justify-between gap-2 rounded-2xl bg-[#F7F5F0] px-3.5 py-2.5">
              <span className="min-w-0 truncate text-[14px]">{m.email}{m.email.toLowerCase() === me && <span className="ml-2 text-[12px] text-[#8a8278]">(tú)</span>}</span>
              {m.email.toLowerCase() !== me && <Btn v="dangerSoft" s="sm" onClick={() => remove(m)}><Icon name="trash" size={15} />Quitar</Btn>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 space-y-2 border-t border-[#141210]/[0.06] pt-4">
        <input className={inputCls} type="email" placeholder="Correo de la persona" value={nu.email} onChange={(e) => setNu((x) => ({ ...x, email: e.target.value }))} />
        <input className={inputCls} type="text" placeholder="Contraseña (mínimo 8)" value={nu.password} onChange={(e) => setNu((x) => ({ ...x, password: e.target.value }))} />
        <Btn v="soft" className="w-full" disabled={busy || !nu.email || nu.password.length < 8} onClick={add}><Icon name="plus" size={16} />Agregar persona</Btn>
      </div>
    </Section>
  );
}

// Páginas por servicio para los anuncios de Meta. Cada enlace lleva parámetros dinámicos
// de Meta ({{campaign.name}}, {{ad.name}}): así cada reserva queda marcada con su anuncio.
const SITE = "https://www.esteticarmanizales.com";
const URL_TAGS = "utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}";
function Paginas() {
  const ui = useUI();
  const [cat, setCat] = useState("car");
  const list = SERVICES.filter((x) => x.category === cat)
    .sort((a, b) => Number(!!b.webPrice) - Number(!!a.webPrice));
  const copy = async (text, msg) => { await navigator.clipboard?.writeText(text).catch(() => {}); ui.toast(msg); };
  return (
    <Section title="Páginas para anuncios" text="Una página por servicio, sin menú, con el servicio ya elegido. Usa este enlace como destino del anuncio.">
      <Segmented value={cat} onChange={setCat} options={[["car", "Carro"], ["moto", "Moto"]]} />
      <ul className="mt-3 divide-y divide-[#141210]/[0.06] rounded-2xl bg-[#F7F5F0]">
        {list.map((x) => {
          const url = `${SITE}/servicios/${x.id}`;
          return (
            <li key={x.id} className="flex items-center gap-2 px-3.5 py-2.5">
              <a href={`/servicios/${x.id}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-[#141210]">{x.name}</span>
                <span className="block truncate text-[12px] text-[#8a8278]">/servicios/{x.id}</span>
              </a>
              <Btn v="soft" s="sm" onClick={() => copy(url, "Enlace copiado")}><Icon name="copy" size={15} />Copiar</Btn>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 rounded-2xl bg-[#FBF3DC] p-3.5 text-[13px] leading-relaxed text-[#6b4d00]">
        <p className="font-semibold">Para saber qué anuncio trajo cada reserva</p>
        <p className="mt-1">En Meta, en el anuncio → <strong>Parámetros de URL</strong>, pega esto una sola vez:</p>
        <code className="mt-2 block break-all rounded-xl bg-white/70 p-2.5 text-[12px] text-[#141210]">{URL_TAGS}</code>
        <Btn v="soft" s="sm" className="mt-2" onClick={() => copy(URL_TAGS, "Parámetros copiados")}><Icon name="copy" size={15} />Copiar parámetros</Btn>
      </div>
    </Section>
  );
}

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { adminHeaders } from "../../lib/adminFetch";
import { db, mapAppt } from "../../lib/storage";
import { CarEditor } from "../admin/AdminAgenda";
import { fmtDate, fmtHour, addDays, parseAgenda } from "../../lib/agenda";

// Panel de Esteticar: simple a propósito.
// Arriba, los pagos por confirmar (un toque: WhatsApp al cliente + venta a Meta).
// Abajo, las citas del día que elijas.

const SITE = "https://www.esteticarmanizales.com";
const ADDRESS = "Carrera 27 #48-26, Manizales";
const money = (n) => "$" + Math.round(Number(n || 0)).toLocaleString("es-CO");
const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : "");
const first = (n) => String(n || "").split(/\s+/)[0];
const waPhone = (p) => { let d = String(p || "").replace(/\D/g, ""); if (d.length === 10 && d.startsWith("3")) d = "57" + d; return d; };
const openWA = (phone, text) => window.open(`https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`, "_blank");
const when = (a) => cap(`${fmtDate(a.iso)}, ${fmtHour(a.hour ?? 8)}`);
const isPickup = (a) => /recog|entreg/i.test(a.traslado || "") && !/traigo y recojo/i.test(a.traslado || "");

const NEXT = { agendado: "recibido", recibido: "en_proceso", en_proceso: "listo", listo: "entregado" };
const NEXT_LABEL = { agendado: "Llegó", recibido: "Empezar", en_proceso: "Está listo", listo: "Entregar" };
const STAGE = {
  agendado: ["Por llegar", "bg-[#141210]/[0.06] text-[#4a443d]"],
  recibido: ["Recibido", "bg-sky-100 text-sky-800"],
  en_proceso: ["En proceso", "bg-amber-100 text-amber-800"],
  listo: ["Listo", "bg-emerald-100 text-emerald-800"],
  entregado: ["Entregado", "bg-[#141210]/[0.05] text-[#8a8278]"],
};

const btnDark = "inline-flex items-center justify-center rounded-full bg-[#141210] font-semibold text-white transition hover:bg-[#2a2622] active:scale-[0.98] disabled:opacity-40";
const btnGold = "inline-flex items-center justify-center rounded-full bg-[#D4A017] font-semibold text-[#141210] transition hover:bg-[#c8970f] active:scale-[0.98] disabled:opacity-40";
const btnSoft = "inline-flex items-center justify-center rounded-full bg-[#141210]/[0.06] font-semibold text-[#141210] transition hover:bg-[#141210]/[0.1] active:scale-[0.98] disabled:opacity-40";
const card = "rounded-[20px] bg-white ring-1 ring-[#141210]/[0.07] shadow-[0_1px_2px_rgba(20,18,16,0.04)]";

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: await adminHeaders() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

const Page = ({ children }) => <div className="min-h-[100dvh] bg-[#F7F5F0] font-body text-[#2b2723] antialiased">{children}</div>;
const Loader = () => (
  <div className="flex min-h-[100dvh] items-center justify-center">
    <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#141210]/10 border-t-[#D4A017]" aria-label="Cargando" />
  </div>
);

// ─── Entrada ────────────────────────────────────────────────────────────────
export default function Panel() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s || null));
    return () => subscription.unsubscribe();
  }, []);
  if (session === undefined) return <Page><Loader /></Page>;
  if (!session) return <Login />;
  return <Home email={session.user?.email} />;
}

function Login() {
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pwd });
    if (error) setErr("Correo o contraseña incorrectos.");
    setBusy(false);
  };
  const input = "h-14 w-full rounded-2xl border border-[#141210]/10 bg-white px-4 text-[16px] text-[#141210] outline-none placeholder:text-[#8a8278] focus:border-[#D4A017]";
  return (
    <Page>
      <div className="flex min-h-[100dvh] items-center justify-center px-5">
        <form onSubmit={submit} className="w-full max-w-sm space-y-3">
          <img src="/logo.png" alt="Esteticar" className="mb-6 h-11" />
          <h1 className="font-heading text-[32px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210]">Tus citas</h1>
          <p className="!mb-4 text-[15px] text-[#6b645b]">Entra con tu correo del negocio.</p>
          <input className={input} type="email" autoComplete="email" placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={input} type="password" autoComplete="current-password" placeholder="Contraseña" value={pwd} onChange={(e) => setPwd(e.target.value)} />
          {err && <p role="alert" className="text-[14px] text-red-600">{err}</p>}
          <button disabled={busy} className={`${btnDark} h-14 w-full text-[16px]`}>{busy ? "Entrando…" : "Entrar"}</button>
        </form>
      </div>
    </Page>
  );
}

// ─── Pantalla principal ─────────────────────────────────────────────────────
function Home({ email }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [day, setDay] = useState(null);
  const [view, setView] = useState("citas");
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    api("/api/appointments?action=panel").then((j) => { setData(j); setErr(""); }).catch((e) => setErr(e.message));
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 45000); return () => clearInterval(t); }, [load]);
  // Crea solos los mensajes automáticos de WhatsApp en Meta si aún no existen (una vez por sesión)
  useEffect(() => {
    if (sessionStorage.getItem("wa-setup")) return;
    sessionStorage.setItem("wa-setup", "1");
    api("/api/appointments?action=wa-setup", { method: "POST" }).catch(() => {});
  }, []);

  if (err && !data) {
    return (
      <Page><div className="mx-auto max-w-md px-5 pt-24">
        <p className={`${card} p-5 text-[15px]`}>{err}</p>
        <button onClick={() => supabase.auth.signOut()} className="mt-4 text-[14px] font-semibold underline">Salir</button>
      </div></Page>
    );
  }
  if (!data) return <Page><Loader /></Page>;

  const cfg = parseAgenda(data.cfg);
  const today = data.today;
  const sel = day || today;
  const stageOf = (a) => a.stage || "agendado";
  const pending = data.appts.filter((a) => a.payment_status === "por_revisar");
  const list = data.appts.filter((a) => a.payment_status !== "por_revisar");
  const ofDay = (d) => list.filter((a) => a.iso === d).sort((a, b) => (a.hour ?? 0) - (b.hour ?? 0));
  // Carros de días anteriores que siguen en el taller
  const stillIn = list.filter((a) => a.iso < today && ["recibido", "en_proceso", "listo"].includes(stageOf(a)));
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, i));
  const edit = (a) => setEditing(a ? { ...mapAppt(a), iso: a.iso } : { isNew: true, date: sel, time: "08:00" });
  const s = data.stats?.d7 || {};
  const dayList = ofDay(sel);

  return (
    <Page>
      <header className="sticky top-0 z-30 border-b border-[#141210]/[0.07] bg-[#F7F5F0]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          <img src="/logo.png" alt="Esteticar" className="h-8" />
          <div className="ml-auto flex items-center gap-2">
            {view === "citas"
              ? <button onClick={() => setView("ajustes")} className={`${btnSoft} h-10 px-4 text-[14px]`}>Ajustes</button>
              : <button onClick={() => setView("citas")} className={`${btnSoft} h-10 px-4 text-[14px]`}>← Citas</button>}
            <button onClick={() => edit(null)} className={`${btnDark} h-10 px-4 text-[14px]`}>+ Cita</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-24 pt-6">
        {view === "ajustes" ? <Ajustes data={data} cfg={cfg} email={email} /> : (
          <>
            <h1 className="font-heading text-[30px] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#141210] [text-wrap:balance] sm:text-[38px]">
              {pending.length ? (pending.length === 1 ? "Tienes un pago por confirmar" : `Tienes ${pending.length} pagos por confirmar`) : "Todo al día"}
            </h1>
            <p className="mt-1.5 text-[15px] text-[#6b645b]">{cap(fmtDate(today))}</p>

            {pending.length > 0 && (
              <div className="mt-5 space-y-3">{pending.map((a) => <PaymentCard key={a.id} a={a} onDone={load} />)}</div>
            )}

            <dl className="mt-6 grid grid-cols-3 gap-2">
              <Stat label="Citas hoy" value={ofDay(today).length} />
              <Stat label="Reservas web · 7 días" value={s.reservas ?? 0} />
              <Stat label="Vendido · 7 días" value={money(s.ingresos)} />
            </dl>

            {/* Días */}
            <div className="-mx-4 mt-7 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {days.map((d, i) => {
                const n = ofDay(d).length;
                const on = d === sel;
                return (
                  <button key={d} onClick={() => setDay(d)} aria-pressed={on}
                    className={`flex min-w-[76px] shrink-0 flex-col items-center rounded-2xl px-3 py-2.5 transition ${on ? "bg-[#141210] text-white" : "bg-white text-[#141210] ring-1 ring-[#141210]/[0.07] hover:ring-[#141210]/20"}`}>
                    <span className={`text-[12px] font-medium ${on ? "text-white/70" : "text-[#6b645b]"}`}>{i === 0 ? "Hoy" : i === 1 ? "Mañana" : cap(fmtDate(d).split(" ")[0])}</span>
                    <span className="font-heading text-[20px] font-extrabold leading-tight">{Number(d.slice(8))}</span>
                    <span className={`text-[11px] font-semibold ${on ? "text-[#D4A017]" : n ? "text-[#8a650a]" : "text-[#b3aca2]"}`}>{n ? `${n} ${n === 1 ? "cita" : "citas"}` : "libre"}</span>
                  </button>
                );
              })}
            </div>

            {sel === today && stillIn.length > 0 && (
              <section className="mt-6">
                <h2 className="mb-2 text-[14px] font-semibold text-[#6b645b]">Siguen en el taller</h2>
                <div className="space-y-2">{stillIn.map((a) => <Cita key={a.id} a={a} today={today} onEdit={() => edit(a)} onDone={load} />)}</div>
              </section>
            )}

            <section className="mt-6">
              <h2 className="mb-2 text-[14px] font-semibold text-[#6b645b]">{sel === today ? "Citas de hoy" : cap(fmtDate(sel))}</h2>
              {dayList.length ? (
                <div className="space-y-2">{dayList.map((a) => <Cita key={a.id} a={a} today={today} onEdit={() => edit(a)} onDone={load} />)}</div>
              ) : (
                <div className={`${card} px-5 py-10 text-center`}>
                  <p className="font-heading text-[18px] font-bold text-[#141210]">Sin citas este día</p>
                  <p className="mt-1 text-[14px] text-[#6b645b]">Las reservas de la página aparecen aquí solas.</p>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {editing && <CarEditor appt={editing} cfg={cfg} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </Page>
  );
}

const Stat = ({ label, value }) => (
  <div className={`${card} px-3 py-3.5 sm:px-4`}>
    <dt className="text-[12px] leading-tight text-[#6b645b]">{label}</dt>
    <dd className="mt-1 font-heading text-[20px] font-extrabold tabular-nums leading-tight text-[#141210] sm:text-[24px]">{value}</dd>
  </div>
);

// ─── Una cita ───────────────────────────────────────────────────────────────
function Cita({ a, today, onEdit, onDone }) {
  const [busy, setBusy] = useState(false);
  const stage = a.stage || "agendado";
  const next = NEXT[stage];
  const [stLabel, stCls] = STAGE[stage] || STAGE.agendado;
  const web = a.channel === "web";
  const waitingPay = a.payment_status === "pendiente" && a.deposit_amount;

  const advance = async () => {
    setBusy(true);
    try {
      if (next === "entregado" && a.payment_status !== "aprobado") {
        // Ventas que no pasaron por la web: se registra lo cobrado para medir de dónde vienen
        const suggested = a.service_value || parseInt(String(a.price_display || "").replace(/\D/g, ""), 10) || "";
        const v = window.prompt("¿Cuánto pagó?", String(suggested));
        if (v === null) { setBusy(false); return; }
        const value = parseInt(String(v).replace(/\D/g, ""), 10);
        if (value) await api("/api/capi", { method: "POST", body: JSON.stringify({ appointment: a, kind: "purchase", value }) }).catch(() => {});
      }
      await db.appointments.update(a.id, { stage: next });
      if (next === "listo") {
        const back = isPickup(a) && a.address ? "Te lo llevamos a la dirección que nos diste." : `Puedes pasar por él a ${ADDRESS}.`;
        const rest = a.deposit_amount && a.service_value && a.payment_status === "aprobado" ? ` Queda pendiente ${money(a.service_value - a.deposit_amount)}.` : "";
        openWA(a.client_phone, `Hola ${first(a.client_name)}, tu vehículo ya está listo. ${back}${rest}`);
      }
      onDone();
    } catch { setBusy(false); }
  };

  return (
    <div className={`${card} flex items-stretch gap-3 p-3`}>
      <button onClick={onEdit} className="flex min-w-0 flex-1 items-start gap-3 text-left">
        <span className="w-[58px] shrink-0 pt-0.5 text-center">
          <span className="block font-heading text-[15px] font-extrabold leading-none tabular-nums whitespace-nowrap text-[#141210]">{fmtHour(a.hour ?? 8).replace(":00", "")}</span>
          {a.iso < today && <span className="mt-1 block text-[11px] text-[#8a8278]">{fmtDate(a.iso).split(" ").slice(1).join(" ")}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold text-[#141210]">{a.client_name || "Cliente"}</span>
          <span className="block truncate text-[14px] text-[#6b645b]">{a.service}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${stCls}`}>{stLabel}</span>
            {a.placa && <span className="rounded-full bg-[#141210]/[0.05] px-2 py-0.5 text-[12px] font-semibold text-[#4a443d]">{a.placa}</span>}
            {web && a.payment_status === "aprobado" && <span className="rounded-full bg-[#D4A017]/15 px-2 py-0.5 text-[12px] font-semibold text-[#8a650a]">Web · pagó</span>}
            {web && waitingPay && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[12px] font-semibold text-red-700">Falta comprobante</span>}
            {isPickup(a) && <span className="rounded-full bg-[#141210]/[0.05] px-2 py-0.5 text-[12px] font-medium text-[#4a443d]">Recogida</span>}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 flex-col items-end justify-center gap-1.5">
        {next && <button disabled={busy} onClick={advance} className={`${next === "entregado" ? btnGold : btnDark} h-10 px-4 text-[14px]`}>{NEXT_LABEL[stage]}</button>}
        {waitingPay ? (
          <button onClick={() => openWA(a.client_phone, `Hola ${first(a.client_name)}, vimos tu reserva ${a.confirmation_code || ""} en Esteticar para el ${when(a)}. Para confirmarla nos falta el comprobante del anticipo de ${money(a.deposit_amount)}. ¿Nos lo envías por aquí?`)}
            className="text-[13px] font-semibold text-[#1a8f47] underline-offset-2 hover:underline">Pedir comprobante</button>
        ) : a.client_phone ? (
          <button onClick={() => openWA(a.client_phone, `Hola ${first(a.client_name)}, te escribimos de Esteticar.`)}
            className="text-[13px] font-semibold text-[#6b645b] underline-offset-2 hover:underline">WhatsApp</button>
        ) : null}
      </div>
    </div>
  );
}

// ─── Pago por confirmar ─────────────────────────────────────────────────────
function PaymentCard({ a, onDone }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [zoom, setZoom] = useState(false);
  const decide = async (approve) => {
    if (!approve && !window.confirm("¿El pago no llegó? La reserva se cancela y le avisamos al cliente.")) return;
    setBusy(true); setMsg("");
    try {
      // El servidor hace todo: marca el pago, le escribe al cliente y registra la venta en Meta.
      const row = await api("/api/appointments?action=payment-decision", { method: "POST", body: JSON.stringify({ id: a.id, approve }) });
      if (!row.wa_sent) {
        // Si WhatsApp automático todavía no está activo, se abre con el mensaje listo
        const where = isPickup(a) && a.address ? `Pasamos por tu vehículo a ${a.address}` : `Te esperamos en ${ADDRESS}`;
        openWA(a.client_phone, approve
          ? `Hola ${first(a.client_name)}, verificamos tu pago y tu reserva quedó confirmada.\n\n${a.service}\n${when(a)}\n${where}.${row.tracking_token ? `\n\nSigue tu vehículo aquí: ${SITE}/mi-carro/${row.tracking_token}` : ""}`
          : `Hola ${first(a.client_name)}, no pudimos verificar el pago de tu reserva ${a.confirmation_code || ""}. ¿Nos envías de nuevo el comprobante por aquí?`);
      }
      onDone();
    } catch (e) { setMsg(e.message); setBusy(false); }
  };
  const isPdf = /\.pdf$/i.test(a.receipt_path || "");
  return (
    <div className={`${card} overflow-hidden !ring-2 !ring-[#D4A017]/50`}>
      <div className="flex gap-4 p-4">
        {a.receipt_url && (isPdf
          ? <a href={a.receipt_url} target="_blank" rel="noreferrer" className="flex h-28 w-24 shrink-0 items-center justify-center rounded-xl bg-[#141210]/[0.05] text-[13px] font-semibold underline">Ver PDF</a>
          : <button onClick={() => setZoom(true)} className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-[#141210]/[0.05]" aria-label="Ver comprobante grande">
              <img src={a.receipt_url} alt={`Comprobante de ${a.client_name}`} className="h-full w-full object-cover" />
            </button>)}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-[#8a650a]">Pagó el anticipo</p>
          <p className="font-heading text-[28px] font-extrabold leading-none tabular-nums text-[#141210]">{money(a.deposit_amount)}</p>
          <p className="mt-2 truncate text-[16px] font-semibold text-[#141210]">{a.client_name}</p>
          <p className="truncate text-[14px] text-[#6b645b]">{a.service}</p>
          <p className="text-[14px] text-[#6b645b]">{when(a)}{isPickup(a) ? " · recogida" : ""}</p>
        </div>
      </div>
      <div className="border-t border-[#141210]/[0.06] px-4 pb-4 pt-3">
        <p className="mb-3 text-[13px] text-[#6b645b]">Revisa en Nequi o Bancolombia que llegaron {money(a.deposit_amount)}.</p>
        {msg && <p role="alert" className="mb-2 text-[14px] text-red-600">{msg}</p>}
        <div className="flex gap-2">
          <button disabled={busy} onClick={() => decide(true)} className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-[#1FAF55] text-[16px] font-bold text-white transition hover:bg-[#1a9c4b] active:scale-[0.98] disabled:opacity-40">
            {busy ? "Confirmando…" : "Sí llegó · Confirmar"}
          </button>
          <button disabled={busy} onClick={() => decide(false)} className={`${btnSoft} h-12 px-5 text-[15px]`}>No llegó</button>
        </div>
        <p className="mt-2.5 text-[12px] leading-snug text-[#8a8278]">Al confirmar, el cliente recibe su WhatsApp y la venta de {money(a.service_value)} queda registrada en Meta.</p>
      </div>
      {zoom && (
        <button onClick={() => setZoom(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/85 p-4" aria-label="Cerrar">
          <img src={a.receipt_url} alt={`Comprobante de ${a.client_name}`} className="max-h-full max-w-full rounded-xl" />
        </button>
      )}
    </div>
  );
}

// ─── Ajustes ────────────────────────────────────────────────────────────────
const H2 = ({ children }) => <h2 className="mb-3 font-heading text-[18px] font-bold text-[#141210]">{children}</h2>;

function Ajustes({ data, cfg, email }) {
  const pagos = data.pagos || {};
  const [p, setP] = useState({ nequi: pagos.nequi || "", breb: pagos.breb || "", bancolombia: pagos.bancolombia || "", holder: pagos.holder || "", deposit_pct: pagos.deposit_pct || 10 });
  const [bays, setBays] = useState(cfg.bays);
  const [team, setTeam] = useState(null);
  const [nu, setNu] = useState({ email: "", password: "" });
  const [wa, setWa] = useState(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api("/api/appointments?action=team").then(setTeam).catch(() => setTeam({ members: [] }));
    api("/api/appointments?action=wa-setup").then(setWa).catch(() => setWa({}));
  }, []);
  const set = (k) => (e) => setP((x) => ({ ...x, [k]: e.target.value }));
  const run = async (fn, ok) => {
    setMsg("");
    try { await fn(); setMsg(ok); } catch (e) { setMsg(e.message); }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const input = "h-12 w-full rounded-xl border border-[#141210]/10 bg-white px-3 text-[16px] text-[#141210] outline-none focus:border-[#D4A017]";
  const label = "mb-1 block text-[13px] font-medium text-[#6b645b]";
  const TPL = { reserva_web_recibida: "Recibimos tu comprobante", reserva_web_confirmada: "Reserva confirmada", reserva_web_pago_rechazado: "Pago no verificado" };
  const STATUS = { APPROVED: ["Activo", "text-emerald-700"], PENDING: ["Meta lo está revisando", "text-amber-700"], REJECTED: ["Rechazado por Meta", "text-red-600"] };
  const missing = wa && (!wa.waba || Object.values(wa.templates || {}).some((v) => !v));

  return (
    <div className="space-y-4">
      <h1 className="font-heading text-[30px] font-extrabold tracking-[-0.03em] text-[#141210]">Ajustes</h1>
      {msg && <p role="status" className={`${card} px-4 py-3 text-[14px]`}>{msg}</p>}

      <section className={`${card} p-5`}>
        <H2>Mensajes automáticos de WhatsApp</H2>
        <ul className="space-y-2">
          {Object.entries(TPL).map(([k, l]) => {
            const st = wa?.templates?.[k];
            const [txt, cls] = STATUS[st] || [st ? String(st).toLowerCase() : "Sin crear", "text-[#8a8278]"];
            return <li key={k} className="flex items-center justify-between gap-3 text-[15px]"><span>{l}</span><span className={`text-[13px] font-semibold ${cls}`}>{wa ? txt : "…"}</span></li>;
          })}
        </ul>
        {wa && wa.waba === null && <p className="mt-3 text-[13px] text-amber-700">Falta conectar la cuenta de WhatsApp Business.</p>}
        {wa && wa.error && <p className="mt-3 text-[13px] text-amber-700">{wa.error}</p>}
        {missing && (
          <button onClick={() => run(async () => { const r = await api("/api/appointments?action=wa-setup", { method: "POST" }); setWa(await api("/api/appointments?action=wa-setup")); if (r.error) throw new Error(r.error); if (r.errors?.length) throw new Error(r.errors.join(" · ")); }, "Listo. Meta revisa los mensajes (de minutos a 24 horas).")}
            className={`${btnDark} mt-4 h-11 w-full text-[15px]`}>Activar mensajes automáticos</button>
        )}
        <p className="mt-3 text-[13px] leading-snug text-[#8a8278]">Mientras Meta los aprueba, al confirmar un pago se abre WhatsApp con el mensaje ya escrito.</p>
      </section>

      <section className={`${card} p-5`}>
        <H2>Cuentas que ve el cliente al pagar</H2>
        <div className="space-y-3">
          <div><label className={label}>Nequi</label><input className={input} inputMode="numeric" value={p.nequi} onChange={set("nequi")} /></div>
          <div><label className={label}>Llave Bre-B</label><input className={input} value={p.breb} onChange={set("breb")} /></div>
          <div><label className={label}>Bancolombia · ahorros</label><input className={input} inputMode="numeric" value={p.bancolombia} onChange={set("bancolombia")} /></div>
          <div><label className={label}>A nombre de</label><input className={input} value={p.holder} onChange={set("holder")} /></div>
          <div><label className={label}>Anticipo (%)</label><input className={input} inputMode="numeric" value={p.deposit_pct} onChange={set("deposit_pct")} /></div>
          <button onClick={() => run(() => api("/api/appointments?action=payment-info", { method: "PUT", body: JSON.stringify(p) }), "Cuentas guardadas.")}
            className={`${btnGold} h-12 w-full text-[15px]`}>Guardar cuentas</button>
        </div>
      </section>

      <section className={`${card} p-5`}>
        <H2>Carros al mismo tiempo</H2>
        <div className="flex items-center gap-3">
          <button onClick={() => setBays((b) => Math.max(1, b - 1))} className={`${btnSoft} h-12 w-12 text-[20px]`} aria-label="Menos">−</button>
          <span className="w-10 text-center font-heading text-[26px] font-extrabold tabular-nums text-[#141210]">{bays}</span>
          <button onClick={() => setBays((b) => Math.min(20, b + 1))} className={`${btnSoft} h-12 w-12 text-[20px]`} aria-label="Más">+</button>
          <button onClick={() => run(() => api("/api/appointments?action=agenda-config", { method: "PUT", body: JSON.stringify({ ...cfg, bays }) }), "Guardado.")}
            className={`${btnDark} ml-auto h-11 px-5 text-[14px]`}>Guardar</button>
        </div>
        <p className="mt-3 text-[13px] text-[#8a8278]">La página ofrece horarios según este número.</p>
      </section>

      <section className={`${card} p-5`}>
        <H2>Quién puede entrar</H2>
        <ul className="space-y-2">
          {(team?.members || []).map((m) => (
            <li key={m.email} className="flex items-center justify-between gap-2 text-[15px]">
              <span className="truncate">{m.email}</span>
              {m.email !== (team.me || email) && (
                <button onClick={() => window.confirm(`¿Quitar a ${m.email}?`) && run(async () => { await api("/api/appointments?action=team", { method: "DELETE", body: JSON.stringify({ email: m.email }) }); setTeam(await api("/api/appointments?action=team")); }, "Persona quitada.")}
                  className="text-[13px] font-semibold text-red-600">Quitar</button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-4 space-y-2 border-t border-[#141210]/[0.06] pt-4">
          <input className={input} type="email" placeholder="Correo del empleado" value={nu.email} onChange={(e) => setNu((x) => ({ ...x, email: e.target.value }))} />
          <input className={input} type="text" placeholder="Contraseña (mínimo 8)" value={nu.password} onChange={(e) => setNu((x) => ({ ...x, password: e.target.value }))} />
          <button onClick={() => run(async () => { await api("/api/appointments?action=team", { method: "POST", body: JSON.stringify(nu) }); setNu({ email: "", password: "" }); setTeam(await api("/api/appointments?action=team")); }, "Listo. Ya puede entrar con ese correo.")}
            className={`${btnSoft} h-12 w-full text-[15px]`}>Agregar persona</button>
        </div>
      </section>

      <div className="flex items-center justify-between px-1 pt-2 text-[14px]">
        <a href="/admin/completo" className="text-[#6b645b] underline">Panel anterior</a>
        <button onClick={() => supabase.auth.signOut()} className="font-semibold text-red-600">Cerrar sesión</button>
      </div>
    </div>
  );
}

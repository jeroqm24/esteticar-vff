import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { adminHeaders } from "../../lib/adminFetch";
import { db, mapAppt } from "../../lib/storage";
import { CarEditor } from "../admin/AdminAgenda";
import { fmtDate, fmtHour, hourOf, addDays, parseAgenda } from "../../lib/agenda";

// "Hoy": una sola pantalla para el celular del taller.
// Pagos por revisar → carros de hoy → próximos días. Nada más.

const SITE = "https://www.esteticarmanizales.com";
const ADDRESS = "Carrera 27 #48-26, Manizales";
const money = (n) => "$" + Number(n || 0).toLocaleString("es-CO");
const waPhone = (p) => { let d = String(p || "").replace(/\D/g, ""); if (d.length === 10 && d.startsWith("3")) d = "57" + d; return d; };
const openWA = (phone, text) => window.open(`https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`, "_blank");
const first = (n) => String(n || "").split(/\s+/)[0];
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const when = (a) => cap(`${fmtDate(a.iso)}, ${fmtHour(a.hour ?? 8)}`);
const isPickup = (a) => /recog|entreg/i.test(a.traslado || "") && !/traigo y recojo/i.test(a.traslado || "");
const NEXT = { agendado: "recibido", recibido: "en_proceso", en_proceso: "listo", listo: "entregado" };
const NEXT_LABEL = { agendado: "Llegó", recibido: "Empezar", en_proceso: "Está listo", listo: "Entregado" };
const STAGE_TXT = { agendado: "Agendado", recibido: "Recibido", en_proceso: "En proceso", listo: "Listo", entregado: "Entregado" };
const STAGE_DOT = { agendado: "bg-neutral-300", recibido: "bg-sky-500", en_proceso: "bg-amber-500", listo: "bg-emerald-500", entregado: "bg-neutral-400" };

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: await adminHeaders() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

export default function Hoy() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s || null));
    return () => subscription.unsubscribe();
  }, []);
  if (session === undefined) return <Shell><p className="py-20 text-center text-neutral-500">Cargando…</p></Shell>;
  if (!session) return <Login />;
  return <Board email={session.user?.email} />;
}

function Shell({ children }) {
  return <div className="min-h-[100dvh] bg-[#F5F3EE] font-body text-[#141210]"><div className="mx-auto max-w-lg px-4 pb-28 pt-5">{children}</div></div>;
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
  const input = "h-14 w-full rounded-xl border border-black/[0.12] bg-white px-4 text-[16px] outline-none focus:border-[#141210]";
  return (
    <Shell>
      <form onSubmit={submit} className="mx-auto mt-16 max-w-sm space-y-4">
        <img src="/logo.png" alt="Esteticar" className="h-10" onError={(e) => (e.currentTarget.style.display = "none")} />
        <h1 className="font-heading text-[28px] font-bold leading-tight">Entrar al taller</h1>
        <input className={input} type="email" autoComplete="email" placeholder="Tu correo" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className={input} type="password" autoComplete="current-password" placeholder="Contraseña" value={pwd} onChange={(e) => setPwd(e.target.value)} />
        {err && <p role="alert" className="text-[14px] text-red-700">{err}</p>}
        <button disabled={busy} className="h-14 w-full rounded-full bg-[#141210] text-[16px] font-semibold text-white disabled:opacity-40">{busy ? "Entrando…" : "Entrar"}</button>
      </form>
    </Shell>
  );
}

function Board({ email }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState(null);
  const [settings, setSettings] = useState(false);

  const load = useCallback(() => {
    api("/api/appointments?action=hoy").then((j) => { setData(j); setErr(""); }).catch((e) => setErr(e.message));
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  if (err && !data) {
    return (
      <Shell>
        <p className="mt-16 rounded-xl bg-white p-5 text-[15px] ring-1 ring-black/[0.08]">{err}</p>
        <button onClick={() => supabase.auth.signOut()} className="mt-4 text-[14px] font-semibold underline">Salir</button>
      </Shell>
    );
  }
  if (!data) return <Shell><p className="py-20 text-center text-neutral-500">Cargando…</p></Shell>;

  const cfg = parseAgenda(data.cfg);
  const { today, appts } = data;
  const pending = appts.filter((a) => a.payment_status === "por_revisar");
  const active = appts.filter((a) => a.payment_status !== "por_revisar");
  const waiting = active.filter((a) => a.payment_status === "pendiente" && a.deposit_amount && a.iso >= today);
  const stageOf = (a) => a.stage || "agendado";
  const inShop = active.filter((a) => ["recibido", "en_proceso", "listo"].includes(stageOf(a)));
  const todayList = active.filter((a) => a.iso === today && stageOf(a) === "agendado");
  const deliverToday = active.filter((a) => a.delivery?.date === today && stageOf(a) !== "entregado").length;
  const upcoming = active.filter((a) => a.iso > today && a.iso <= addDays(today, 7) && stageOf(a) === "agendado")
    .sort((a, b) => (a.iso + String(a.hour).padStart(2, "0")).localeCompare(b.iso + String(b.hour).padStart(2, "0")));
  const sortH = (l) => [...l].sort((a, b) => (a.hour ?? 0) - (b.hour ?? 0));

  const edit = (a) => setEditing(a ? { ...mapAppt(a), iso: a.iso } : { isNew: true, date: today, time: "08:00" });

  return (
    <Shell>
      <header className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-[13px] font-medium text-neutral-500">{fmtDate(today)}</p>
          <h1 className="font-heading text-[30px] font-bold leading-none tracking-tight">Hoy</h1>
        </div>
        <button onClick={() => setSettings(true)} aria-label="Ajustes"
          className="h-11 rounded-full bg-white px-4 text-[14px] font-semibold ring-1 ring-black/[0.08]">Ajustes</button>
      </header>

      <div className="mb-6 grid grid-cols-3 gap-2">
        <Count n={pending.length} label="Pagos por revisar" hot={pending.length > 0} />
        <Count n={inShop.length + todayList.length} label="Carros hoy" />
        <Count n={deliverToday} label="Se entregan hoy" />
      </div>

      {pending.length > 0 && (
        <Section title="Pagos por revisar">
          {pending.map((a) => <PaymentCard key={a.id} a={a} onDone={load} />)}
        </Section>
      )}

      {waiting.length > 0 && (
        <Section title="Esperando comprobante">
          {waiting.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 pl-4 ring-1 ring-black/[0.06]">
              <button onClick={() => edit(a)} className="min-w-0 flex-1 text-left">
                <p className="truncate text-[15px] font-semibold">{a.client_name}</p>
                <p className="truncate text-[13px] text-neutral-500">{a.service} · {when(a)}</p>
                <p className="text-[12px] text-neutral-500">Anticipo {money(a.deposit_amount)}</p>
              </button>
              <button onClick={() => openWA(a.client_phone, `Hola ${first(a.client_name)}, vimos tu reserva en Esteticar para el ${when(a)}. Para confirmarla nos falta el comprobante del anticipo de ${money(a.deposit_amount)}. ¿Nos lo envías por aquí?`)}
                className="h-11 shrink-0 rounded-full border border-[#1FAF55] px-4 text-[14px] font-semibold text-[#14804a]">Pedirlo</button>
            </div>
          ))}
        </Section>
      )}

      <Section title="En el taller" empty={!inShop.length && "No hay carros en el taller."}>
        {sortH(inShop).map((a) => <CarRow key={a.id} a={a} today={today} onEdit={() => edit(a)} onDone={load} />)}
      </Section>

      <Section title="Llegan hoy" empty={!todayList.length && "Nadie más llega hoy."}>
        {sortH(todayList).map((a) => <CarRow key={a.id} a={a} today={today} onEdit={() => edit(a)} onDone={load} />)}
      </Section>

      <Section title="Próximos 7 días" empty={!upcoming.length && "Sin citas en los próximos días."}>
        {upcoming.map((a) => (
          <button key={a.id} onClick={() => edit(a)} className="flex w-full items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-left ring-1 ring-black/[0.06]">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold">{a.client_name || "Cliente"}</p>
              <p className="truncate text-[13px] text-neutral-500">{a.service}</p>
            </div>
            <span className="shrink-0 text-[13px] font-semibold tabular-nums text-neutral-700">{when(a)}</span>
          </button>
        ))}
      </Section>

      <a href="/admin/completo" className="mt-8 block text-center text-[14px] font-semibold text-neutral-500 underline">Abrir el panel completo</a>

      <button onClick={() => edit(null)}
        className="fixed bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 z-40 h-14 -translate-x-1/2 rounded-full bg-[#141210] px-7 text-[16px] font-semibold text-white shadow-[0_10px_30px_rgba(20,18,16,0.3)]">
        + Agregar carro
      </button>

      {editing && <CarEditor appt={editing} cfg={cfg} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {settings && <Settings email={email} cfg={cfg} pagos={data.pagos} onClose={() => { setSettings(false); load(); }} />}
    </Shell>
  );
}

function Count({ n, label, hot }) {
  return (
    <div className={`rounded-2xl px-3 py-3 ${hot ? "bg-[#141210] text-white" : "bg-white ring-1 ring-black/[0.06]"}`}>
      <p className={`font-heading text-[28px] font-bold leading-none tabular-nums ${hot ? "text-[#D4A017]" : ""}`}>{n}</p>
      <p className={`mt-1 text-[12px] leading-tight ${hot ? "text-white/70" : "text-neutral-500"}`}>{label}</p>
    </div>
  );
}

function Section({ title, empty, children }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.06em] text-neutral-500">{title}</h2>
      <div className="space-y-2">{empty ? <p className="rounded-xl px-1 py-2 text-[14px] text-neutral-400">{empty}</p> : children}</div>
    </section>
  );
}

function confirmText(a, token) {
  const where = isPickup(a) && a.address ? `Pasamos por tu vehículo a ${a.address}` : `Te esperamos en ${ADDRESS}`;
  return `Hola ${first(a.client_name)}, recibimos tu anticipo de ${money(a.deposit_amount)}. Tu cita quedó confirmada:\n\n` +
    `${a.service}\n${when(a)}\n${where}.\n\n` +
    (token ? `Aquí puedes ver tu vehículo y la hora de entrega:\n${SITE}/mi-carro/${token}` : "");
}

function PaymentCard({ a, onDone }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const decide = async (approve) => {
    if (!approve && !window.confirm("¿Rechazar este pago? La cita se cancela.")) return;
    setBusy(true); setMsg("");
    try {
      const row = await api("/api/appointments?action=payment-decision", { method: "POST", body: JSON.stringify({ id: a.id, approve }) });
      if (approve) {
        // Meta recibe la venta por el valor completo del servicio (sin recogida ni entrega)
        if (a.service_value) {
          api("/api/capi", { method: "POST", body: JSON.stringify({ appointment: { ...a, ...row }, kind: "purchase", value: a.service_value }) }).catch(() => {});
        }
        openWA(a.client_phone, confirmText(a, row.tracking_token));
      } else {
        openWA(a.client_phone, `Hola ${first(a.client_name)}, no pudimos verificar tu pago para la cita de ${a.service}. ¿Nos envías de nuevo el comprobante por aquí?`);
      }
      onDone();
    } catch (e) { setMsg(e.message); setBusy(false); }
  };
  const isPdf = /\.pdf$/i.test(a.receipt_path || "");
  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.08]">
      {a.receipt_url && (isPdf
        ? <a href={a.receipt_url} target="_blank" rel="noreferrer" className="block bg-neutral-100 py-6 text-center text-[14px] font-semibold underline">Ver comprobante (PDF)</a>
        : <a href={a.receipt_url} target="_blank" rel="noreferrer"><img src={a.receipt_url} alt={`Comprobante de ${a.client_name}`} className="max-h-72 w-full bg-neutral-100 object-contain" /></a>)}
      <div className="p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[16px] font-semibold">{a.client_name}</p>
          <p className="font-heading text-[20px] font-bold tabular-nums">{money(a.deposit_amount)}</p>
        </div>
        <p className="mt-0.5 text-[14px] text-neutral-600">{a.service}</p>
        <p className="mt-0.5 text-[13px] text-neutral-500">{when(a)}{isPickup(a) ? " · recogida gratis" : ""}</p>
        {a.address && <p className="mt-0.5 text-[13px] text-neutral-500">{a.address}</p>}
        <p className="mt-0.5 text-[13px] text-neutral-500">Servicio completo: {money(a.service_value)}</p>
        {msg && <p role="alert" className="mt-2 text-[13px] text-red-700">{msg}</p>}
        <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
          <button disabled={busy} onClick={() => decide(true)} className="h-12 rounded-full bg-[#1FAF55] text-[15px] font-semibold text-white disabled:opacity-40">Aprobar y confirmar</button>
          <button disabled={busy} onClick={() => decide(false)} className="h-12 rounded-full border border-black/15 px-5 text-[15px] font-semibold text-neutral-700 disabled:opacity-40">Rechazar</button>
        </div>
      </div>
    </div>
  );
}

function CarRow({ a, today, onEdit, onDone }) {
  const [busy, setBusy] = useState(false);
  const stage = a.stage || "agendado";
  const next = NEXT[stage];
  const paidWeb = a.payment_status === "aprobado";

  const advance = async () => {
    setBusy(true);
    try {
      if (next === "entregado") {
        if (!paidWeb) {
          const suggested = a.service_value || parseInt(String(a.price_display || "").replace(/\D/g, ""), 10) || "";
          const v = window.prompt("¿Cuánto pagó? (para medir las ventas en Meta)", String(suggested));
          if (v === null) { setBusy(false); return; }
          const value = parseInt(String(v).replace(/\D/g, ""), 10);
          if (value) await api("/api/capi", { method: "POST", body: JSON.stringify({ appointment: a, kind: "purchase", value }) }).catch(() => {});
        }
        await db.appointments.update(a.id, { stage: "entregado" });
      } else {
        await db.appointments.update(a.id, { stage: next });
        if (next === "listo") {
          const back = isPickup(a) && a.address ? "Te lo llevamos a la dirección que nos diste." : `Puedes pasar por él a ${ADDRESS}.`;
          const rest = a.deposit_amount && a.service_value ? ` Queda pendiente ${money(a.service_value - a.deposit_amount)}.` : "";
          openWA(a.client_phone, `Hola ${first(a.client_name)}, tu vehículo ya está listo. ${back}${rest}`);
        }
      }
      onDone();
    } catch { setBusy(false); }
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3 pl-4 ring-1 ring-black/[0.06]">
      <button onClick={onEdit} className="min-w-0 flex-1 text-left">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <span className={`h-2 w-2 shrink-0 rounded-full ${STAGE_DOT[stage]}`} aria-hidden="true" />
          <span className="truncate">{a.client_name || "Cliente"}</span>
          {a.placa && <span className="shrink-0 rounded bg-neutral-100 px-1.5 text-[12px] font-semibold tabular-nums text-neutral-600">{a.placa}</span>}
        </p>
        <p className="truncate text-[13px] text-neutral-500">{a.service}</p>
        <p className="text-[12px] text-neutral-500">
          {STAGE_TXT[stage]}{a.bay ? ` · ${a.bay}` : ""}
          {a.delivery ? ` · entrega ${a.delivery.date === today ? "hoy" : fmtDate(a.delivery.date)} ${fmtHour(hourOf(a.delivery.time) ?? 17)}` : ""}
          {stage === "agendado" ? ` · llega ${fmtHour(a.hour ?? 8)}` : ""}
        </p>
      </button>
      {next && (
        <button disabled={busy} onClick={advance}
          className={`h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold disabled:opacity-40 ${next === "entregado" ? "bg-[#D4A017] text-[#141210]" : "bg-[#141210] text-white"}`}>
          {NEXT_LABEL[stage]}
        </button>
      )}
    </div>
  );
}

function Settings({ email, cfg, pagos, onClose }) {
  const [p, setP] = useState({ nequi: pagos?.nequi || "", breb: pagos?.breb || "", bancolombia: pagos?.bancolombia || "", holder: pagos?.holder || "", deposit_pct: pagos?.deposit_pct || 10 });
  const [bays, setBays] = useState(cfg.bays);
  const [team, setTeam] = useState(null);
  const [nu, setNu] = useState({ email: "", password: "" });
  const [msg, setMsg] = useState("");

  useEffect(() => { api("/api/appointments?action=team").then(setTeam).catch(() => setTeam({ members: [] })); }, []);
  const set = (k) => (e) => setP((x) => ({ ...x, [k]: e.target.value }));

  const savePay = async () => {
    setMsg("");
    try {
      await api("/api/appointments?action=payment-info", { method: "PUT", body: JSON.stringify(p) });
      await api("/api/appointments?action=agenda-config", { method: "PUT", body: JSON.stringify({ ...cfg, bays }) });
      setMsg("Guardado.");
    } catch (e) { setMsg(e.message); }
  };
  const addMember = async () => {
    setMsg("");
    try {
      await api("/api/appointments?action=team", { method: "POST", body: JSON.stringify(nu) });
      setNu({ email: "", password: "" });
      setTeam(await api("/api/appointments?action=team"));
      setMsg("Listo. Ya puede entrar con ese correo y contraseña.");
    } catch (e) { setMsg(e.message); }
  };
  const removeMember = async (m) => {
    if (!window.confirm(`¿Quitar a ${m}?`)) return;
    try {
      await api("/api/appointments?action=team", { method: "DELETE", body: JSON.stringify({ email: m }) });
      setTeam(await api("/api/appointments?action=team"));
    } catch (e) { setMsg(e.message); }
  };

  const input = "h-12 w-full rounded-xl border border-black/[0.12] bg-white px-3 text-[16px] outline-none focus:border-[#141210]";
  const label = "mb-1 block text-[13px] font-semibold text-neutral-700";
  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#F5F3EE] font-body">
      <div className="mx-auto max-w-lg px-4 pb-16 pt-5">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-heading text-[26px] font-bold">Ajustes</h2>
          <button onClick={onClose} className="h-11 rounded-full bg-white px-4 text-[14px] font-semibold ring-1 ring-black/[0.08]">Listo</button>
        </div>

        <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.06em] text-neutral-500">Datos de pago que ve el cliente</h3>
        <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.06]">
          <div><label className={label}>Número Nequi</label><input className={input} inputMode="numeric" value={p.nequi} onChange={set("nequi")} /></div>
          <div><label className={label}>Llave Bre-B</label><input className={input} value={p.breb} onChange={set("breb")} /></div>
          <div><label className={label}>Bancolombia (cuenta de ahorros)</label><input className={input} inputMode="numeric" value={p.bancolombia} onChange={set("bancolombia")} /></div>
          <div><label className={label}>A nombre de</label><input className={input} value={p.holder} onChange={set("holder")} /></div>
          <div><label className={label}>Anticipo (%)</label><input className={input} inputMode="numeric" value={p.deposit_pct} onChange={set("deposit_pct")} /></div>
          <div>
            <label className={label}>Carros al mismo tiempo (puestos)</label>
            <div className="flex items-center gap-3">
              <button onClick={() => setBays((b) => Math.max(1, b - 1))} className="h-12 w-12 rounded-full bg-neutral-100 text-[20px] font-semibold" aria-label="Menos puestos">−</button>
              <span className="w-8 text-center font-heading text-[22px] font-bold tabular-nums">{bays}</span>
              <button onClick={() => setBays((b) => Math.min(20, b + 1))} className="h-12 w-12 rounded-full bg-neutral-100 text-[20px] font-semibold" aria-label="Más puestos">+</button>
            </div>
          </div>
          <button onClick={savePay} className="h-12 w-full rounded-full bg-[#141210] text-[15px] font-semibold text-white">Guardar</button>
          <p className="text-[12px] text-neutral-500">Si dejas todas las cuentas vacías, la web reserva sin pedir comprobante.</p>
        </div>

        <h3 className="mb-2 mt-7 text-[13px] font-semibold uppercase tracking-[0.06em] text-neutral-500">Equipo</h3>
        <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.06]">
          {team?.needsSql && <p className="text-[13px] text-amber-800">Primero hay que correr el SQL de seguridad en Supabase.</p>}
          {(team?.members || []).map((m) => (
            <div key={m.email} className="flex items-center justify-between gap-2">
              <span className="truncate text-[15px]">{m.email}</span>
              {m.email !== (team.me || email) && <button onClick={() => removeMember(m.email)} className="text-[13px] font-semibold text-red-600">Quitar</button>}
            </div>
          ))}
          <div className="border-t border-black/[0.06] pt-3">
            <p className="mb-2 text-[14px] font-semibold">Agregar persona</p>
            <input className={`${input} mb-2`} type="email" placeholder="Correo" value={nu.email} onChange={(e) => setNu((x) => ({ ...x, email: e.target.value }))} />
            <input className={`${input} mb-2`} type="text" placeholder="Contraseña (mínimo 8)" value={nu.password} onChange={(e) => setNu((x) => ({ ...x, password: e.target.value }))} />
            <button onClick={addMember} className="h-12 w-full rounded-full border border-black/15 text-[15px] font-semibold">Agregar</button>
          </div>
        </div>

        {msg && <p role="status" className="mt-4 rounded-xl bg-white px-4 py-3 text-[14px] ring-1 ring-black/[0.06]">{msg}</p>}
        <button onClick={() => supabase.auth.signOut()} className="mt-8 block w-full text-center text-[14px] font-semibold text-neutral-500 underline">Cerrar sesión</button>
      </div>
    </div>
  );
}

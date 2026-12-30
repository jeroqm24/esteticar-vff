import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import { parseAgenda, fmtHour } from "../../lib/agenda";
import { api, money, restOf, firstName, isPickup, stageOf, NEXT_STAGE, STAGE, ADDRESS, openWA, norm, last10, prettyPhone, dayLabel, memo } from "./lib";
import { Btn, Icon, Avatar, Sheet, Skeleton, UIProvider, useUI, inputCls } from "./ui";
import Agenda from "./Agenda";
import Pagos from "./Pagos";
import Clientes from "./Clientes";
import Chats from "./Chats";
import Ventas from "./Ventas";
import Ajustes from "./Ajustes";
import { CitaSheet, CitaEditor } from "./CitaSheet";
import { BlockSheet } from "./Bloqueos";
import { createSync, patchAppt } from "./sync";

// Panel de Esteticar. Agenda (día por puestos, semana, lista), Pagos (comprobantes),
// Clientes, Ventas y Ajustes. Celular: barra inferior. Computador: menú lateral.

const NAV = [
  ["agenda", "Agenda", "calendar"],
  ["pagos", "Pagos", "card"],
  ["chats", "Chats", "chat"],
  ["clientes", "Clientes", "users"],
  ["ventas", "Ventas", "chart"],
  ["ajustes", "Ajustes", "gear"],
];

// Celular: cuatro secciones a la mano y el resto en "Más"
const MOBILE_MAIN = NAV.slice(0, 4);
const MOBILE_MORE = NAV.slice(4);
const MORE_TEXT = { ventas: "Ingresos, visitas y de dónde llegan", ajustes: "Horario, cuentas, equipo y mensajes" };

const Page = ({ children }) => <div className="min-h-[100dvh] bg-[#F7F5F0] font-body text-[#2b2723] antialiased">{children}</div>;

export default function Panel() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s || null));
    return () => subscription.unsubscribe();
  }, []);
  if (session === undefined) return <Page><Boot /></Page>;
  return <UIProvider>{session ? <Shell email={session.user?.email} /> : <Login />}</UIProvider>;
}

const Boot = () => (
  <div className="flex min-h-[100dvh] items-center justify-center">
    <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#141210]/10 border-t-[#D4A017]" aria-label="Cargando" />
  </div>
);

function Login() {
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    if (reset) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/admin` });
      setErr(error ? "No pudimos enviar el correo. Revisa la dirección." : "Te enviamos un correo para crear una contraseña nueva.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pwd });
      if (error) setErr("Correo o contraseña incorrectos.");
    }
    setBusy(false);
  };
  return (
    <Page>
      <div className="grid min-h-[100dvh] lg:grid-cols-2">
        <div className="flex items-center justify-center px-5 py-10">
          <form onSubmit={submit} className="w-full max-w-sm space-y-3">
            <img src="/logo.png" alt="Esteticar" className="mb-8 h-11" />
            <h1 className="font-heading text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#141210]">{reset ? "Recuperar acceso" : "Panel del taller"}</h1>
            <p className="!mb-5 text-[15px] text-[#6b645b]">{reset ? "Te enviamos un enlace a tu correo." : "Citas, pagos y clientes en un solo lugar."}</p>
            <input className={inputCls} type="email" autoComplete="email" placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} required />
            {!reset && <input className={inputCls} type="password" autoComplete="current-password" placeholder="Contraseña" value={pwd} onChange={(e) => setPwd(e.target.value)} required />}
            {err && <p role="alert" className="text-[14px] text-[#6b645b]">{err}</p>}
            <Btn v="dark" s="lg" className="w-full" disabled={busy} onClick={submit}>{busy ? "Un momento…" : reset ? "Enviar enlace" : "Entrar"}</Btn>
            <button type="button" onClick={() => { setReset(!reset); setErr(""); }} className="w-full pt-1 text-center text-[14px] font-medium text-[#6b645b] underline-offset-4 hover:underline">{reset ? "Volver a entrar" : "Olvidé mi contraseña"}</button>
            <button type="submit" className="hidden" />
          </form>
        </div>
        <div className="relative hidden overflow-hidden bg-[#141210] lg:block">
          <img src="/despues-1.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#141210] to-transparent p-12">
            <p className="max-w-md font-heading text-[28px] font-extrabold leading-tight text-white">Cada reserva, cada pago y cada carro, a un toque.</p>
          </div>
        </div>
      </div>
    </Page>
  );
}

function Shell({ email }) {
  const ui = useUI();
  const [{ data, err, at: updated }, setState] = useState({ data: null, err: "", at: null });
  const [{ load, change }] = useState(() => createSync(() => api("/api/appointments?action=panel"), (x) => setState((s) => ({ ...s, ...x }))));
  const [tab, setTabState] = useState(() => (NAV.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : "agenda"));
  const [day, setDay] = useState(null);
  const [view, setView] = useState(() => localStorage.getItem("panel-view") || "dia");
  const [openId, setOpenId] = useState(null);
  const [chat, setChat] = useState(null); // { phone, name, appt, from }: chat abierto desde una ficha
  const [editing, setEditing] = useState(null);
  const [hidden, setHidden] = useState(() => new Set());
  const [search, setSearch] = useState(false);
  const [more, setMore] = useState(false);
  const closeMore = useCallback(() => setMore(false), []);
  const [blocking, setBlocking] = useState(null); // { date } | { edit } | { remove, day }
  const closeBlock = useCallback(() => setBlocking(null), []);

  useEffect(() => {
    load();
    const fresh = () => document.visibilityState === "visible" && load();
    const t = setInterval(fresh, 40000);
    document.addEventListener("visibilitychange", fresh); // al volver de WhatsApp, al día de una vez
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", fresh); };
  }, [load]);
  useEffect(() => {
    // Plantillas de WhatsApp: se crean solas en Meta si faltan (una vez por sesión)
    if (sessionStorage.getItem("wa-setup")) return;
    sessionStorage.setItem("wa-setup", "1");
    api("/api/appointments?action=wa-setup", { method: "POST" }).catch(() => {});
  }, []);
  useEffect(() => { if (view !== "bloqueos") localStorage.setItem("panel-view", view); }, [view]);
  useEffect(() => () => { for (const k of Object.keys(memo)) delete memo[k]; }, []);
  const setTab = (t) => { setChat(null); setTabState(t); history.replaceState(null, "", `#${t}`); window.scrollTo({ top: 0, behavior: "instant" }); };

  // Atajos: Ctrl+K buscar · N nueva cita
  useEffect(() => {
    const k = (e) => {
      const typing = /input|textarea|select/i.test(document.activeElement?.tagName || "");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch(true); }
      else if (!typing && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "n" && !editing && !openId && !blocking) { e.preventDefault(); setEditing({}); }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [editing, openId, blocking]);

  const view$ = useMemo(() => data && { ...data, appts: data.appts.filter((a) => !hidden.has(a.id)) }, [data, hidden]);
  const cfg = useMemo(() => parseAgenda(data?.cfg), [data?.cfg]);
  const hide = (id, on) => setHidden((s) => { const n = new Set(s); on ? n.add(id) : n.delete(id); return n; });

  if (!data) {
    return (
      <Page>
        {err ? (
          <div className="mx-auto max-w-md px-5 pt-24 text-center">
            <p className="font-heading text-[20px] font-bold text-[#141210]">No pudimos cargar el panel</p>
            <p className="mt-1 text-[15px] text-[#6b645b]">{err}</p>
            <div className="mt-5 flex justify-center gap-2"><Btn v="dark" onClick={load}><Icon name="refresh" size={16} />Reintentar</Btn><Btn v="soft" onClick={() => supabase.auth.signOut()}>Salir</Btn></div>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-3 px-4 pt-20 lg:pl-[260px]">
            <Skeleton className="h-10 w-56" /><Skeleton className="h-24" /><Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" />
          </div>
        )}
      </Page>
    );
  }

  const today = data.today;
  const curDay = day || today;
  const pending = view$.appts.filter((a) => a.payment_status === "por_revisar").length;
  const openAppt = openId ? view$.appts.find((a) => a.id === openId) : null;

  // Cambia una cita: se ve al instante y se guarda por detrás
  const changeAppt = (id, updates, run) => change(`cita-${id}`, patchAppt(id, updates),
    run || (() => api("/api/appointments", { method: "PATCH", keepalive: true, body: JSON.stringify({ id, updates }) })), { refresh: true });

  const advance = (a) => {
    const from = stageOf(a), to = NEXT_STAGE[from];
    if (!to) return;
    if (to === "entregado" && a.payment_status !== "aprobado" && !a.sale_value) { setOpenId(a.id); return; }
    changeAppt(a.id, { stage: to }).catch((e) => ui.toast(`No se guardó el cambio de ${firstName(a.client_name) || "la cita"}: ${e.message}`, { tone: "error" }));
    ui.toast(`${firstName(a.client_name) || "Cita"}: ${STAGE[to].label.toLowerCase()}`, { undo: () => changeAppt(a.id, { stage: a.stage || null }) });
    if (to === "listo" && a.client_phone) {
      const back = isPickup(a) && a.address ? "Te lo llevamos a la dirección que nos diste." : `Puedes pasar por él a ${ADDRESS}.`;
      const r = a.payment_status === "aprobado" ? restOf(a) : null;
      const rest = r === null ? "" : r > 0 ? ` Queda pendiente ${money(r)}.` : " Ya está pago en su totalidad.";
      openWA(a.client_phone, `Hola ${firstName(a.client_name)}, tu vehículo ya está listo. ${back}${rest}`);
    }
  };

  const newAppt = (pre = {}) => setEditing({ ...pre, iso: pre.date || curDay, hour: pre.hour ?? 9 });
  const badge = { pagos: pending };
  // El botón WhatsApp de una ficha abre el chat del panel; "Volver" regresa a donde estaba
  const openChat = (c) => { setOpenId(null); setTab("chats"); setChat({ ...c, from: tab }); };
  const backFromChat = () => { const { from, appt } = chat; setTab(from); if (appt) setOpenId(appt.id); };
  const seeBlocks = () => { setBlocking(null); setView("bloqueos"); setTab("agenda"); };

  return (
    <Page>
      {/* Menú lateral (computador) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-[#141210]/[0.07] bg-[#F2EFE9] px-4 py-6 lg:flex">
        <img src="/logo.png" alt="Esteticar" className="mb-8 h-9 self-start" />
        <Btn v="dark" className="mb-3 w-full" onClick={() => newAppt()}><Icon name="plus" size={17} />Nueva cita</Btn>
        <button onClick={() => setSearch(true)} className="mb-6 flex h-10 items-center gap-2 rounded-full bg-white px-3.5 text-[14px] text-[#8a8278] ring-1 ring-[#141210]/[0.07] hover:ring-[#141210]/20">
          <Icon name="search" size={16} />Buscar<kbd className="ml-auto rounded-md bg-[#F7F5F0] px-1.5 text-[11px] font-semibold">Ctrl K</kbd>
        </button>
        <nav className="space-y-0.5" aria-label="Secciones">
          {NAV.map(([k, label, icon]) => (
            <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${tab === k ? "bg-white text-[#141210] shadow-sm ring-1 ring-[#141210]/[0.06]" : "text-[#6b645b] hover:bg-white/60 hover:text-[#141210]"}`}>
              <Icon name={icon} size={19} className={tab === k ? "text-[#8a650a]" : ""} />{label}
              {badge[k] > 0 && <span className="ml-auto rounded-full bg-[#D4A017] px-2 text-[12px] font-bold text-[#141210]">{badge[k]}</span>}
            </button>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2.5 rounded-2xl bg-white/70 p-2.5">
          <Avatar name={email} size={32} />
          <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold text-[#141210]">{email}</span><span className="text-[11px] text-[#8a8278]">Actualizado {updated?.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}</span></span>
        </div>
      </aside>

      {/* Barra superior (celular) */}
      <header className="sticky top-0 z-30 border-b border-[#141210]/[0.07] bg-[#F7F5F0] pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex h-14 items-center gap-2 px-4">
          <img src="/logo.png" alt="Esteticar" className="h-7" />
          <div className="ml-auto flex gap-2">
            <Btn v="white" s="icon" onClick={() => setSearch(true)} aria-label="Buscar"><Icon name="search" size={19} /></Btn>
            <Btn v="dark" className="!h-10" onClick={() => newAppt()}><Icon name="plus" size={17} />Cita</Btn>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 pb-28 pt-4 sm:px-6 lg:ml-[240px] lg:px-10 lg:pb-14 lg:pt-8">
        {err && <p className="mb-4 flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-2.5 text-[14px] text-amber-800"><Icon name="alert" size={16} />Sin conexión. Mostrando lo último que cargó.</p>}
        {pending > 0 && tab === "agenda" && (
          <button onClick={() => setTab("pagos")} className="mb-4 flex h-12 w-full items-center gap-3 rounded-2xl bg-[#FBF3DC] pl-2.5 pr-3 text-left ring-1 ring-inset ring-[#D4A017]/40 active:scale-[0.99] lg:hidden">
            <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-[#D4A017] px-1.5 text-[14px] font-bold tabular-nums text-[#141210]">{pending}</span>
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#141210]">{pending === 1 ? "Comprobante por revisar" : "Comprobantes por revisar"}</span>
            <span className="flex shrink-0 items-center gap-0.5 text-[14px] font-semibold text-[#7a5800]">Revisar<Icon name="right" size={16} /></span>
          </button>
        )}
        {pending > 0 && tab !== "pagos" && (
          <button onClick={() => setTab("pagos")} className="mb-5 hidden w-full items-center gap-3 rounded-[20px] bg-[#141210] p-3.5 pl-4 text-left lg:flex text-white shadow-[0_14px_30px_-16px_rgba(20,18,16,0.6)]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#D4A017] font-heading text-[18px] font-extrabold text-[#141210]">{pending}</span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{pending === 1 ? "Un comprobante necesita tu revisión" : `${pending} comprobantes necesitan tu revisión`}</span><span className="block text-[13px] text-white/80">La app no pudo verificarlos sola</span></span>
            <Icon name="right" size={20} className="text-[#D4A017]" />
          </button>
        )}

        {tab === "agenda" && <Agenda data={view$} cfg={cfg} today={today} day={curDay} setDay={setDay} view={view} setView={setView} onOpen={(a) => setOpenId(a.id)} onNew={newAppt} onAdvance={advance} onBlock={setBlocking} />}
        {tab === "pagos" && <Pagos data={view$} today={today} onOpen={(a) => setOpenId(a.id)} reload={load} />}
        {tab === "chats" && <Chats key={chat?.phone || "chats"} data={view$} start={chat} onBack={chat && chat.from !== "chats" ? backFromChat : null} onOpen={(a) => setOpenId(a.id)} />}
        {tab === "clientes" && <Clientes data={view$} onChat={openChat} onOpen={(a) => setOpenId(a.id)} onNew={(pre) => setEditing({ ...pre, iso: curDay, hour: 9 })} reload={load} />}
        {tab === "ventas" && <Ventas data={view$} today={today} onOpen={(a) => setOpenId(a.id)} />}
        {tab === "ajustes" && <Ajustes data={view$} cfg={cfg} email={email} reload={load} onSeeBlocks={seeBlocks} />}
      </main>

      {/* Barra inferior (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#141210]/[0.08] bg-[#F7F5F0] pb-[max(6px,env(safe-area-inset-bottom))] pt-1 lg:hidden" aria-label="Secciones">
        <div className="grid grid-cols-5">
          {MOBILE_MAIN.map(([k, label, icon]) => (
            <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${tab === k ? "text-[#141210]" : "text-[#756d63]"}`}>
              <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${tab === k ? "bg-[#D4A017]/20" : ""}`}><Icon name={icon} size={21} /></span>
              {label}
              {badge[k] > 0 && <span className="absolute left-[calc(50%+6px)] top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#D4A017] px-1 text-[11px] font-bold text-[#141210] ring-2 ring-[#F7F5F0]">{badge[k]}</span>}
            </button>
          ))}
          {(() => {
            const on = MOBILE_MORE.some(([k]) => k === tab);
            return (
              <button onClick={() => setMore(true)} aria-haspopup="dialog" aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${on ? "text-[#141210]" : "text-[#756d63]"}`}>
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${on ? "bg-[#D4A017]/20" : ""}`}><Icon name="more" size={21} strokeWidth={2.4} /></span>
                Más
              </button>
            );
          })()}
        </div>
      </nav>
      <Sheet open={more} onClose={closeMore} title="Más">
        <ul className="divide-y divide-[#141210]/[0.06] overflow-hidden rounded-[20px] bg-white ring-1 ring-[#141210]/[0.07]">
          {MOBILE_MORE.map(([k, label, icon]) => (
            <li key={k}>
              <button onClick={() => { setMore(false); setTab(k); }} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left active:bg-[#F7F5F0]">
                <Icon name={icon} size={22} className="text-[#141210]" />
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold text-[#141210]">{label}</span><span className="block text-[13px] text-[#6b645b]">{MORE_TEXT[k]}</span></span>
                <Icon name="right" size={18} className="text-[#b3aca2]" />
              </button>
            </li>
          ))}
          <li>
            <button onClick={() => { setMore(false); seeBlocks(); }} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left active:bg-[#F7F5F0]">
              <Icon name="lock" size={22} className="text-[#141210]" />
              <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold text-[#141210]">Bloqueos</span><span className="block text-[13px] text-[#6b645b]">Cerrar días u horas, y ver lo que está cerrado</span></span>
              <Icon name="right" size={18} className="text-[#b3aca2]" />
            </button>
          </li>
        </ul>
        <p className="mt-4 truncate text-center text-[13px] text-[#8a8278]">{email}</p>
      </Sheet>

      {openAppt && !editing && (
        <CitaSheet key={openAppt.id} appt={openAppt} data={view$} today={today} hide={hide}
          onClose={() => setOpenId(null)} onChanged={load} changeAppt={changeAppt} onChat={openChat} onOpen={(a) => setOpenId(a.id)}
          onEdit={(a) => setEditing(a)} />
      )}
      {editing && (
        <CitaEditor appt={editing.id ? editing : { ...editing, id: undefined }} data={view$} cfg={cfg} today={today}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      )}
      {blocking && <BlockSheet pre={blocking} onSeeAll={seeBlocks} data={view$} cfg={cfg} today={today} onClose={closeBlock} change={change} onOpen={(a) => setOpenId(a.id)} />}
      {search && <Search data={view$} today={today} onClose={() => setSearch(false)} onOpen={(a) => { setSearch(false); setOpenId(a.id); }} onNew={() => { setSearch(false); newAppt(); }} />}
    </Page>
  );
}

// ─── Buscador rápido (Ctrl+K) ───────────────────────────────────────────────
function Search({ data, today, onClose, onOpen, onNew }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const res = useMemo(() => {
    const n = norm(q.trim()), d = q.replace(/\D/g, "");
    if (!n) return data.appts.filter((a) => a.iso === today && !a.cancelled).slice(0, 8);
    return data.appts
      .filter((a) => norm(`${a.client_name} ${a.service} ${a.placa} ${a.confirmation_code}`).includes(n) || (d.length >= 3 && last10(a.client_phone).includes(d)))
      .sort((a, b) => Math.abs(Date.parse(a.iso) - Date.parse(today)) - Math.abs(Date.parse(b.iso) - Date.parse(today)))
      .slice(0, 12);
  }, [q, data.appts, today]);
  const key = (e) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, res.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
    else if (e.key === "Enter" && res[i]) onOpen(res[i]);
  };
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-[#141210]/45 px-3 pt-3 md:backdrop-blur-[3px] sm:pt-[9vh]" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xl overflow-hidden rounded-[26px] bg-white shadow-[0_40px_90px_-30px_rgba(20,14,6,0.6),0_0_0_1px_rgba(20,18,16,0.06)] animate-[sheetUp_.18s_ease-out]" role="dialog" aria-label="Buscar">
        <div className="p-2.5 pb-0">
          <label className="flex h-14 items-center gap-3 rounded-[18px] bg-[#F7F5F0] pl-4 pr-2 ring-1 ring-transparent transition focus-within:bg-white focus-within:ring-[#D4A017]/50">
            <Icon name="search" size={20} className="shrink-0 text-[#141210]" />
            <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} onKeyDown={key} style={{ boxShadow: "none" }}
              placeholder="Nombre, placa o celular" className="h-full min-w-0 flex-1 border-0 bg-transparent text-[16px] font-medium text-[#141210] outline-none placeholder:font-normal placeholder:text-[#8a8278]" />
            {q ? (
              <button onClick={() => { setQ(""); setI(0); ref.current?.focus(); }} aria-label="Borrar búsqueda" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#141210]/[0.07] text-[#141210]"><Icon name="x" size={15} /></button>
            ) : (
              <button onClick={onClose} className="h-8 shrink-0 rounded-full px-3 text-[13px] font-semibold text-[#6b645b] hover:bg-[#141210]/[0.05]">Cerrar</button>
            )}
          </label>
        </div>
        <ul className="max-h-[55vh] overflow-y-auto p-2.5">
          {!q && <li className="flex items-baseline justify-between px-2 pb-1.5 pt-1.5 text-[13px] font-semibold text-[#141210]">Citas de hoy <span className="text-[12px] font-medium tabular-nums text-[#8a8278]">{res.length || ""}</span></li>}
          {res.map((a, k) => (
            <li key={a.id}>
              <button onMouseEnter={() => setI(k)} onClick={() => onOpen(a)} className={`flex w-full items-center gap-3 rounded-[16px] px-2.5 py-2.5 text-left transition-colors ${k === i ? "bg-[#F7F5F0]" : ""}`}>
                <Avatar name={a.client_name} size={38} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-[#141210]">{a.client_name || "Cliente"}</span><span className="block truncate text-[13px] text-[#6b645b]">{a.service} · {prettyPhone(a.client_phone)}</span></span>
                <span className="shrink-0 text-right"><span className="block text-[14px] font-semibold tabular-nums text-[#141210]">{fmtHour(a.hour ?? 8)}</span><span className="block text-[12px] text-[#8a8278]">{dayLabel(a.iso, today)}</span></span>
              </button>
            </li>
          ))}
          {!q && !res.length && (
            <li className="flex items-center gap-3 rounded-[16px] px-2.5 py-3 text-[14px] text-[#6b645b]">
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-[#F7F5F0] text-[#8a8278]"><Icon name="calendar" size={18} /></span>
              Hoy no hay citas todavía.
            </li>
          )}
          {q && !res.length && (
            <li className="px-3 py-7 text-center"><p className="text-[15px] font-semibold text-[#141210]">Sin resultados para “{q}”</p><p className="mt-1 text-[13px] text-[#8a8278]">Prueba con la placa o los últimos 4 números del celular.</p></li>
          )}
          <li className="mt-1.5 border-t border-[#141210]/[0.06] pt-1.5">
            <button onClick={onNew} className="flex w-full items-center gap-3 rounded-[16px] px-2.5 py-2.5 text-left transition-colors hover:bg-[#F7F5F0] active:scale-[0.99]">
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-[#141210] text-[#D4A017]"><Icon name="plus" size={18} /></span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-[#141210]">Nueva cita</span><span className="block text-[13px] text-[#6b645b]">Agendar a un cliente</span></span>
              <kbd className="hidden rounded-md bg-[#F7F5F0] px-1.5 py-0.5 font-body text-[11px] font-semibold text-[#8a8278] lg:inline">N</kbd>
            </button>
          </li>
        </ul>
        <div className="hidden items-center gap-4 border-t border-[#141210]/[0.06] bg-[#FBFAF7] px-5 py-2.5 text-[12px] text-[#8a8278] lg:flex">
          <span><kbd className="rounded bg-white px-1 font-body ring-1 ring-[#141210]/10">↑</kbd> <kbd className="rounded bg-white px-1 font-body ring-1 ring-[#141210]/10">↓</kbd> moverte</span>
          <span><kbd className="rounded bg-white px-1 font-body ring-1 ring-[#141210]/10">Enter</kbd> abrir</span>
          <span><kbd className="rounded bg-white px-1 font-body ring-1 ring-[#141210]/10">Esc</kbd> cerrar</span>
        </div>
      </div>
    </div>
  );
}

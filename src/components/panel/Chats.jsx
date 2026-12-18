import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, last10, prettyPhone, firstName } from "./lib";
import { Avatar, Btn, Card, Icon, Skeleton, inputCls, useUI } from "./ui";

// Conversaciones de WhatsApp: todo lo que hablaron el cliente, los mensajes automáticos y el equipo.
// Quien escribe sin reserva recibe solo el enlace para reservar en la página. Los clientes con reserva web llegan aquí (y por Telegram) para responderles.

// Lo que el bot escribe para el sistema (etiquetas internas) no se muestra
const clean = (t) => String(t || "")
  .replace(/__BOOKING_CONFIRMED__[\s\S]*?__END_BOOKING__/g, "")
  .replace(/__CANCEL_BOOKING__/g, "")
  .split("\n").filter((l) => !/_{0,3}(LEAD_TYPE|LEAD_STATUS|ESCALATE|NAME|EMAIL|OBJECTION|BIRTHDAY)_{0,3}\s*:/i.test(l)).join("\n")
  .replace(/\n{3,}/g, "\n\n").trim();

const when = (ts) => {
  if (!ts) return "";
  const d = new Date(ts), now = new Date();
  const time = d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });
  const sameDay = d.toLocaleDateString("es-CO", { timeZone: "America/Bogota" }) === now.toLocaleDateString("es-CO", { timeZone: "America/Bogota" });
  return sameDay ? time : `${d.toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" })}, ${time}`;
};

const WHO = {
  user: null,
  assistant: { label: "Mensaje automático", cls: "bg-white text-[#141210] ring-1 ring-[#141210]/[0.07]" },
  admin: { label: "Tú", cls: "bg-[#FBEFC9] text-[#141210] ring-1 ring-[#D4A017]/25" },
};

export default function Chats({ data, onOpen }) {
  const ui = useUI();
  const [list, setList] = useState(null);
  const [sel, setSel] = useState(() => new URLSearchParams(window.location.search).get("conv"));
  const [q, setQ] = useState("");
  const [onlyWeb, setOnlyWeb] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef(null);

  const load = () => api("/api/conversations").then(setList).catch(() => setList((l) => l || []));
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);

  // Reserva web vigente por celular (la misma regla del bot: sin cancelar y sin entregar)
  const webByPhone = useMemo(() => {
    const m = new Map();
    for (const a of data?.appts || []) {
      if (String(a.channel || "").toLowerCase() !== "web" || a.cancelled || a.stage === "entregado") continue;
      const k = last10(a.client_phone);
      if (k.length === 10 && !m.has(k)) m.set(k, a);
    }
    return m;
  }, [data]);

  const rows = useMemo(() => (list || [])
    .filter((c) => !String(c.phone).startsWith("web_") && Array.isArray(c.history) && c.history.some((m) => m.role === "user"))
    .map((c) => {
      const msgs = c.history.filter((m) => ["user", "assistant", "admin"].includes(m.role) && clean(m.content));
      const lastMsg = msgs[msgs.length - 1];
      return { ...c, msgs, lastMsg, web: webByPhone.get(last10(c.phone)) || null, waiting: lastMsg?.role === "user" || lastMsg?.type === "web_ack" };
    })
    .filter((c) => (!onlyWeb || c.web) && (!q || `${c.client_name || ""} ${c.phone}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (b.web && b.waiting ? 1 : 0) - (a.web && a.waiting ? 1 : 0) || String(b.updated_at).localeCompare(String(a.updated_at))),
  [list, webByPhone, q, onlyWeb]);

  const cur = rows.find((c) => c.phone === sel) || null;
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [sel, cur?.msgs?.length]);

  const send = async () => {
    const t = text.trim();
    if (!t || !cur) return;
    setBusy(true);
    try {
      const r = await api("/api/conversations", { method: "POST", body: JSON.stringify({ phone: cur.phone, text: t }) });
      setText("");
      if (r.sent) ui.toast("Mensaje enviado");
      else ui.toast("Quedó guardado, pero WhatsApp no lo entregó: si el cliente no ha escrito en las últimas 24 h, escríbele desde tu WhatsApp.", { tone: "error" });
      load();
    } catch (e) { ui.toast(e.message, { tone: "error" }); }
    setBusy(false);
  };

  const togglePause = async () => {
    try {
      await api("/api/conversations", { method: "PATCH", body: JSON.stringify({ phone: cur.phone, updates: { bot_paused: !cur.bot_paused } }) });
      ui.toast(cur.bot_paused ? "Este chat vuelve a recibir el enlace automático" : "Este chat ya no recibe el mensaje automático");
      load();
    } catch (e) { ui.toast(e.message, { tone: "error" }); }
  };

  const pendingWeb = rows.filter((c) => c.web && c.waiting).length;

  return (
    <div>
      <div className="mb-5">
        <h1 className="font-heading text-[28px] font-extrabold tracking-[-0.03em] text-[#141210] sm:text-[34px]">Chats</h1>
        <p className="text-[14px] text-[#6b645b]">Todo lo que se habló por WhatsApp, Instagram y Facebook. A quien escribe le llega automáticamente el enlace para reservar en la página. A quien ya reservó le respondes tú desde aquí.</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Lista */}
        <Card className={`p-3 ${sel ? "hidden lg:block" : ""}`}>
          <div className="relative">
            <Icon name="search" size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8a8278]" />
            <input className={`${inputCls} pl-10`} placeholder="Buscar por nombre o celular" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="mt-2 flex gap-1.5">
            <button onClick={() => setOnlyWeb(false)} className={`h-9 rounded-full px-3.5 text-[13px] font-semibold ${!onlyWeb ? "bg-[#141210] text-white" : "bg-[#141210]/[0.06] text-[#4a443d]"}`}>Todos</button>
            <button onClick={() => setOnlyWeb(true)} className={`h-9 rounded-full px-3.5 text-[13px] font-semibold ${onlyWeb ? "bg-[#141210] text-white" : "bg-[#141210]/[0.06] text-[#4a443d]"}`}>
              Con reserva web{pendingWeb > 0 && <span className="ml-1.5 rounded-full bg-[#D4A017] px-1.5 text-[11px] text-[#141210]">{pendingWeb}</span>}
            </button>
          </div>
          {!list ? <Skeleton className="mt-3 h-40" /> : rows.length === 0 ? (
            <p className="py-10 text-center text-[14px] text-[#8a8278]">No hay conversaciones{q || onlyWeb ? " con ese filtro" : ""}.</p>
          ) : (
            <ul className="mt-2 max-h-[70dvh] space-y-1 overflow-y-auto">
              {rows.map((c) => (
                <li key={c.phone}>
                  <button onClick={() => setSel(c.phone)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition ${sel === c.phone ? "bg-[#F7F5F0] ring-1 ring-[#141210]/[0.07]" : "hover:bg-[#F7F5F0]"}`}>
                    <Avatar name={c.client_name || c.phone} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold text-[#141210]">{c.client_name || prettyPhone(c.phone)}</span>
                        <span className="shrink-0 text-[11px] text-[#8a8278]">{when(c.lastMsg?.timestamp || c.updated_at)}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5">
                        {c.web && <span className="shrink-0 rounded-[6px] bg-[#FBEFC9] px-1.5 py-0.5 text-[11px] font-bold text-[#6f5005]">Reserva web</span>}
                        <span className={`truncate text-[13px] ${c.web && c.waiting ? "font-semibold text-[#141210]" : "text-[#6b645b]"}`}>
                          {c.lastMsg ? `${c.lastMsg.role === "admin" ? "Tú: " : c.lastMsg.role === "assistant" ? "Auto: " : ""}${clean(c.lastMsg.content).slice(0, 80)}` : ""}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Conversación */}
        {cur ? (
          <Card className="flex min-h-[60dvh] flex-col p-0">
            <div className="flex items-center gap-3 border-b border-[#141210]/[0.06] p-3">
              <button onClick={() => setSel(null)} aria-label="Volver" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#141210]/[0.06] lg:hidden"><Icon name="left" size={20} /></button>
              <Avatar name={cur.client_name || cur.phone} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-[#141210]">{cur.client_name || prettyPhone(cur.phone)}</p>
                <p className="truncate text-[12px] text-[#6b645b]">{prettyPhone(cur.phone)}{cur.web ? ` · Reserva ${cur.web.confirmation_code || ""}: ${cur.web.service || ""}` : ""}</p>
              </div>
              {cur.web && onOpen && <Btn v="soft" s="sm" onClick={() => onOpen(cur.web)}>Ver cita</Btn>}
            </div>

            {cur.web ? (
              <p className="mx-3 mt-3 rounded-xl bg-[#EFF8F2] px-3 py-2 text-[13px] text-[#17603a]">Ya reservó por la página: no recibe mensajes automáticos. Contéstale tú aquí (por ejemplo, si quiere cambiar el horario, muévelo en la Agenda y avísale).</p>
            ) : (
              <div className="mx-3 mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#F7F5F0] px-3 py-2">
                <p className="text-[13px] text-[#4a443d]">{cur.bot_paused ? "El mensaje automático está apagado en este chat." : "Si escribe, recibe el enlace para reservar (máximo una vez cada 6 horas)."}</p>
                <Btn v="white" s="sm" onClick={togglePause}>{cur.bot_paused ? "Encender automático" : "Apagar automático"}</Btn>
              </div>
            )}

            <div className="flex-1 space-y-2 overflow-y-auto p-3" style={{ maxHeight: "58dvh" }}>
              {(cur.msgs || []).map((m, i) => {
                const who = WHO[m.role];
                return (
                  <div key={i} className={`flex ${who ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 ${who ? who.cls : "bg-[#141210] text-white"}`}>
                      {who && <p className="mb-0.5 text-[11px] font-semibold text-[#8a650a]">{who.label}</p>}
                      <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">{clean(m.content)}</p>
                      <p className={`mt-0.5 text-right text-[11px] ${who ? "text-[#8a8278]" : "text-white/55"}`}>{when(m.timestamp)}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={end} />
            </div>

            <div className="flex items-end gap-2 border-t border-[#141210]/[0.06] p-3">
              <textarea rows={2} className={`${inputCls} min-h-[52px] resize-none py-3`} placeholder={`Escríbele a ${firstName(cur.client_name) || "este cliente"}`}
                value={text} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <Btn v="dark" disabled={busy || !text.trim()} onClick={send}>{busy ? "Enviando…" : "Enviar"}</Btn>
            </div>
          </Card>
        ) : (
          <Card className="hidden items-center justify-center p-10 text-center lg:flex">
            <div>
              <Icon name="chat" size={30} className="mx-auto text-[#8a8278]" />
              <p className="mt-2 text-[14px] text-[#6b645b]">Elige un chat para ver la conversación.</p>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

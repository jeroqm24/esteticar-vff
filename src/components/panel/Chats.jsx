import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, last10, prettyPhone, firstName, memo, waPhone, openWA } from "./lib";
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

// El chat de un celular: el mismo número exacto o, si está guardado sin el 57, por los 10 dígitos
export const findChat = (list, phone) => list.find((c) => c.phone === phone)
  || (/^\d{10,}$/.test(phone || "") ? list.find((c) => /^\d+$/.test(c.phone) && last10(c.phone) === last10(phone)) : null) || null;

// WhatsApp solo entrega lo que se escribe desde aquí si el cliente escribió en las últimas 24 horas
export const outOfWindow = (c, now = Date.now()) => {
  if (!/^\d+$/.test(c?.phone || "")) return false;
  const last = (c.history || []).filter((m) => m.role === "user").pop();
  return !last || (!!last.timestamp && now - Date.parse(last.timestamp) > 24 * 3600e3);
};

// start: { phone, name, appt } cuando se llega desde la ficha de una cita o de un cliente. onBack: volver a esa ficha.
export default function Chats({ data, onOpen, start, onBack }) {
  const ui = useUI();
  const [list, setList] = useState(() => memo.chats || null);
  const [sel, setSel] = useState(() => (start ? waPhone(start.phone) : new URLSearchParams(window.location.search).get("conv")));
  const [q, setQ] = useState("");
  const [onlyWeb, setOnlyWeb] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef(null);

  const load = () => api("/api/conversations").then((l) => setList((memo.chats = l))).catch(() => setList((l) => l || []));
  // Con un chat abierto se actualiza más seguido; con la pantalla apagada no gasta datos
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), sel ? 10000 : 20000);
    return () => clearInterval(t);
  }, [sel]);
  // Celular: el chat ocupa toda la pantalla y la lista de atrás se queda quieta
  useEffect(() => {
    if (!sel || !window.matchMedia("(max-width: 1023px)").matches) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [sel]);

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

  const all = useMemo(() => (list || [])
    .filter((c) => !String(c.phone).startsWith("web_") && Array.isArray(c.history))
    .map((c) => {
      const msgs = c.history.filter((m) => ["user", "assistant", "admin"].includes(m.role) && clean(m.content));
      const lastMsg = msgs[msgs.length - 1];
      return { ...c, msgs, lastMsg, web: webByPhone.get(last10(c.phone)) || null, waiting: lastMsg?.role === "user" || lastMsg?.type === "web_ack" };
    })
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))), [list, webByPhone]);

  const rows = useMemo(() => all
    .filter((c) => c.history.some((m) => m.role === "user") && (!onlyWeb || c.web) && (!q || `${c.client_name || ""} ${c.phone}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (b.web && b.waiting ? 1 : 0) - (a.web && a.waiting ? 1 : 0) || String(b.updated_at).localeCompare(String(a.updated_at))),
  [all, q, onlyWeb]);

  // Si el cliente nunca ha escrito, su chat se abre igual, vacío
  const cur = !sel ? null : findChat(all, sel)
    || (start && sel === waPhone(start.phone) ? { phone: sel, client_name: start.name, history: [], msgs: [], web: webByPhone.get(last10(sel)) || null } : null);
  const appt = cur && start?.appt && last10(start.phone) === last10(cur.phone) ? start.appt : cur?.web;
  const cold = !!list && !!cur && outOfWindow(cur);
  const pick = (phone) => { setSel(phone); setText(""); }; // lo escrito para uno no se le va a otro
  const back = () => (onBack && cur && last10(start?.phone) === last10(cur.phone) ? onBack() : pick(null));
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [sel, cur?.msgs?.length]);

  const send = async () => {
    const t = text.trim();
    if (!t || !cur) return;
    setBusy(true);
    setText("");
    // El mensaje aparece de una vez, sin esperar al servidor
    const phone = cur.phone, mine = { role: "admin", content: t, timestamp: new Date().toISOString(), sending: true };
    setList((l) => ((l || []).some((c) => c.phone === phone)
      ? l.map((c) => (c.phone === phone ? { ...c, history: [...(c.history || []), mine] } : c))
      : [{ phone, client_name: cur.client_name, updated_at: mine.timestamp, history: [mine] }, ...(l || [])]));
    try {
      const r = await api("/api/conversations", { method: "POST", body: JSON.stringify({ phone, text: t }) });
      if (r.sent) ui.toast("Mensaje enviado");
      else ui.toast("No se entregó: WhatsApp solo deja responder desde aquí si el cliente escribió en las últimas 24 horas.", { tone: "error" });
      await load();
    } catch (e) {
      setList((l) => (l || []).map((c) => (c.phone === phone ? { ...c, history: c.history.filter((m) => m !== mine) } : c)));
      setText((x) => x || t); // no se pierde lo que escribiste
      ui.toast(e.message, { tone: "error" });
    }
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
      <div className="mb-4 lg:mb-5">
        <h1 className="font-heading text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210] sm:text-[34px]">Chats</h1>
        <p className="hidden text-[14px] text-[#6b645b] lg:block">Todo lo que se habló por WhatsApp, Instagram y Facebook. A quien escribe le llega automáticamente el enlace para reservar en la página. A quien ya reservó le respondes tú desde aquí.</p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Lista */}
        <Card className="max-lg:!bg-transparent max-lg:!shadow-none max-lg:!ring-0 lg:p-3">
          <div className="relative">
            <Icon name="search" size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8a8278]" />
            <input className={`${inputCls} pl-10`} placeholder="Buscar por nombre o celular" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="mt-3 flex gap-2 lg:mt-2 lg:gap-1.5">
            <button onClick={() => setOnlyWeb(false)} className={`h-10 rounded-full px-4 text-[14px] font-semibold lg:h-9 lg:text-[13px] ${!onlyWeb ? "bg-[#141210] text-white" : "bg-white text-[#4a443d] ring-1 ring-inset ring-[#141210]/10"}`}>Todos</button>
            <button onClick={() => setOnlyWeb(true)} className={`h-10 rounded-full px-4 text-[14px] font-semibold lg:h-9 lg:text-[13px] ${onlyWeb ? "bg-[#141210] text-white" : "bg-white text-[#4a443d] ring-1 ring-inset ring-[#141210]/10"}`}>
              Con reserva web{pendingWeb > 0 && <span className="ml-1.5 rounded-full bg-[#D4A017] px-1.5 text-[11px] text-[#141210]">{pendingWeb}</span>}
            </button>
          </div>
          {!list ? <Skeleton className="mt-3 h-40" /> : rows.length === 0 ? (
            <p className="py-10 text-center text-[14px] text-[#8a8278]">No hay conversaciones{q || onlyWeb ? " con ese filtro" : ""}.</p>
          ) : (
            <ul className="mt-3 max-lg:divide-y max-lg:divide-[#141210]/[0.06] max-lg:overflow-hidden max-lg:rounded-[20px] max-lg:bg-white max-lg:ring-1 max-lg:ring-[#141210]/[0.07] lg:mt-2 lg:max-h-[max(300px,calc(100dvh-412px))] lg:space-y-1 lg:overflow-y-auto">
              {rows.map((c) => (
                <li key={c.phone}>
                  <button onClick={() => pick(c.phone)}
                    className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition lg:rounded-2xl lg:px-2.5 lg:py-2.5 ${cur?.phone === c.phone ? "bg-[#F7F5F0] ring-1 ring-[#141210]/[0.07]" : "hover:bg-[#F7F5F0]"}`}>
                    <Avatar name={c.client_name || c.phone} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[15px] font-semibold text-[#141210]">{c.client_name || prettyPhone(c.phone)}</span>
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
          <Card className="flex flex-col p-0 max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:h-[100dvh] max-lg:!rounded-none max-lg:!bg-[#F7F5F0] max-lg:!ring-0 lg:h-[max(440px,calc(100dvh-272px))]">
            <div className="flex items-center gap-2.5 border-b border-[#141210]/[0.08] bg-white px-2 pb-2.5 pt-[max(10px,env(safe-area-inset-top))] lg:gap-3 lg:rounded-t-[20px] lg:p-3">
              <button onClick={back} aria-label="Volver" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#141210]/[0.06] lg:hidden"><Icon name="left" size={20} /></button>
              <Avatar name={cur.client_name || cur.phone} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-[#141210]">{cur.client_name || prettyPhone(cur.phone)}</p>
                <p className="truncate text-[13px] text-[#6b645b]">{appt?.service || prettyPhone(cur.phone)}</p>
              </div>
              {appt && onOpen && <Btn v="soft" s="sm" onClick={() => onOpen(appt)}>Ver cita</Btn>}
            </div>

            {cur.web ? (
              <p className="bg-[#EFF8F2] px-4 py-2 text-[13px] text-[#17603a] lg:mx-3 lg:mt-3 lg:rounded-xl lg:px-3">Ya reservó por la página. Contéstale tú: no recibe mensajes automáticos.</p>
            ) : cur.history.length > 0 && (
              <div className="flex items-center justify-between gap-3 bg-[#EFEBE3] px-4 py-2 lg:mx-3 lg:mt-3 lg:rounded-xl lg:bg-[#F7F5F0] lg:px-3">
                <p className="text-[13px] text-[#4a443d]">{cur.bot_paused ? "Mensaje automático apagado" : "Recibe el enlace para reservar"}</p>
                <Btn v="white" s="sm" onClick={togglePause}>{cur.bot_paused ? "Encender" : "Apagar"}</Btn>
              </div>
            )}

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3">
              {!list && <Skeleton className="h-24" />}
              {list && !cur.msgs?.length && <p className="px-6 py-12 text-center text-[15px] leading-relaxed text-[#6b645b]">{firstName(cur.client_name) || "Este cliente"} todavía no ha escrito por WhatsApp. Cuando escriba, lo verás aquí.</p>}
              {(cur.msgs || []).map((m, i) => {
                const who = WHO[m.role];
                return (
                  <div key={i} className={`flex ${who ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 ${who ? who.cls : "bg-[#141210] text-white"}`}>
                      {who && <p className="mb-0.5 text-[11px] font-semibold text-[#8a650a]">{who.label}</p>}
                      <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed lg:text-[14px]">{clean(m.content)}</p>
                      <p className={`mt-0.5 text-right text-[11px] ${who ? "text-[#8a8278]" : "text-white/55"}`}>{m.sending ? "Enviando…" : when(m.timestamp)}{m.failed && <span className="font-semibold text-red-700"> · No se entregó</span>}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={end} />
            </div>

            {cold && (
              <div className="flex items-center justify-between gap-3 border-t border-[#D4A017]/25 bg-[#FBF3DC] px-4 py-2.5">
                <p className="text-[13px] leading-snug text-[#5c4304]">No ha escrito en las últimas 24 horas. WhatsApp no entrega lo que envíes desde aquí.</p>
                <Btn v="white" s="sm" className="shrink-0" onClick={() => openWA(cur.phone, text.trim())}>Usar mi WhatsApp</Btn>
              </div>
            )}
            <div className="flex items-end gap-2 border-t border-[#141210]/[0.08] bg-white px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 lg:rounded-b-[20px] lg:p-3">
              <textarea rows={1} aria-label="Mensaje" className={`${inputCls} !h-auto min-h-[48px] resize-none !rounded-[24px] px-4 py-[11px] [field-sizing:content] max-h-[132px]`} placeholder={`Escríbele a ${firstName(cur.client_name) || "este cliente"}`}
                value={text} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !window.matchMedia("(pointer: coarse)").matches) { e.preventDefault(); send(); } }} />
              <Btn v="dark" className="!h-12 !w-12 !px-0" disabled={busy || !text.trim()} onClick={send} aria-label={busy ? "Enviando" : "Enviar"}><Icon name="send" size={20} /></Btn>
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

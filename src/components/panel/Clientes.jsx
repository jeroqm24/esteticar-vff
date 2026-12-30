import React, { useEffect, useMemo, useState } from "react";
import { fmtDate } from "../../lib/agenda";
import { api, money, cap, norm, prettyPhone, telLink, last10, priceOf, CHANNEL, openWA, inviteWeb, memo } from "./lib";

import { Btn, Icon, Card, Avatar, Sheet, Empty, Skeleton, FilterTabs, useUI } from "./ui";
import LoyaltyCard from "../v2/LoyaltyCard";

export default function Clientes({ data, onOpen, onNew, onChat, reload }) {
  const ui = useUI();
  const [list, setList] = useState(() => memo.clients || null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("recientes");
  const [sel, setSel] = useState(null);
  const load = () => api("/api/appointments?action=clients").then((j) => setList((memo.clients = j.clients || []))).catch((e) => { ui.toast(e.message, { tone: "error" }); setList((l) => l || []); });
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    if (!list) return [];
    const n = norm(q.trim()), d = q.replace(/\D/g, "");
    const out = list.filter((c) => !n || norm(`${c.name} ${c.placas.join(" ")}`).includes(n) || (d.length >= 3 && c.phone.includes(d)));
    if (sort === "valor") out.sort((a, b) => b.spent - a.spent);
    if (sort === "visitas") out.sort((a, b) => b.visits - a.visits);
    if (sort === "tarjeta") {
      // Solo quienes tienen tarjeta (reservaron por la web): primero los que tienen premio y los más cerca de ganarlo
      const score = (c) => (c.loyalty?.available || 0) * 100 + (c.loyalty?.progress || 0) * 2 + (c.loyalty?.pending ? 1 : 0);
      return out.filter((c) => c.loyalty && (c.loyalty.stamps || c.loyalty.pending || c.loyalty.used)).sort((a, b) => score(b) - score(a));
    }
    return out;
  }, [list, q, sort]);

  const remove = async (c) => {
    const ok = await ui.confirm({
      title: `¿Eliminar a ${c.name || "este cliente"}?`, danger: true, confirm: "Eliminar para siempre", typeToConfirm: "ELIMINAR",
      text: `Se borran su ficha y sus ${c.visits + c.cancelled} citas. Esto no se puede deshacer.`,
    });
    if (!ok) return;
    try {
      await api("/api/appointments?action=clients", { method: "DELETE", body: JSON.stringify({ phone: c.phone }) });
      ui.toast(`${c.name || "Cliente"} eliminado`);
      setSel(null); load(); reload();
    } catch (e) { ui.toast(e.message, { tone: "error" }); }
  };

  return (
    <div>
      <div className="mb-4 lg:mb-5">
        <h1 className="font-heading text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-[#141210] sm:text-[34px]">Clientes</h1>
        <p className="text-[14px] text-[#6b645b]">{list ? `${list.length} personas han agendado con ustedes` : "Cargando…"}</p>
      </div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8a8278]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, celular o placa"
            className="h-11 w-full rounded-full border border-[#141210]/10 bg-white pl-10 pr-4 text-[16px] outline-none lg:text-[15px] focus:border-[#D4A017] focus:ring-4 focus:ring-[#D4A017]/15" />
        </label>
        <FilterTabs value={sort} onChange={setSort} options={[["recientes", "Recientes"], ["tarjeta", "Con tarjeta"], ["visitas", "Más visitas"], ["valor", "Más compran"]]} />
      </div>

      {!list ? (
        <div className="space-y-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[68px]" />)}</div>
      ) : !shown.length ? (
        <Empty icon="users" title={q ? "No encontramos a nadie" : sort === "tarjeta" ? "Aún nadie tiene tarjeta" : "Aún no hay clientes"} text={q ? "Prueba con otra parte del nombre o el celular." : sort === "tarjeta" ? "La tarjeta empieza con la primera reserva hecha en la página. Invita a tus clientes desde su ficha." : undefined} />
      ) : (
        <Card className="divide-y divide-[#141210]/[0.06] overflow-hidden">
          {shown.slice(0, 300).map((c) => (
            <button key={c.phone} onClick={() => setSel(c)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#F7F5F0]">
              <Avatar name={c.name} size={40} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-semibold text-[#141210]">{c.name || "Sin nombre"}</span>
                  {c.loyalty?.available > 0 ? (
                    <span className="shrink-0 rounded-full bg-[#D4A017] px-2 py-0.5 text-[11px] font-bold text-[#141210]">Lavada gratis</span>
                  ) : c.loyalty?.progress > 0 ? (
                    <span className="shrink-0 rounded-full bg-[#141210]/[0.06] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#4a443d]">{c.loyalty.progress}/{c.loyalty.goal} sellos</span>
                  ) : null}
                </span>
                <span className="block truncate text-[13px] text-[#6b645b]">{prettyPhone(c.phone)}{c.placas.length ? ` · ${c.placas.join(", ")}` : ""}</span>
              </span>
              <span className="hidden shrink-0 text-right sm:block">
                <span className="block text-[14px] font-semibold tabular-nums text-[#141210]">{c.spent ? money(c.spent) : "—"}</span>
                <span className="block text-[12px] text-[#8a8278]">{c.visits} {c.visits === 1 ? "visita" : "visitas"}</span>
              </span>
              <Icon name="right" size={18} className="text-[#b3aca2]" />
            </button>
          ))}
        </Card>
      )}

      {sel && <ClientSheet c={sel} data={data} onChat={onChat} onClose={() => setSel(null)} onOpen={(a) => { setSel(null); onOpen(a); }} onNew={() => { setSel(null); onNew({ client_name: sel.name, client_phone: sel.phone, placa: sel.placas[0] || "" }); }} onDelete={() => remove(sel)} />}
    </div>
  );
}

function ClientSheet({ c, data, onClose, onOpen, onNew, onChat, onDelete }) {
  const visits = data.appts.filter((a) => last10(a.client_phone) === c.phone).sort((a, b) => String(b.iso).localeCompare(String(a.iso)));
  return (
    <Sheet open onClose={onClose}
      title={<div className="flex items-center gap-3"><Avatar name={c.name} size={48} /><div className="min-w-0"><h2 className="truncate font-heading text-[21px] font-extrabold text-[#141210]">{c.name || "Sin nombre"}</h2><p className="text-[14px] text-[#6b645b]">{prettyPhone(c.phone)}</p></div></div>}
      footer={<div className="flex gap-2"><Btn v="dark" className="flex-1" onClick={onNew}><Icon name="plus" size={17} />Nueva cita</Btn><Btn v="dangerSoft" onClick={onDelete}><Icon name="trash" size={17} />Eliminar</Btn></div>}>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onChat({ phone: c.phone, name: c.name })} className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#1FAF55]/10 text-[14px] font-semibold text-[#137a3a] hover:bg-[#1FAF55]/15"><Icon name="chat" size={17} />WhatsApp</button>
        <a href={telLink(c.phone)} className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#141210]/[0.06] text-[14px] font-semibold text-[#141210]"><Icon name="phone" size={17} />Llamar</a>
      </div>
      <dl className="grid grid-cols-3 gap-2">
        {[["Visitas", c.visits], ["Ha pagado", c.spent ? money(c.spent) : "—"], ["Última", c.last ? cap(fmtDate(c.last)) : "—"]].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-white px-3 py-3 ring-1 ring-[#141210]/[0.07]"><dt className="text-[12px] text-[#8a8278]">{k}</dt><dd className="mt-0.5 truncate font-heading text-[17px] font-extrabold text-[#141210]">{v}</dd></div>
        ))}
      </dl>
      {c.loyalty && <LoyaltyCard card={c.loyalty} coming={c.loyalty.pending} name={(c.name || "").split(" ")[0]} className="mt-4" />}
      <Btn v="soft" className="mt-3 w-full" onClick={() => openWA(c.phone, inviteWeb(c.name, c.loyalty))}>
        <Icon name="chat" size={17} />{c.loyalty?.available > 0 ? "Avisarle que tiene lavada gratis" : c.loyalty?.stamps || c.loyalty?.pending ? "Recordarle su tarjeta" : "Invitarlo a reservar por la página"}
      </Btn>
      {c.placas.length > 0 && <p className="mt-3 text-[14px] text-[#6b645b]">Placas: <strong className="text-[#141210]">{c.placas.join(", ")}</strong></p>}
      <h3 className="mb-2 mt-5 text-[13px] font-semibold text-[#4a443d]">Historial</h3>
      {visits.length ? (
        <ul className="space-y-1.5">
          {visits.map((a) => (
            <li key={a.id}><button onClick={() => onOpen(a)} className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-3.5 py-2.5 text-left ring-1 ring-[#141210]/[0.06] hover:ring-[#141210]/20">
              <span className="min-w-0"><span className="block truncate text-[14px] font-medium">{a.service}</span><span className="text-[12px] text-[#8a8278]">{a.iso ? cap(fmtDate(a.iso)) : ""} · {CHANNEL(a)}{a.cancelled ? " · cancelada" : ""}</span></span>
              {priceOf(a) > 0 && <span className="shrink-0 text-[13px] tabular-nums text-[#6b645b]">{money(priceOf(a))}</span>}
            </button></li>
          ))}
        </ul>
      ) : <p className="text-[14px] text-[#8a8278]">Citas de hace más de un año no se muestran aquí.</p>}
    </Sheet>
  );
}

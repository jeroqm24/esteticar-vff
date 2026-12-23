import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { initials } from "./lib";

// ─── Íconos (trazo 1.75, mismo estilo en todo el panel) ─────────────────────
const P = {
  calendar: "M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z",
  card: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M7 15h3",
  users: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM21 19v-1a4 4 0 0 0-3-3.87M15.5 4.13a3 3 0 0 1 0 5.74",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  plus: "M12 5v14M5 12h14",
  search: "m21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z",
  x: "M18 6 6 18M6 6l12 12",
  left: "m15 18-6-6 6-6",
  right: "m9 18 6-6-6-6",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z",
  chat: "M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5Z",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z",
  check: "m5 12 5 5L20 7",
  sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z",
  flag: "M5 21V4M5 4h12l-2.5 4L17 12H5",
  key: "M14.5 4a5 5 0 1 1-4.6 7L3 18v3h3v-2h2v-2h2l1.4-1.4A5 5 0 0 1 14.5 4Zm1.5 3.5h.01",
  clock: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  pin: "M12 21s-7-6.2-7-12a7 7 0 1 1 14 0c0 5.8-7 12-7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  car: "M5 17h14M6 17l1.5-6h9L18 17M8 11l1-3h6l1 3M7 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  undo: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  rows: "M3 5h18M3 12h18M3 19h18",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  refresh: "M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6",
  send: "M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z",
  more: "M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  lock: "M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1ZM8 11V7.5a4 4 0 0 1 8 0V11",
  repeat: "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3",
  restore: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
};
export const Icon = ({ name, size = 20, className = "", strokeWidth = 1.75 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
    strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden="true"><path d={P[name]} /></svg>
);

// ─── Botones ────────────────────────────────────────────────────────────────
const V = {
  dark: "bg-[#141210] text-white hover:bg-[#2a2622]",
  gold: "bg-[#D4A017] text-[#141210] hover:bg-[#c8970f]",
  green: "bg-[#1FAF55] text-white hover:bg-[#1a9c4b]",
  soft: "bg-[#141210]/[0.06] text-[#141210] hover:bg-[#141210]/[0.1]",
  ghost: "text-[#4a443d] hover:bg-[#141210]/[0.06]",
  white: "bg-white text-[#141210] ring-1 ring-[#141210]/10 hover:ring-[#141210]/25",
  danger: "bg-red-600 text-white hover:bg-red-700",
  dangerSoft: "bg-red-50 text-red-700 hover:bg-red-100",
};
const S = { sm: "h-9 px-3.5 text-[13px] gap-1.5", md: "h-11 px-4 text-[14px] gap-2", lg: "h-12 px-5 text-[15px] gap-2", icon: "h-10 w-10", iconSm: "h-9 w-9" };
export const Btn = ({ v = "dark", s = "md", className = "", children, ...p }) => (
  <button type="button" {...p}
    className={`inline-flex select-none items-center justify-center rounded-full font-semibold transition duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A017] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F5F0] ${V[v]} ${S[s]} ${className}`}>
    {children}
  </button>
);

// ─── Superficies ────────────────────────────────────────────────────────────
export const Card = ({ className = "", children, ...p }) => (
  <div {...p} className={`rounded-[20px] bg-white ring-1 ring-[#141210]/[0.07] shadow-[0_1px_2px_rgba(20,18,16,0.04)] ${className}`}>{children}</div>
);
export const Chip = ({ className = "", children }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-semibold ${className}`}>{children}</span>
);
export const Avatar = ({ name, size = 40, className = "" }) => (
  <span style={{ width: size, height: size, fontSize: size * 0.36 }}
    className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#141210] font-heading font-bold text-[#D4A017] ${className}`}>{initials(name)}</span>
);
export const Skeleton = ({ className = "" }) => <div className={`animate-pulse rounded-xl bg-[#141210]/[0.06] ${className}`} />;
export const Empty = ({ icon = "calendar", title, text, action }) => (
  <div className="flex flex-col items-center rounded-[20px] border border-dashed border-[#141210]/15 px-6 py-12 text-center">
    <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#141210]/[0.05] text-[#6b645b]"><Icon name={icon} size={22} /></span>
    <p className="font-heading text-[17px] font-bold text-[#141210]">{title}</p>
    {text && <p className="mt-1 max-w-xs text-[14px] text-[#6b645b]">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
export const Segmented = ({ value, onChange, options, className = "" }) => (
  <div role="tablist" className={`inline-flex rounded-full bg-[#141210]/[0.06] p-1 ${className}`}>
    {options.map(([k, label, icon]) => (
      <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)}
        className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] lg:h-8 lg:px-3.5 font-semibold transition ${value === k ? "bg-white text-[#141210] shadow-sm" : "text-[#6b645b] hover:text-[#141210]"}`}>
        {icon && <Icon name={icon} size={15} />}{label}
      </button>
    ))}
  </div>
);

/** Filtros. Celular: fichas sueltas que se deslizan de borde a borde. Computador: el control de siempre. */
export const FilterTabs = ({ value, onChange, options, className = "" }) => (
  <div className={className}>
    <div role="tablist" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
      {options.map(([k, label, n]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={(e) => { onChange(k); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); }}
          className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold transition active:scale-[0.97] ${value === k ? "bg-[#141210] text-white" : "bg-white text-[#4a443d] ring-1 ring-inset ring-[#141210]/10"}`}>
          {label}{n !== undefined && <span className={`tabular-nums ${value === k ? "text-[#F1CF6A]" : "text-[#8a8278]"}`}>{n}</span>}
        </button>
      ))}
    </div>
    <Segmented className="!hidden lg:!inline-flex" value={value} onChange={onChange} options={options.map(([k, label, n]) => [k, n === undefined ? label : `${label} · ${n}`])} />
  </div>
);

// ─── Formularios ────────────────────────────────────────────────────────────
export const inputCls = "h-12 w-full rounded-xl border border-[#141210]/12 bg-white px-3.5 text-[16px] text-[#141210] outline-none transition placeholder:text-[#a39b90] focus:border-[#D4A017] focus:ring-4 focus:ring-[#D4A017]/15 disabled:bg-[#f4f1ec]";
export const Field = ({ label, hint, error, children, className = "" }) => (
  <label className={`block ${className}`}>
    <span className="mb-1.5 block text-[13px] font-semibold text-[#4a443d]">{label}</span>
    {children}
    {error ? <span className="mt-1 block text-[12px] font-medium text-red-600">{error}</span> : hint ? <span className="mt-1 block text-[12px] text-[#8a8278]">{hint}</span> : null}
  </label>
);

// ─── Panel lateral (computador) / hoja inferior (celular) ───────────────────
export function Sheet({ open, onClose, title, subtitle, children, footer, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    setTimeout(() => ref.current?.focus(), 30);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-[#141210]/35 backdrop-blur-[2px] animate-[fadeIn_.15s_ease-out]" onClick={onClose} />
      <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}
        className={`absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col rounded-t-[26px] bg-[#F7F5F0] shadow-2xl outline-none animate-[sheetUp_.22s_cubic-bezier(.2,.8,.2,1)] md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-full md:rounded-none md:rounded-l-[26px] md:animate-[sheetIn_.22s_cubic-bezier(.2,.8,.2,1)] ${wide ? "md:max-w-[560px]" : "md:max-w-[460px]"}`}>
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[#141210]/15 md:hidden" />
        <header className="flex items-start gap-3 px-4 pb-3 pt-3 md:px-5 md:pt-6">
          <div className="min-w-0 flex-1">
            {typeof title === "string" ? <h2 className="font-heading text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-[#141210]">{title}</h2> : title}
            {subtitle && <p className="mt-0.5 text-[14px] text-[#6b645b]">{subtitle}</p>}
          </div>
          <Btn v="soft" s="iconSm" onClick={onClose} aria-label="Cerrar"><Icon name="x" size={18} /></Btn>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 md:px-5">{children}</div>
        {footer && <footer className="border-t border-[#141210]/[0.07] bg-[#F7F5F0] px-4 md:px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">{footer}</footer>}
      </section>
    </div>
  );
}

// ─── Avisos con "Deshacer" y confirmaciones ─────────────────────────────────
const UICtx = createContext(null);
export const useUI = () => useContext(UICtx);

export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const remove = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  /** toast("Texto") · toast("Texto", { undo: fn, tone: "error" }) */
  const toast = useCallback((text, opts = {}) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, text, ...opts }]);
    setTimeout(() => remove(id), opts.undo ? 7000 : 4000);
    return id;
  }, [remove]);

  /** Acción que se puede deshacer: se ejecuta cuando se cierra el aviso sin tocar "Deshacer". */
  const withUndo = useCallback((text, run, { onUndo } = {}) => {
    let undone = false;
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, text, undo: () => { undone = true; onUndo?.(); } }]);
    setTimeout(() => { remove(id); if (!undone) run(); }, 6000);
  }, [remove]);

  /** await confirm({ title, text, confirm: "Eliminar", danger: true, typeToConfirm: "ELIMINAR" }) */
  const confirm = useCallback((opts) => new Promise((resolve) => setDialog({ ...opts, resolve })), []);

  return (
    <UICtx.Provider value={{ toast, withUndo, confirm }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[84px] z-[90] flex flex-col items-center gap-2 px-4 md:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-[14px] font-medium shadow-[0_12px_32px_-8px_rgba(20,18,16,0.45)] animate-[sheetUp_.2s_ease-out] ${t.tone === "error" ? "bg-red-600 text-white" : "bg-[#141210] text-white"}`}>
            <Icon name={t.tone === "error" ? "alert" : "check"} size={18} className={t.tone === "error" ? "" : "text-[#D4A017]"} />
            <span className="min-w-0 flex-1">{t.text}</span>
            {t.undo && <button onClick={async () => { remove(t.id); try { await t.undo(); toast("Listo, se deshizo"); } catch (e) { toast(e.message || "No se pudo deshacer", { tone: "error" }); } }} className="rounded-full bg-white/15 px-3 py-1 text-[13px] font-bold text-[#D4A017] hover:bg-white/25">Deshacer</button>}
          </div>
        ))}
      </div>
      {dialog && <ConfirmDialog {...dialog} onClose={(ok) => { dialog.resolve(ok); setDialog(null); }} />}
    </UICtx.Provider>
  );
}

function ConfirmDialog({ title, text, confirm = "Confirmar", cancel = "Volver", danger, typeToConfirm, onClose }) {
  const [typed, setTyped] = useState("");
  const ok = !typeToConfirm || typed.trim().toUpperCase() === typeToConfirm;
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(false); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-[#141210]/40 p-4 backdrop-blur-[2px] md:items-center" onClick={() => onClose(false)}>
      <div role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-[24px] bg-white p-6 shadow-2xl animate-[sheetUp_.18s_ease-out]">
        {danger && <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-red-600"><Icon name="alert" size={22} /></span>}
        <h3 className="font-heading text-[20px] font-extrabold leading-tight text-[#141210]">{title}</h3>
        {text && <p className="mt-2 text-[15px] leading-relaxed text-[#6b645b]">{text}</p>}
        {typeToConfirm && (
          <Field label={`Escribe ${typeToConfirm} para confirmar`} className="mt-4">
            <input autoFocus className={inputCls} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </Field>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Btn v="soft" onClick={() => onClose(false)}>{cancel}</Btn>
          <Btn v={danger ? "danger" : "dark"} disabled={!ok} onClick={() => onClose(true)} autoFocus={!typeToConfirm}>{confirm}</Btn>
        </div>
      </div>
    </div>
  );
}

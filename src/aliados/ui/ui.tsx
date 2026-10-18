import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

// ─── Toasts ──────────────────────────────────────────────────
type TipoToast = "ok" | "error";
interface Toast { id: number; tipo: TipoToast; texto: string }
const ToastCtx = createContext<(tipo: TipoToast, texto: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const mostrar = useCallback((tipo: TipoToast, texto: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, tipo, texto }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tipo === "error" ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={mostrar}>
      {children}
      <div className="fixed z-[300] bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-sm flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tipo === "error" ? "alert" : "status"}
            className={`px-4 py-3 rounded-xl shadow-lg font-body text-sm ${t.tipo === "error" ? "bg-red-600 text-white" : "bg-ec-dark text-white"}`}
          >
            {t.tipo === "ok" ? "✓ " : ""}{t.texto}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ─── Botones y campos ────────────────────────────────────────
type Variante = "primario" | "secundario" | "peligro" | "fantasma";
const estilos: Record<Variante, string> = {
  primario: "bg-ec-gold text-white hover:brightness-110",
  secundario: "bg-white text-ec-dark border border-black/[0.12] hover:border-ec-gold",
  peligro: "bg-white text-red-600 border border-red-200 hover:bg-red-50",
  fantasma: "text-ec-text-muted hover:text-ec-dark hover:bg-black/[0.04]",
};

export function Boton({
  variante = "primario", cargando = false, className = "", children, disabled, ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; cargando?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || cargando}
      className={`min-h-[44px] px-4 rounded-full font-ui text-[11px] tracking-[0.15em] uppercase transition-all disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ec-gold ${estilos[variante]} ${className}`}
    >
      {cargando ? "Un momento…" : children}
    </button>
  );
}

export function Campo({ etiqueta, error, ayuda, children, id }: { etiqueta: string; error?: string; ayuda?: string; children: ReactNode; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-ui text-[10px] tracking-[0.2em] uppercase text-ec-text-secondary">{etiqueta}</label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="font-body text-xs text-red-600">{error}</p>
      ) : ayuda ? (
        <p className="font-body text-xs text-ec-text-muted">{ayuda}</p>
      ) : null}
    </div>
  );
}

export const claseInput =
  "w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-black/[0.12] bg-white font-body text-[16px] text-ec-dark focus:border-ec-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-ec-gold/30 aria-[invalid=true]:border-red-400";

// ─── Estados ─────────────────────────────────────────────────
export function Skeleton({ filas = 4 }: { filas?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="h-16 rounded-xl bg-black/[0.05] animate-pulse" />
      ))}
    </div>
  );
}

export function Vacio({ titulo, texto, accion }: { titulo: string; texto: string; accion?: ReactNode }) {
  return (
    <div className="text-center py-14 px-6 rounded-2xl border border-dashed border-black/[0.12] bg-white/60">
      <p className="font-heading text-xl text-ec-dark">{titulo}</p>
      <p className="font-body text-sm text-ec-text-muted mt-2 max-w-md mx-auto">{texto}</p>
      {accion && <div className="mt-5 flex justify-center">{accion}</div>}
    </div>
  );
}

export function ErrorEstado({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return (
    <div role="alert" className="py-10 px-6 rounded-2xl border border-red-200 bg-red-50 text-center">
      <p className="font-body text-sm text-red-700">{mensaje}</p>
      <Boton variante="secundario" className="mt-4" onClick={onReintentar}>Reintentar</Boton>
    </div>
  );
}

export function Pill({ tono, children }: { tono: "verde" | "ambar" | "gris" | "rojo" | "dorado"; children: ReactNode }) {
  const t = {
    verde: "bg-emerald-50 text-emerald-700 border-emerald-200",
    ambar: "bg-amber-50 text-amber-800 border-amber-200",
    gris: "bg-black/[0.04] text-ec-text-muted border-black/[0.08]",
    rojo: "bg-red-50 text-red-700 border-red-200",
    dorado: "bg-ec-gold/10 text-ec-gold border-ec-gold/30",
  }[tono];
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-ui text-[10px] tracking-[0.08em] whitespace-nowrap ${t}`}>{children}</span>;
}

// ─── Modal y confirmación ────────────────────────────────────
export function Modal({ titulo, abierto, onCerrar, children }: { titulo: string; abierto: boolean; onCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input, select, button, textarea")?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); previo?.focus(); };
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-[250] flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={onCerrar}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <h3 className="font-heading text-2xl text-ec-dark">{titulo}</h3>
          <button onClick={onCerrar} aria-label="Cerrar" className="w-10 h-10 -mr-2 -mt-2 rounded-full text-ec-text-muted hover:bg-black/[0.05]">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirmar({
  abierto, titulo, texto, textoBoton, peligro = false, onConfirmar, onCancelar,
}: { abierto: boolean; titulo: string; texto: string; textoBoton: string; peligro?: boolean; onConfirmar: () => Promise<void> | void; onCancelar: () => void }) {
  const [cargando, setCargando] = useState(false);
  return (
    <Modal titulo={titulo} abierto={abierto} onCerrar={onCancelar}>
      <p className="font-body text-sm text-ec-text-secondary">{texto}</p>
      <div className="mt-6 flex gap-3 justify-end">
        <Boton variante="fantasma" onClick={onCancelar}>Cancelar</Boton>
        <Boton
          variante={peligro ? "peligro" : "primario"}
          cargando={cargando}
          onClick={async () => { setCargando(true); try { await onConfirmar(); } finally { setCargando(false); } }}
        >
          {textoBoton}
        </Boton>
      </div>
    </Modal>
  );
}

/** Copia texto al portapapeles con respaldo para navegadores viejos. */
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

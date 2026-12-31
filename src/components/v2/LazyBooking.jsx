import React, { Suspense, useEffect, useState } from "react";
import { lazySafe, loadSafe } from "../../lib/lazySafe";

// El panel de reserva (con sus animaciones y la subida del comprobante) no hace falta
// para pintar la página: se descarga cuando el teléfono queda libre, así abre al instante
// cuando la persona toca "Reservar" y la primera carga es más liviana.
const load = () => import("../BookingPanel");
const BookingPanel = lazySafe(load);

// Con internet lento, al tocar "Reservar" se ve de una que está abriendo.
const Opening = ({ onClose }) => (
  <div className="fixed inset-0 z-[70] flex justify-end bg-black/40" onClick={onClose}>
    <div role="status" className="flex h-full w-full max-w-md flex-col items-center justify-center gap-4 bg-[#F7F5F0]">
      <span className="h-10 w-10 animate-spin rounded-full border-[3px] border-[#141210]/10 border-t-[#D4A017]" />
      <p className="text-[16px] font-medium text-neutral-700">Abriendo tu reserva…</p>
    </div>
  </div>
);

export default function LazyBooking(props) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const go = () => loadSafe(load).then(() => { if (alive) setReady(true); }).catch(() => {});
    const h = window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 1200);
    return () => {
      alive = false;
      if (window.cancelIdleCallback) window.cancelIdleCallback(h); else clearTimeout(h);
    };
  }, []);

  if (!ready && !props.isOpen) return null;
  return (
    <Suspense fallback={props.isOpen ? <Opening onClose={props.onClose} /> : null}>
      <BookingPanel {...props} />
    </Suspense>
  );
}

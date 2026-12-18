import React, { lazy, Suspense, useEffect, useState } from "react";

// El panel de reserva (con sus animaciones y la subida del comprobante) no hace falta
// para pintar la página: se descarga cuando el teléfono queda libre, así abre al instante
// cuando la persona toca "Reservar" y la primera carga es más liviana.
const load = () => import("../BookingPanel");
const BookingPanel = lazy(load);

export default function LazyBooking(props) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const go = () => load().then(() => { if (alive) setReady(true); }).catch(() => {});
    const h = window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 1200);
    return () => {
      alive = false;
      if (window.cancelIdleCallback) window.cancelIdleCallback(h); else clearTimeout(h);
    };
  }, []);

  if (!ready && !props.isOpen) return null;
  return (
    <Suspense fallback={null}>
      <BookingPanel {...props} />
    </Suspense>
  );
}

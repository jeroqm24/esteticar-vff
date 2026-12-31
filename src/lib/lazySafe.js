import { lazy } from "react";

// Partes de la página que se piden aparte. Si una no llega (red floja, o se publicó una versión nueva
// mientras la persona tenía la página abierta), se intenta otra vez y, si no, se recarga una sola vez.
const KEY = "ec_reload";
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export const loadSafe = (load) => load().catch(() => wait(900).then(load));

export const lazySafe = (load) => lazy(() => loadSafe(load).catch((e) => {
  let last = Date.now();
  try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch { /* sin almacenamiento no se recarga sola */ }
  if (navigator.onLine !== false && Date.now() - last > 60000) {
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* nada */ }
    window.location.reload();
    return new Promise(() => {}); // la página ya se está recargando
  }
  throw e;
}));

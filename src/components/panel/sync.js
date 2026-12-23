// Datos del panel que responden al instante: cada cambio se ve de una vez y se guarda por detrás.
// Si el guardado falla, el cambio se devuelve solo y quien lo pidió recibe el error para avisar.

/** fetchData: trae todo el panel. emit({ data?, err?, at? }): avisa lo que hay que mostrar. */
export function createSync(fetchData, emit) {
  let base = null;    // lo último confirmado por el servidor
  let ops = [];       // cambios que se ven pero todavía se están guardando
  let settled = 0;    // cuántos guardados han terminado
  let started = 0, shown = 0;
  const tail = {};    // los guardados de una misma cosa van en fila, en el orden en que se tocaron
  const view = () => base && ops.reduce((d, op) => op.apply(d), base);

  const load = async () => {
    const n = ++started, before = settled;
    try {
      const fresh = await fetchData();
      if (n < shown) return;
      // Algo se guardó mientras cargaba: esta copia puede ser vieja y borraría el cambio de la pantalla
      if (before !== settled) return n === started ? load() : undefined;
      shown = n; base = fresh;
      emit({ data: view(), err: "", at: new Date() });
    } catch (e) { if (n >= shown) emit({ err: e.message }); }
  };

  /**
   * key: qué se está cambiando · apply(data, respuesta?): cómo se ve el cambio · run(): lo guarda.
   * refresh: volver a traer el panel después (cuando el cambio mueve ventas, tarjetas, etc.).
   */
  const change = (key, apply, run, { refresh = false } = {}) => {
    const op = { apply };
    ops = [...ops, op];
    emit({ data: view() });
    const end = () => { settled++; ops = ops.filter((o) => o !== op); };
    const saving = (tail[key] || Promise.resolve()).then(run).then(
      (r) => { end(); base = apply(base, r); emit({ data: view() }); if (refresh) load(); return r; },
      (e) => { end(); emit({ data: view() }); load(); throw e; },
    );
    tail[key] = saving.catch(() => {});
    return saving;
  };

  return { load, change };
}

/** Cambio en una cita, tal como lo va a devolver el servidor. */
export const patchAppt = (id, updates) => (d) => ({
  ...d,
  appts: d.appts.map((a) => (a.id !== id ? a : { ...a, ...updates, ...("status" in updates ? { cancelled: /cancel/i.test(updates.status || "") } : {}) })),
});
/** Pone o cambia un bloqueo (con la respuesta del servidor cuando llega). */
export const putBlock = (b) => (d, saved) => {
  const next = saved?.id ? saved : b, list = d.blocks || [];
  return { ...d, blocks: list.some((x) => x.id === b.id) ? list.map((x) => (x.id === b.id ? next : x)) : [...list, next] };
};
export const dropBlock = (id) => (d) => ({ ...d, blocks: (d.blocks || []).filter((b) => b.id !== id) });

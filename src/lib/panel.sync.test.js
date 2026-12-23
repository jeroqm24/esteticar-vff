import { describe, it, expect } from "vitest";
import { createSync, patchAppt, putBlock, dropBlock } from "../components/panel/sync.js";

const hold = () => { let ok, no; const p = new Promise((a, b) => { ok = a; no = b; }); return { p, ok, no }; };
const tick = () => new Promise((r) => setTimeout(r));
const setup = async (first = { blocks: [], appts: [{ id: 1, stage: null }] }) => {
  const s = { data: null, err: "" }, loads = [];
  const sync = createSync(() => { const h = hold(); loads.push(h); return h.p; }, (x) => Object.assign(s, x));
  sync.load(); loads[0].ok(first); await tick();
  return { s, loads, ...sync };
};
const B = { id: "b1", date: "2027-01-05", period: "full" };

describe("panel: cambios al instante", () => {
  it("el bloqueo se ve antes de que el servidor responda, y queda la respuesta del servidor", async () => {
    const t = await setup(), h = hold();
    const p = t.change("bloqueos", putBlock(B), () => h.p);
    expect(t.s.data.blocks).toEqual([B]);
    h.ok({ ...B, created_at: "x" }); await p;
    expect(t.s.data.blocks).toEqual([{ ...B, created_at: "x" }]);
    expect(t.loads).toHaveLength(1); // no recarga todo el panel
  });

  it("si falla, se devuelve solo y avisa", async () => {
    const t = await setup(), h = hold();
    const p = t.change("bloqueos", putBlock(B), () => h.p);
    h.no(new Error("caído"));
    await expect(p).rejects.toThrow("caído");
    expect(t.s.data.blocks).toEqual([]);
  });

  it("deshacer antes de que termine de guardar: va en fila, nunca al tiempo", async () => {
    const t = await setup(), a = hold(), calls = [];
    t.change("bloqueos", putBlock(B), () => { calls.push("POST"); return a.p; });
    const undo = t.change("bloqueos", dropBlock("b1"), async () => { calls.push("DELETE"); return { ok: true }; });
    expect(t.s.data.blocks).toEqual([]);
    await tick(); expect(calls).toEqual(["POST"]);
    a.ok(B); await undo;
    expect(calls).toEqual(["POST", "DELETE"]);
    expect(t.s.data.blocks).toEqual([]);
  });

  it("si el servidor pone otro id, deshacer también lo quita de la pantalla", async () => {
    const t = await setup();
    const saved = await t.change("bloqueos", putBlock(B), async () => ({ ...B, id: "otro" }));
    expect(t.s.data.blocks.map((b) => b.id)).toEqual(["otro"]);
    await t.change("bloqueos", dropBlock(saved.id), async () => ({ ok: true }));
    expect(t.s.data.blocks).toEqual([]);
  });

  it("una recarga que salió antes del guardado no borra el cambio de la pantalla", async () => {
    const t = await setup(), h = hold();
    t.load();
    const p = t.change("bloqueos", putBlock(B), () => h.p);
    h.ok(B); await p;
    t.loads[1].ok({ blocks: [], appts: [] }); await tick();
    expect(t.s.data.blocks).toEqual([B]);
    expect(t.loads).toHaveLength(3); // la pide otra vez
    t.loads[2].ok({ blocks: [B], appts: [] }); await tick();
    expect(t.s.data.blocks).toEqual([B]);
  });

  it("la cita cambia al instante y luego se refresca", async () => {
    const t = await setup();
    const p = t.change("cita-1", patchAppt(1, { status: "cancelada" }), async () => ({ ok: true }), { refresh: true });
    expect(t.s.data.appts[0].cancelled).toBe(true);
    await p; expect(t.loads).toHaveLength(2);
  });
});

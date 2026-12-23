import { describe, it, expect } from "vitest";
import { requireAdmin } from "../../api/_lib/adminAuth.js";

const jwt = (email) => `x.${Buffer.from(JSON.stringify({ email })).toString("base64url")}.x`;
const world = (real, admins) => {
  const w = { checks: 0, admins };
  w.db = {
    auth: { getUser: async (t) => { w.checks++; return real[t] ? { data: { user: { email: real[t] } } } : { data: {}, error: new Error("no") }; } },
    from: () => { const q = { select: () => q, ilike: (_, e) => { q.e = e; return q; }, maybeSingle: async () => ({ data: w.admins.includes(q.e) ? { email: q.e } : null }) }; return q; },
  };
  w.enter = async (token) => { let code = 200; const res = { status: (c) => { code = c; return res; }, json: () => res }; const a = await requireAdmin({ headers: { authorization: `Bearer ${token}` } }, res, w.db); return a ? a.email : code; };
  return w;
};

describe("entrada al panel", () => {
  it("entra el administrador y no se comprueba el token en cada toque", async () => {
    const t = jwt("a@x.co"), w = world({ [t]: "a@x.co" }, ["a@x.co"]);
    expect(await w.enter(t)).toBe("a@x.co"); expect(await w.enter(t)).toBe("a@x.co");
    expect(w.checks).toBe(1);
    w.admins = []; // si lo quitan, sale de inmediato
    expect(await w.enter(t)).toBe(403);
  });
  it("un token falso con correo de administrador no entra", async () => {
    const w = world({}, ["b@x.co"]);
    expect(await w.enter(jwt("b@x.co"))).toBe(401);
  });
  it("un token válido de otra persona que dice ser administrador no entra", async () => {
    const t = jwt("c@x.co") + "1", w = world({ [t]: "otro@x.co" }, ["c@x.co"]);
    expect(await w.enter(t)).toBe(403);
  });
});

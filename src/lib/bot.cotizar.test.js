import { describe, it, expect, vi, beforeEach } from 'vitest';

const db = vi.hoisted(() => ({ conv: {}, appts: [] }));
vi.hoisted(() => { Object.assign(globalThis.process.env, { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1', WHATSAPP_TOKEN: 'w', WHATSAPP_PHONE_NUMBER_ID: '9', ANTHROPIC_API_KEY: 'x', OPENAI_API_KEY: 'x', VITE_SUPABASE_URL: 'http://x', VITE_SUPABASE_ANON_KEY: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x' }); });
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table) => {
      let phone = null;
      const row = () => (table === 'conversations' ? structuredClone(db.conv[phone] ?? null) : table === 'ig_tokens' ? { access_token: 'x' } : null);
      const q = {
        select: () => q, like: () => q, order: () => q, limit: () => q, gte: () => q, in: () => q, insert: () => q, update: () => q,
        eq: (k, v) => { if (k === 'phone') phone = v; return q; },
        upsert: (r) => { if (table === 'conversations') db.conv[r.phone] = { ...db.conv[r.phone], ...structuredClone(r) }; return q; },
        single: async () => ({ data: row(), error: null }), maybeSingle: async () => ({ data: row(), error: null }),
        then: (ok) => ok({ data: table === 'appointments' ? db.appts : [], error: null }),
      };
      return q;
    },
  }),
}));

const { default: handler } = await import('../../api/whatsapp.js');
const { quoteTopics, quoteText } = await import('../../api/_lib/cotizar.js');

let sent, alerts, id = 0;
beforeEach(() => {
  db.conv = {}; db.appts = []; sent = []; alerts = [];
  vi.stubGlobal('fetch', async (url, o) => {
    const b = o?.body ? JSON.parse(o.body) : {};
    if (/telegram/.test(url)) alerts.push(b.text);
    else if (b.text?.body) sent.push(b.text.body);
    else if (b.message?.text) sent.push(b.message.text);
    return { ok: true, status: 200, json: async () => ({ ok: true }), text: async () => '' };
  });
});
const post = async (body) => { const res = { status: () => res, send: () => res, json: () => res }; await handler({ method: 'POST', query: {}, headers: {}, body }, res); };
const wa = (m) => post({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { messages: [{ from: '573000001001', id: `m${++id}`, ...(typeof m === 'string' ? { type: 'text', text: { body: m } } : m) }] } }] }] });
const ig = (message) => post({ object: 'instagram', entry: [{ messaging: [{ sender: { id: '77' }, message: { mid: `i${++id}`, ...message } }] }] });

describe('el bot explica cerámico y Wrap', () => {
  it('reconoce cómo lo escribe la gente y no se confunde con otras cosas', () => {
    for (const t of ['Cuánto vale el cerámico?', 'precio de la CERAMICA para moto', 'recubrimiento seramico', 'nanoceramico']) expect(quoteTopics(t), t).toEqual(['ceramico']);
    for (const t of ['hacen wrap?', 'quiero un wrapping', 'cambiar el color del carro', 'cambio de color', 'forrarlo en vinilo']) expect(quoteTopics(t), t).toEqual(['wrap']);
    expect(quoteTopics('wrap y cerámico')).toEqual(['ceramico', 'wrap']);
    for (const t of ['Hola, cuánto vale la lavada?', 'brillado a máquina', 'de qué color es el logo', 'dónde quedan']) expect(quoteTopics(t), t).toEqual([]);
  });
  it('nunca inventa un precio y cabe en Instagram (1.000 caracteres)', () => {
    for (const topics of [['ceramico'], ['wrap'], ['ceramico', 'wrap']]) for (const text of ['', 'para mi moto']) {
      const m = quoteText(topics, { name: 'Maximiliano', platform: 'instagram', text });
      expect(m).not.toMatch(/\$|\*|—|undefined/);
      expect(new TextEncoder().encode(m).length).toBeLessThan(1000);
    }
  });
  it('explica, avisa, y cada dato que mande el cliente también llega al equipo', async () => {
    await wa('Hola, cuánto vale el cerámico?');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/Hasta 5 años[\s\S]*2 días[\s\S]*marca, el modelo y el año[\s\S]*servicios\/recubrimiento-ceramico\?/);
    expect(alerts[0]).toMatch(/Quiere cotizar: Recubrimiento cerámico/);
    await wa('Es una Mazda 3 2022');
    expect(sent[1]).toMatch(/recibimos tus datos/);
    expect(alerts[1]).toMatch(/Sigue la cotización[\s\S]*Mazda 3 2022/);
    await wa({ type: 'image', image: { id: '1' } });
    await wa('gracias');
    expect(sent).toHaveLength(2); // no repite
    expect(alerts).toHaveLength(4);
    await wa('y el wrap?');
    expect(sent[2]).toMatch(/vinilo, sin pintarlo[\s\S]*1 semana/);
    expect(alerts[4]).toMatch(/Quiere cotizar: Wrap/);
  });
  it('explica aunque ya hubiera recibido el enlace de siempre', async () => {
    await wa('hola');
    expect(sent[0]).toMatch(/Para reservar entra aquí[\s\S]*portafolio\.pdf/);
    await wa('quiero wrap');
    expect(sent[1]).toMatch(/Wrap/);
  });
  it('por Instagram también, con fotos', async () => {
    await ig({ text: 'precio wrap' });
    expect(sent.join('\n')).toMatch(/vinilo/);
    const n = alerts.length;
    await ig({ attachments: [{ type: 'image', payload: { url: 'x' } }] });
    expect(alerts.length).toBe(n + 1);
  });
  it('si una persona del equipo tomó el chat, el bot no se mete', async () => {
    db.conv['573000001001'] = { phone: '573000001001', bot_paused: true, history: [{ role: 'user', content: 'x' }] };
    await wa('y el cerámico?');
    expect(sent).toHaveLength(0);
  });
});

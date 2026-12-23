// api/_lib/adminAuth.js — verifica que quien llama sea un administrador.
// (Los archivos que empiezan con "_" no se publican como funciones en Vercel.)
//
// El panel entra con Supabase Auth y manda su sesión en "Authorization: Bearer <token>".
// Lista de administradores: tabla admin_emails (SQL de seguridad). Mientras esa tabla no exista,
// se usa la lista guardada en bot_config ('admins') más las cuentas creadas antes del cambio,
// para que nadie pueda registrarse por su cuenta y entrar al panel.

export const ADMINS_KEY = 'admins';
const LEGACY_BEFORE = '2026-12-17T00:00:00Z';

export async function getConfigAdmins(supabaseAdmin) {
  const { data } = await supabaseAdmin.from('bot_config').select('value').eq('key', ADMINS_KEY).maybeSingle();
  let v = data?.value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = []; } }
  return Array.isArray(v) ? v.map((e) => String(e).toLowerCase()) : [];
}

// Sesiones ya comprobadas con Supabase: por un minuto no se vuelve a preguntar si el token es válido.
// La lista de administradores sí se consulta siempre, para que quitar a alguien tenga efecto inmediato.
const seen = new Map();
const verify = async (token, supabaseAdmin) => {
  const hit = seen.get(token);
  if (hit && hit.until > Date.now()) return hit.user;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  const user = error ? null : data?.user;
  if (!user?.email) { seen.delete(token); return null; }
  if (seen.size > 200) seen.clear();
  seen.set(token, { user, until: Date.now() + 60000 });
  return user;
};
// Correo que dice traer el token, solo para adelantar la consulta. Nadie entra con esto: abajo se compara con el verificado.
const claimedEmail = (token) => {
  try { return String(JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).email || '').toLowerCase(); } catch { return ''; }
};

export async function requireAdmin(req, res, supabaseAdmin) {
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) { res.status(401).json({ error: 'Inicia sesión en el panel' }); return null; }

  const inList = (e) => supabaseAdmin.from('admin_emails').select('email').ilike('email', e).maybeSingle();
  const claimed = claimedEmail(token);
  const [user, early] = await Promise.all([verify(token, supabaseAdmin), claimed ? inList(claimed) : null]);
  const email = user?.email?.toLowerCase();
  if (!email) { res.status(401).json({ error: 'Sesión vencida. Vuelve a entrar.' }); return null; }

  const { data: row, error: listErr } = early && claimed === email ? early : await inList(email);

  if (listErr) {
    if (/admin_emails/.test(listErr.message || '') || listErr.code === '42P01' || listErr.code === 'PGRST205') {
      const listed = (await getConfigAdmins(supabaseAdmin)).includes(email);
      const legacy = user.created_at && user.created_at < LEGACY_BEFORE;
      if (listed || legacy) return { email };
      res.status(403).json({ error: 'Este usuario no es administrador' });
      return null;
    }
    res.status(500).json({ error: listErr.message });
    return null;
  }
  if (!row) { res.status(403).json({ error: 'Este usuario no es administrador' }); return null; }
  return { email };
}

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

export async function requireAdmin(req, res, supabaseAdmin) {
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) { res.status(401).json({ error: 'Inicia sesión en el panel' }); return null; }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  const user = data?.user;
  const email = user?.email?.toLowerCase();
  if (error || !email) { res.status(401).json({ error: 'Sesión vencida. Vuelve a entrar.' }); return null; }

  const { data: row, error: listErr } = await supabaseAdmin
    .from('admin_emails').select('email').ilike('email', email).maybeSingle();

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

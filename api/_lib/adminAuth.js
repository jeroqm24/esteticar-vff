// api/_lib/adminAuth.js — verifica que quien llama sea un administrador.
// (Los archivos que empiezan con "_" no se publican como funciones en Vercel.)
//
// El panel /admin entra con Supabase Auth y manda su sesión en "Authorization: Bearer <token>".
// Aquí se valida el token con Supabase y que el correo esté en la tabla admin_emails.
// Antes se usaba una clave fija (x-admin-key) que estaba dentro del código público: ya no se acepta.

export async function requireAdmin(req, res, supabaseAdmin) {
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) { res.status(401).json({ error: 'Inicia sesión en el panel' }); return null; }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  const email = data?.user?.email?.toLowerCase();
  if (error || !email) { res.status(401).json({ error: 'Sesión vencida. Vuelve a entrar.' }); return null; }

  const { data: row, error: listErr } = await supabaseAdmin
    .from('admin_emails').select('email').ilike('email', email).maybeSingle();

  if (listErr) {
    // Mientras no exista la tabla admin_emails (falta correr el SQL de seguridad), se permite
    // cualquier usuario con sesión válida para no dejar el panel por fuera.
    if (/admin_emails/.test(listErr.message || '') || listErr.code === '42P01' || listErr.code === 'PGRST205') {
      console.warn('[adminAuth] Falta la tabla admin_emails; se permite', email);
      return { email };
    }
    res.status(500).json({ error: listErr.message });
    return null;
  }
  if (!row) { res.status(403).json({ error: 'Este usuario no es administrador' }); return null; }
  return { email };
}

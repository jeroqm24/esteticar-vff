import { supabase } from './supabase';

// La sesión se guarda en memoria: pedirla a Supabase en cada toque puede tardar o quedarse esperando.
let session = null;
supabase.auth.onAuthStateChange((_e, s) => { session = s || null; });

// Encabezados para las llamadas del panel admin: se identifica con la sesión de Supabase
// (Authorization: Bearer). La clave fija que había antes estaba a la vista en el código público.
export async function adminHeaders(json = true) {
  if (!session || (session.expires_at || 0) * 1000 < Date.now() + 60000) {
    const { data } = await supabase.auth.getSession();
    session = data?.session || null;
  }
  const h = {};
  if (json) h['Content-Type'] = 'application/json';
  if (session?.access_token) h.Authorization = `Bearer ${session.access_token}`;
  return h;
}

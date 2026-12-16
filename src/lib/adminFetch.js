import { supabase } from './supabase';

// Encabezados para las llamadas del panel admin: se identifica con la sesión de Supabase
// (Authorization: Bearer). La clave fija que había antes estaba a la vista en el código público.
export async function adminHeaders(json = true) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  const h = {};
  if (json) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

// Personas que recogen y entregan los vehículos. Se guardan en bot_config (key 'default'),
// el mismo lugar que usaba el panel anterior, así que lo ya configurado se conserva.
// [{ name, active, main }] · main = la persona que se nombra en el mensaje al cliente.

export const DEFAULT_TEAM = [{ name: 'Federico Cárdenas', active: true, main: true }];

export async function getPickupTeam(db) {
  const { data } = await db.from('bot_config').select('value').eq('key', 'default').maybeSingle();
  let cfg = {};
  try { cfg = typeof data?.value === 'string' ? JSON.parse(data.value || '{}') : (data?.value || {}); } catch { cfg = {}; }
  const team = Array.isArray(cfg.pickup_team) ? cfg.pickup_team.filter((m) => m && m.name) : [];
  // Mientras no se configure nada, recoge Federico Cárdenas (lo definió el dueño)
  return team.length ? team : DEFAULT_TEAM;
}

export async function savePickupTeam(db, team) {
  const { data } = await db.from('bot_config').select('value').eq('key', 'default').maybeSingle();
  let cfg = {};
  try { cfg = typeof data?.value === 'string' ? JSON.parse(data.value || '{}') : (data?.value || {}); } catch { cfg = {}; }
  const clean = team
    .map((m) => ({ name: String(m.name || '').trim().slice(0, 60), active: m.active !== false, main: !!m.main }))
    .filter((m) => m.name.length >= 2);
  const { error } = await db.from('bot_config').upsert({ key: 'default', value: JSON.stringify({ ...cfg, pickup_team: clean }) }, { onConflict: 'key' });
  if (error) throw error;
  return clean;
}

export const activeDrivers = (team) => team.filter((m) => m.active !== false).map((m) => m.name);

/** Quién va por el vehículo: la persona marcada, o si no hay, la única activa. */
export const pickupPerson = (team) => {
  const active = team.filter((m) => m.active !== false);
  // Equipo guardado en el panel anterior (sin nadie marcado): Federico, o la única persona activa
  return (active.find((m) => m.main) || active.find((m) => /federico/i.test(m.name)) || (active.length === 1 ? active[0] : null))?.name || null;
};

/** Frase de seguridad para el cliente (una sola línea: así sirve también dentro de una plantilla de Meta). */
export const pickupNote = (team) => {
  const name = pickupPerson(team);
  return name ? `${name} es el único que podrá recoger tu vehículo. Revisa que tenga el uniforme de Esteticar y pídele su documento de identidad.` : '';
};

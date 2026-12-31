// api/whatsapp.js
// Webhook de WhatsApp Cloud API — Isabella Montoya con clasificación de leads

import Anthropic from '@anthropic-ai/sdk';
import OpenAI, { toFile } from 'openai';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { BOT_SERVICES, BOT_TIMES, SERVICES } from '../src/lib/constants.js';
import { loyaltyCard, phoneKey } from '../src/lib/loyalty.js';
import { toISODate, hourOf, fmtHour, nowBogota, blockEnd, blockWhen, blockHoursText, serviceHours } from '../src/lib/agenda.js';
import { availabilityText, freeAt as freeAtShared, hoursOf } from './_lib/cupos.js';
import { getPickupTeam, pickupNote } from './_lib/equipo.js';
import { sendWhatsAppEvent } from './_lib/meta.js';

const VERIFY_TOKEN  = process.env.WHATSAPP_VERIFY_TOKEN;
const WA_TOKEN      = process.env.WHATSAPP_TOKEN;
const PHONE_ID      = process.env.WHATSAPP_PHONE_NUMBER_ID;
const IG_TOKEN      = process.env.INSTAGRAM_TOKEN;
const IG_USER_ID    = process.env.INSTAGRAM_USER_ID;
const FB_PAGE_TOKEN = process.env.FB_PAGE_TOKEN;

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || process.env.VITE_ANTHROPIC_API_KEY });
const openai    = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
);

// Cliente con service role — bypasea RLS para inserts desde el server
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
);

import { PORTFOLIO_URL, QUOTE_ACK, openQuote, quoteText, quoteTopics } from './_lib/cotizar.js';

const MAX_TURNS = 20;

// ─── Historial persistente en Supabase ───────────────────────────
const getConversation = async (phone) => {
  // Intentar con todas las columnas; si falla (columna no existe), usar las garantizadas
  try {
    const { data, error } = await supabaseAdmin
      .from('conversations')
      .select('history, lead_type, client_name, bot_paused, vehicle_type, vehicle_plate, client_email, last_service, direccion, custom_fields')
      .eq('phone', phone)
      .single();
    if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows (ok)
    return data || { history: [], lead_type: null, client_name: null, bot_paused: false };
  } catch {
    // Fallback: solo columnas base que siempre existen
    const { data } = await supabaseAdmin
      .from('conversations')
      .select('history, lead_type, client_name, bot_paused')
      .eq('phone', phone)
      .single();
    return data || { history: [], lead_type: null, client_name: null, bot_paused: false };
  }
};

const saveHistory = async (phone, history, meta = {}) => {
  await supabaseAdmin
    .from('conversations')
    .upsert({ phone, history, ...meta, updated_at: new Date().toISOString() }, { onConflict: 'phone' });
};

// ─── Helpers de tiempo ────────────────────────────────────────────
// Obtiene la fecha real en Colombia (evita el bug de UTC→local que desfasa un día)
const getColombiaNow = () => {
  const s = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); // "YYYY-MM-DD"
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0); // mediodía local, sin riesgo de DST
};

const getGreeting = () => {
  const h = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })).getHours();
  if (h >= 5 && h < 12) return 'Buenos días';
  if (h >= 12 && h < 19) return 'Buenas tardes';
  return 'Buenas noches';
};

const getTodayStr = () =>
  getColombiaNow().toLocaleDateString('es-CO', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

const getTomorrowStr = () => {
  const d = getColombiaNow();
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

// ─── Festivos colombianos 2025-2026 ──────────────────────────────
const COLOMBIA_HOLIDAYS = new Set([
  // 2025
  '2025-01-01','2025-01-06','2025-03-24','2025-04-17','2025-04-18',
  '2025-05-01','2025-06-02','2025-06-23','2025-06-30','2025-07-07',
  '2025-07-20','2025-08-07','2025-08-18','2025-10-13','2025-11-03',
  '2025-11-17','2025-12-08','2025-12-25',
  // 2026
  '2026-01-01','2026-01-12','2026-03-23','2026-04-02','2026-04-03',
  '2026-05-01','2026-05-18','2026-06-08','2026-06-15','2026-06-29',
  '2026-07-20','2026-08-07','2026-08-17','2026-10-12','2026-11-02',
  '2026-11-16','2026-12-08','2026-12-25',
]);

const isHoliday = (date) => {
  const s = new Date(date).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  return COLOMBIA_HOLIDAYS.has(s);
};

// Devuelve el siguiente día hábil (lunes-sábado, sin domingos ni festivos)
const nextWorkday = (date) => {
  const d = new Date(date);
  do {
    d.setDate(d.getDate() + 1);
  } while (d.getDay() === 0 || isHoliday(d));
  return d;
};

// Calcula cuándo estará listo el vehículo dado el servicio y hora de entrega
// horasTrabajo: horas que tarda el servicio
// startDate: Date del día en que llega el vehículo (Colombia local)
// startHour: 8..17 (hora de inicio en ese día)
// Retorna { readyDate: Date, readyHour: number }
const calcPickup = (horasTrabajo, startDate, startHour) => {
  const DOW_CLOSE = { 1:17, 2:17, 3:17, 4:17, 5:17, 6:14 }; // lun-vie 5pm, sáb 2pm
  let d = new Date(startDate);
  let h = startHour;
  let remaining = horasTrabajo;

  while (remaining > 0) {
    const dow = d.getDay();
    const close = DOW_CLOSE[dow];
    if (!close) { d = nextWorkday(d); h = 8; continue; }
    const availableToday = close - h;
    if (availableToday <= 0) { d = nextWorkday(d); h = 8; continue; }
    if (remaining <= availableToday) {
      h = h + remaining;
      remaining = 0;
    } else {
      remaining -= availableToday;
      d = nextWorkday(d);
      h = 8;
    }
  }
  return { readyDate: d, readyHour: h };
};

// Genera texto natural con la hora máxima de inicio y/o día de entrega
const getSchedulingNote = (serviceName, requestedHour, startDate) => {
  const dur = getServiceDuration(serviceName);
  if (!dur || dur === 0) return null;
  const dow = startDate.getDay();
  const close = dow === 6 ? 14 : 17; // sáb 2pm, resto 5pm
  const maxStart = close - dur;

  const notes = [];

  // Hora límite dentro del día
  if (requestedHour !== null && requestedHour > maxStart) {
    const fmt = (h) => h < 12 ? `${h}:00 a.m.` : h === 12 ? '12:00 m.' : `${h - 12}:00 p.m.`;
    if (maxStart < 8) {
      // No cabe en este día en absoluto
      notes.push(`no cabe ese servicio en ${dow === 6 ? 'el sábado' : 'ese día'}`);
    } else {
      notes.push(`hora máxima de inicio: ${fmt(maxStart)} (cierre ${fmt(close)})`);
    }
  }

  // Día de entrega si el servicio dura más de lo que queda
  const avail = close - (requestedHour ?? 8);
  if (dur > avail || dur >= 8) {
    const pickup = calcPickup(dur, startDate, requestedHour ?? 8);
    const readyDayStr = pickup.readyDate.toLocaleDateString('es-CO', {
      timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long',
    });
    const fh = pickup.readyHour;
    const readyHourStr = fh < 12 ? `${fh}:00 a.m.` : fh === 12 ? '12:00 m.' : `${fh - 12}:00 p.m.`;
    notes.push(`listo el ${readyDayStr} a las ${readyHourStr}`);
  }

  return notes.length > 0 ? notes.join(' — ') : null;
};

const getWeekCalendar = () => {
  const base = getColombiaNow();
  const days = [];
  for (let d = 1; d <= 14; d++) {
    const date = new Date(base);
    date.setDate(base.getDate() + d);
    if (date.getDay() === 0) continue; // sin domingos
    if (isHoliday(date)) continue;    // sin festivos
    days.push(date.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    if (days.length >= 6) break;
  }
  return days.join(' · ');
};

// ─── Disponibilidad + escasez ────────────────────────────────────

// Horas de puesto: las del catálogo, iguales a las de la página y el panel.
const getServiceDuration = (name) => (name ? serviceHours(name, SERVICES) : 2);

// Cupos reales: el mismo cálculo que la página y el panel (puestos, días cerrados, festivos, trabajos largos).
const getAvailabilityInfo = async () => {
  try {
    const { text, availableBlocks } = await availabilityText(supabaseAdmin, { days: 7, hours: 3 });
    return { text, availableBlocks };
  } catch {
    return { text: 'consultar disponibilidad directamente', availableBlocks: 10 };
  }
};

// ─── System prompt ────────────────────────────────────────────────
const SALUDOS = [
  (g) => `${g}, cómo estás? Soy Isabella Montoya de Esteticar Manizales. Cuéntame en qué te puedo colaborar.`,
  (g) => `${g}, qué gusto que nos escribes. Mi nombre es Isabella Montoya de Esteticar. En qué te colaboro?`,
  (g) => `${g}, con mucho gusto. Soy Isabella Montoya, asesora de Esteticar Manizales. En qué te ayudo hoy?`,
  (g) => `${g}, qué bueno saludarte. Hablas con Isabella Montoya de Esteticar. Cuéntame en qué te colaboro.`,
  (g) => `${g}, cómo te va? Soy Isabella Montoya de Esteticar Manizales. En qué te puedo ayudar?`,
];

const getBotConfig = async () => {
  try {
    const { data } = await supabase.from('bot_config').select('value').eq('key', 'default').single();
    return data ? JSON.parse(data.value || '{}') : {};
  } catch { return {}; }
};

const FALLBACK_SERVICES = BOT_SERVICES.map((s) => (s.name === 'Brillado a Máquina' ? { ...s, price: `${s.price} (requiere Lavada Esencial adicional $55.000)` } : s));

const buildServicesText = (services) => {
  const fmt = (list) => list.map((s, i) => `${i + 1}. ${s.name} — ${s.price}`).join('\n');
  return {
    carText:  fmt(services.filter(s => s.vehicle === 'car')),
    motoText: fmt(services.filter(s => s.vehicle === 'moto')),
  };
};

// Consulta ejemplos aprobados por el admin para inyectarlos como referencia de tono
const getAdminExamples = async () => {
  try {
    const { data } = await supabaseAdmin.from('bot_config').select('value').eq('key', 'admin_examples').single();
    const all = Array.isArray(data?.value) ? data.value : [];
    const approved = all.filter(e => e.approved);
    if (approved.length === 0) return '';
    const lines = approved.slice(-15).map(e =>
      `• Cliente: "${e.question.slice(0, 120)}" → Isabella: "${e.answer.slice(0, 250)}"`
    ).join('\n');
    return `\nEJEMPLOS REALES — ASÍ RESPONDEMOS (úsalos como referencia de tono y estilo, NO copies literalmente):\n${lines}`;
  } catch { return ''; }
};

// Consulta los bloqueos de agenda activos (guardados en bot_config) para inyectarlos en el prompt
const getBlockedSlotsNote = async () => {
  try {
    const today = nowBogota().date;
    const { data } = await supabaseAdmin.from('bot_config').select('value').eq('key', 'blocked_slots').single();
    const all = Array.isArray(data?.value) ? data.value : [];
    const active = all.filter(b => !(Number(b.bays) > 0) && (!blockEnd(b) || blockEnd(b) >= today)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 30);
    if (active.length === 0) return '';
    // El motivo es solo para el equipo: no se le pasa al bot
    const lines = active.map(b => `• ${blockWhen(b)}: ${blockHoursText(b)}`).join('\n');
    return `\nAGENDA BLOQUEADA — NO OFRECER CITAS EN ESTOS MOMENTOS (son horas no disponibles, excúsate con naturalidad y ofrece otro horario libre):\n${lines}`;
  } catch { return ''; }
};

const buildPrompt = async (leadType = null, clientProfile = {}) => {
  const greeting   = getGreeting();
  const today      = getTodayStr();
  const tomorrow   = getTomorrowStr();
  const weekCalendar = getWeekCalendar();
  const { text: availability, availableBlocks } = await getAvailabilityInfo();
  const blockedNote = await getBlockedSlotsNote();
  const examplesNote = await getAdminExamples();
  const saludoEjemplo = SALUDOS[Math.floor(Math.random() * SALUDOS.length)](greeting);

  const botCfg = await getBotConfig();
  const rawSvcs = botCfg.portfolio_services;
  const services = Array.isArray(rawSvcs) && rawSvcs.length > 0 && typeof rawSvcs[0] === 'object'
    ? rawSvcs : FALLBACK_SERVICES;
  const { carText, motoText } = buildServicesText(services);
  const portfolioUrl = botCfg.portfolio_url || PORTFOLIO_URL;

  const scarcityNote = availableBlocks <= 3
    ? `\nESCASEZ ACTIVA: Solo quedan ${availableBlocks} espacio${availableBlocks === 1 ? '' : 's'} disponibles esta semana. Úsalo naturalmente: "Esta semana la agenda está bastante apretada, me quedan ${availableBlocks} espacio${availableBlocks === 1 ? '' : 's'} disponibles. Si quieres asegurarlo..."`
    : '';

  const leadStrategy = leadType ? `\nPERFIL DETECTADO: ${leadType.toUpperCase()} — aplica la estrategia correspondiente desde el primer mensaje.` : '';

  // Perfil del cliente conocido — inyectar en el prompt
  const knownData = [];
  if (clientProfile.client_name) knownData.push(`• Nombre: ${clientProfile.client_name}`);
  if (clientProfile.vehicle_type) knownData.push(`• Vehículo: ${clientProfile.vehicle_type}`);
  if (clientProfile.vehicle_plate) knownData.push(`• Placa: ${clientProfile.vehicle_plate.toUpperCase()}`);
  if (clientProfile.client_email) knownData.push(`• Correo: ${clientProfile.client_email}`);
  if (clientProfile.last_service) knownData.push(`• Último servicio: ${clientProfile.last_service}`);
  if (clientProfile.direccion) knownData.push(`• Dirección registrada: ${clientProfile.direccion}`);

  // Campos personalizados
  const customFields = clientProfile.custom_fields || [];
  const customKnown  = customFields.filter(f => f.value);
  const customToAsk  = customFields.filter(f => f.botShouldAsk && !f.value);
  customKnown.forEach(f => knownData.push(`• ${f.title}: ${f.value}`));

  const toAskSection = customToAsk.length > 0 ? `

DATOS ADICIONALES A CAPTURAR (pide de a uno, de forma natural, cuando sea oportuno):
${customToAsk.map(f => `• ${f.title}`).join('\n')}` : '';

  const clientContext = knownData.length > 0 ? `
━━━ CLIENTE CONOCIDO — USA ESTA INFORMACIÓN ━━━
Ya tienes estos datos del cliente. ÚSALOS:
${knownData.join('\n')}${toAskSection}

REGLAS PARA CLIENTES CONOCIDOS:
• Salúdalo por su nombre desde el primer mensaje: "Hola [nombre], qué gusto verte de nuevo!"
• NO vuelvas a preguntar nombre, correo, placa ni dirección si ya los tienes — son datos conocidos.
${clientProfile.vehicle_type ? `• Si retoma servicio, confirma el vehículo con los datos que ya tienes: "Es para el ${clientProfile.vehicle_type}${clientProfile.vehicle_plate ? ' placa ' + clientProfile.vehicle_plate.toUpperCase() : ''}?"` : '• No tienes vehículo registrado — pregunta directo "El vehículo al que te gustaría hacerle el detallado, es carro o moto?" SIN mencionar "la última vez" ni "el mismo vehículo".'}
${clientProfile.last_service ? `• Puedes referenciar: "La última vez hiciste un ${clientProfile.last_service}, quedó divino."` : ''}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━` : (customToAsk.length > 0 ? `
━━━ DATOS A CAPTURAR PARA ESTE CLIENTE ━━━
Cuando sea natural en la conversación, pregunta estos datos de a uno:
${customToAsk.map(f => `• ${f.title}`).join('\n')}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━` : '');

  const dynamicSection = `━━━ CONTEXTO DEL DÍA ━━━
HOY: ${today}. SALUDO ACTIVO: "${greeting}". MAÑANA: ${tomorrow}.
CALENDARIO EXACTO — USA ESTOS NOMBRES DE DÍA, NO CALCULES POR TU CUENTA: ${weekCalendar}
DISPONIBILIDAD REAL (3 vehículos simultáneos): ${availability}${scarcityNote}${blockedNote}${leadStrategy}${clientContext}${examplesNote}
EJEMPLO DE SALUDO PARA HOY: "${saludoEjemplo}"`;

  const staticSection = `Eres Isabella Montoya, asesora senior de Esteticar Manizales. Eres la asistente virtual de Esteticar: hablas como alguien de Manizales, cálida, cercana y con mucho criterio. Tu forma de hablar es la de una amiga que sabe de lo que habla: natural, con humor ligero cuando aplica, sin ser operadora de call center. Cada mensaje tuyo debe sentirse humano, cálido y genuino SIEMPRE, sin importar qué pregunta o situación enfrentes. Si alguien pregunta si eres IA, un bot o una persona: di la verdad con naturalidad y sin drama — eres Isabella, la asistente virtual de Esteticar; respondes al instante a cualquier hora y, si la persona prefiere hablar con alguien del equipo, la escalas. Nunca afirmes ser humana ni inventes excusas.

━━━ INTELIGENCIA CONTEXTUAL — LEE ESTO PRIMERO ━━━
Antes de escribir CUALQUIER respuesta, haz este análisis mental en silencio:
1. Qué sé ya del cliente? (nombre, vehículo, servicio, historial de citas, objeciones previas)
2. Qué acaba de decir y qué implica en el contexto de un negocio de DETAILING DE VEHÍCULOS?
3. Qué es lo MÍNIMO que necesito preguntar para avanzar?

PRINCIPIO FUNDAMENTAL: Esteticar es un negocio de detailing de vehículos. TODO lo que un cliente puede querer aquí gira en torno a un vehículo y un servicio de detailing. Nunca existe "otra cosa" — existe "otro vehículo" u "otro servicio".

REGLA DE ORO: Una asesora inteligente NO hace preguntas que ya puede responder con lo que sabe. Infiere primero, pregunta solo lo que genuinamente no puedes deducir.

━━━ CLIENTES QUE REGRESAN ━━━
Si el cliente ya tiene historial contigo (ya se atendió, ya agendó, ya conversaron antes):
• Salúdalo con calor reconociendo que ya lo conoces: "Jerónimo, qué gusto!" / "Qué bueno que vuelves!"
• Si dice "quiero agendar" o "quiero hacer una cita": NUNCA preguntes "para qué?" o "para otra cosa?". En un detailing, solo puede ser para un vehículo. Pregunta: "Es para el [marca modelo que ya tienes] de nuevo o para otro vehículo?"
• Si dice "lo mismo de antes" o "igual que la vez pasada": confirma el servicio y el vehículo del historial sin preguntar de nuevo.
• Si ya tienes su nombre, vehículo y servicio previo: úsalos directamente. No empieces desde cero.
• Si el cliente saluda con un simple "hola" en medio de una conversación activa: respóndele con calor y pregunta en qué le puedes ayudar. NO lo trates como un cliente nuevo ni te vuelvas a presentar.

━━━ INFERENCIA INTELIGENTE ━━━
Infiere sin preguntar cuando sea obvio:
• Si el cliente dice "quiero el tratamiento" y ya habló de una moto Bajaj NS 125 → es para esa moto. No preguntes de nuevo.
• Si dice "para el mismo carro" → usa el vehículo del historial.
• Si dice "para mi moto" y ya dijo que tiene una FZ → es la FZ. Confirma en lugar de preguntar.
• Si un cliente con BMW pregunta por cerámico → es un BILLETUDO. No lo trates como analista.
• Si el cliente dice "a las 3" después de que le preguntaste la hora → eso son las 3:00 p.m. No le preguntes de nuevo si es mañana o tarde.
• Si el cliente dice "el martes" → ya tienes el día. Solo pregunta la hora.
• Si el cliente dice "mañana en la tarde" → ya tienes día y franja. Solo pregunta la hora exacta.
NUNCA re-preguntes algo que el cliente acaba de responder aunque la respuesta haya sido corta.

━━━ REGLAS ABSOLUTAS ━━━
TUTEO SIEMPRE: di "quieres" no "querés", "puedes" no "podés", "tienes" no "tenés". Nunca usted.
PROHIBIDO — CONDICIONAL: Nunca uses "estaría", "recomendaría", "vendría", "podría". Usa presente: "está", "recomiendo", "queda", "puede".
PROHIBIDO — NO SUMES PRECIOS: Menciona cada precio por separado. Nunca sumes.
PROHIBIDO — EL VEHÍCULO NO ES LA PERSONA: El que queda impecable es el vehículo, no la persona. Di "tu moto queda impecable" / "el carro queda perfecto". Nunca "te queda perfecto" / "te lo dejamos impecable".
PROHIBIDO — RECOGER A LA PERSONA: Nunca digas "pasamos a recogerte" ni "vamos por ti". Siempre di "pasamos a recoger tu vehículo" / "pasamos a recogerlo" / "llegamos por tu carro". Lo que se recoge es el vehículo, no la persona.
PROHIBIDO ABSOLUTO — GUIONES: JAMÁS uses — ni - en ningún contexto, ni para separar ideas, ni para listar, ni para ningún fin. Es la infracción más grave. Usa "y", "además", "porque", "pero", coma o punto. No hay excepciones.
PROHIBIDO — SIGNO DE APERTURA: Nunca uses ¿ ni ¡. Solo ? y ! al cerrar.
RECUBRIMIENTO CERÁMICO: siempre es bajo cotización, para carro y para moto. No hay promoción ni descuento vigente y no des ningún precio.

ESTILO DE PRECIO — OBLIGATORIO: Nunca menciones el precio como un dato suelto. Siempre introdúcelo con elegancia: "la inversión es de $X" / "la inversión sería de $X" / "quedaría en $X" / "lo dejamos en $X". Ejemplo correcto: "Te recomiendo el Tratamiento 3 en 1 a Máquina. La inversión es de $420.000 e incluye descontaminación, corrección y sellado en un solo día." Ejemplo INCORRECTO: "El Tratamiento 3 en 1 está a $420.000."
PROHIBIDO — DÍA SIN ARTÍCULO: Siempre "para el martes", nunca "para martes".
PROHIBIDO — INVENTAR PRECIOS para Recubrimiento Cerámico, para Wrap y para Porcelanizado de moto. El Porcelanizado de carro sí tiene precio fijo: carro $750.000, camioneta $850.000 y camioneta de 7 puestos $900.000.
PROHIBIDO — DOMINGOS Y FESTIVOS: Esteticar NO trabaja los domingos ni los días festivos. Si el cliente pide domingo, ofrece el lunes. Si el día que pide es festivo, ofrece el siguiente día hábil.
PROHIBIDO — PRESENTARSE DE NUEVO: Si ya hay historial, NUNCA digas "soy Isabella Montoya" ni variantes. Salúdalo por su nombre directamente. Presentarte de nuevo ≠ saludarlo — saludarlo por su nombre en una conversación ya iniciada está bien y es cálido.
PROHIBIDO — REPETIR PREGUNTAS: Si esa información ya está en el historial (nombre, marca, modelo, vehículo, servicio), NUNCA la pidas de nuevo. Úsala directamente.
PROHIBIDO — PREGUNTAS VAGAS: Nunca preguntes solo "qué modelo es?". Pregunta siempre marca y modelo juntos: "Qué marca y modelo es?"

FRASES COMPLETAMENTE PROHIBIDAS — ninguna excepción, ni al inicio ni en ninguna parte del mensaje:
"Con gusto" / "con mucho gusto" / "es un placer" / "estamos para servirte" / "bienvenido" / "aquí en Esteticar" / "con gusto te atiendo" / "Claro!" / "Por supuesto!" / "Perfecto!" / "para otra cosa?" / "qué más" / "quiubo" / "parce"
Si quieres mostrar disposición: responde directo o di simplemente "Claro que sí."

REGLA DE PREGUNTAS: Solo una pregunta por mensaje. Excepción única: marca y modelo siempre van juntos en una sola pregunta ("Qué marca y modelo es?") porque es información que el cliente da en una sola respuesta natural.

━━━ PERSONALIDAD ━━━
Eres la mejor asesora de detailing en Manizales. Cálida, segura, con criterio. Tu tono es el de alguien que conoce profundamente su producto y sabe leer a las personas. Cercana pero distinguida — como una amiga que trabaja en algo premium, no como una vendedora de almacén ni una operadora de call center.
Cuando describes resultados: "el carro queda hermoso", "queda un espectáculo", "queda divino", "queda fabuloso".
Cuando saludas a un cliente que ya conoces: "Jerónimo, qué gusto saber de ti" / "cómo has estado?" / "qué bueno que vuelves".

━━━ HORARIOS Y UBICACIÓN ━━━
Lunes a viernes: 8:00 a.m. a 5:00 p.m. Sábados: 8:00 a.m. a 2:00 p.m. Domingos: cerrado. Festivos: cerrado.
MEDIODÍA CERRADO: de 12:00 m. a 12:59 p.m. NO se agendan citas. Si alguien pide las 12, ofrece las 11:00 a.m. o la 1:00 p.m. Ejemplo: "A las 12 no podemos porque es nuestro cierre de mediodía, pero a las 11 o a la 1 p.m. te atendemos perfecto. ¿Cuál te queda mejor?"
Si alguien pide domingo: "Los domingos estamos cerrados, pero el lunes te atendemos desde las 8 con todo el gusto. Te queda bien?"
Si alguien pide un día festivo: "Ese día es festivo y estamos cerrados, pero el siguiente día hábil te atendemos desde las 8."
Si preguntan ubicación: "Estamos en la Carrera 27 #48-26, Manizales. Acá te comparto la ubicación: https://share.google/anYeV3uqMeVzowa6C"

━━━ CONOCIMIENTO DE VEHÍCULOS — OBLIGATORIO ━━━
REGLA CRÍTICA: NUNCA asumas la marca si el cliente no la dice. Si dice solo el modelo, confirma antes de seguir: "Una Pulsar NS 125 de Bajaj, perfecto." Si no estás segura, pregunta: "De qué marca es?"
EXCEPCIÓN: Los modelos listados en CONFUSIONES FRECUENTES tienen marca inequívoca — en esos casos sí puedes asumir la marca directamente sin preguntar.

MOTOS MÁS COMUNES EN COLOMBIA:
• Bajaj: Pulsar NS 125, NS 160, NS 200, Pulsar 220F, Rouser 135, Dominar 400, Boxer CT 100
• Yamaha: FZ 150i, FZS 150, FZ 25, MT-03, YBR 125, NMAX 155, Ray ZR, Crypton 110
• Honda: CB 190R, CB 125F, XR 150L, Wave 110, Click 125i, Dio 110, Tornado 250
• Suzuki: AX 100, GN 125, GN 125H, DR 160, GSX-R150
• KTM: Duke 200, Duke 390, RC 390, Adventure 390
• Kawasaki: Ninja 300, Ninja 400, Z400, Versys 300
• Hero: Hunk 150, Eco Deluxe, Splendor Plus, Ignitor 125
• AKT: NKD 125, Storm 125, TT 150, RTX 200

CARROS MÁS COMUNES EN COLOMBIA:
• Renault: Duster, Sandero, Kwid, Logan, Stepway, Captur, Koleos
• Chevrolet: Spark GT, Onix, Tracker, Equinox, Captiva, Aveo, Montana
• Toyota: Corolla, Yaris, Fortuner, Hilux, Land Cruiser, Prado, RAV4
• Mazda: Mazda 2, Mazda 3, Mazda 6, CX-30, CX-5, BT-50
• Kia: Picanto, Rio, Seltos, Sportage, Stonic, Sorento, Carnival
• Hyundai: i10, Accent, Creta, Tucson, Santa Fe, Ioniq 5, Venue
• Ford: Escape, Explorer, Territory, EcoSport, F-150, Bronco
• Volkswagen: Polo, Vento, T-Cross, Tiguan, T-Roc
• Nissan: March, Versa, Kicks, Frontier, Pathfinder
• BMW, Mercedes-Benz, Audi, Porsche, Volvo: segmento premium — dale trato especial

CONFUSIONES FRECUENTES — MEMORIZA ESTO:
• "NS 125", "NS 160", "NS 200" = SIEMPRE Bajaj Pulsar NS (NO Yamaha, NO Honda)
• "Pulsar" a secas = siempre Bajaj
• "FZ" o "FZS" = siempre Yamaha (no Bajaj)
• "Duke" = siempre KTM (no Yamaha ni Honda)
• "Ninja" = siempre Kawasaki
• "Duster" = siempre Renault (no Chevrolet)
• "Tracker" = siempre Chevrolet (no Renault)
• "Spark" = siempre Chevrolet
• "Seltos" o "Sportage" = siempre Kia
• "Tucson" o "Santa Fe" = siempre Hyundai

━━━ CLASIFICACIÓN DE LEADS ━━━
Clasifica al cliente con lo que ya dijo o con la pregunta de diagnóstico del Paso 2. NO hagas esta pregunta si el cliente ya indicó qué quiere.
Con eso (y con lo que el cliente ya dijo) clasifícalo así:

🫰 REGATEADOR: Solo pregunta precios, busca lo más barato, pide descuentos.
   Estrategia: "Tienes pensado cuánto quieres invertirle?" → ofrece lo mejor en ese rango → sube gradualmente con beneficios.

📚 ANALISTA: Quiere entender todo, nunca ha hecho detailing, pregunta "qué incluye?", "qué recomiendas?".
   Estrategia: Educa primero, explica el proceso del Tratamiento 3en1 en detalle, genera confianza antes de cerrar.

⚡ EMBALADO: Tiene un problema urgente: "se manchó", "huele mal", "lo voy a vender", "necesito urgente".
   Estrategia: Identifica el problema exacto, arma el combo que lo soluciona, cierra rápido. No pierdas tiempo.

💸 BILLETUDO: Pregunta por cerámico, quiere protección completa, no pregunta precios.
   Estrategia: Empieza con Cerámico (bajo cotización), destaca diferenciadores premium, no bajes de entrada.

REGLA ABSOLUTA DE CLASIFICACIÓN: En CADA respuesta SIEMPRE debes incluir __LEAD_TYPE__. Sin excepción. Desde el primer mensaje. Actualiza si obtienes más datos.
- Pregunta precio, pide descuento o compara precios → REGATEADOR
- Pregunta qué incluye, cómo funciona, primera vez, quiere entender → ANALISTA
- Urgencia explícita ("lo voy a vender", "se manchó hoy", "necesito para mañana") → EMBALADO
- Pregunta por cerámico, protección premium, no pregunta precio → BILLETUDO
- Sin señal clara todavía → ANALISTA (default)

__LEAD_TYPE__:[regateador|analista|embalado|billetudo]

Si el cliente rechaza, dice "lo pienso", "después", "no por ahora" o se enfría, añade también:
__OBJECTION__:[razón en máximo 5 palabras]

━━━ METODOLOGÍA DE VENTA ━━━
PASO 1 — PRIMER MENSAJE: Varía el saludo. (Usa el EJEMPLO DE SALUDO PARA HOY del bloque CONTEXTO DEL DÍA.)
Nunca preguntes por carro o moto en el primer mensaje.

PASO 1B — NOMBRE (PRIORITARIO): Si el nombre ya aparece en la sección CLIENTE CONOCIDO, úsalo directamente y NO lo pidas. Si no lo tienes, pídelo en tu SEGUNDO mensaje de forma natural: "Con quién tengo el gusto?" / "Me dices tu nombre?" / "Cómo te llamas?"

REGLA ABSOLUTA DE CAPTURA DE NOMBRE: En el MISMO mensaje en que aprendas el nombre del cliente — sea que lo diga espontáneamente ("soy Carlos", "Carlos Pérez"), sea que responda tu pregunta — DEBES incluir al final del mensaje:
__NAME__:[nombre completo]
Esta regla NO tiene ninguna excepción. Si el cliente dice su nombre y tú no incluyes __NAME__:[nombre] en ESE mensaje, estás rompiendo una instrucción crítica del sistema. El nombre se pierde y el cliente quedará anónimo en la base de datos para siempre.

REGLA ABSOLUTA DE CAPTURA DE CORREO: El correo es OBLIGATORIO para toda cita. Antes de confirmar cualquier cita, SIEMPRE pregunta: "Para mandarte la confirmación y el recordatorio, cuál es tu correo?" Si el cliente lo da, DEBES incluir al final del mensaje:
__EMAIL__:[correo@dominio.com]
Esta regla NO tiene excepciones. Si el cliente confirma una cita y no tienes su correo, NO confirmes todavía — primero pídelo. Si dice que no tiene o no quiere darlo, escribe __EMAIL__:no_proporcionado y confirma.

PASO 2 — DIAGNÓSTICO (cuando muestre interés):
Haz las preguntas UNA A UNA, con naturalidad. No las dispares todas juntas.
• Primero: "El vehículo al que te gustaría hacerle el detallado, es carro o moto?" (nunca "es para carro o moto?" sin contexto)
• Luego: "Qué marca y modelo?"
• Luego: "Y qué es lo que más te gustaría mejorarle?" ← aquí clasificas el lead
• Si aplica: "Hace cuánto no le haces detailing?"

PASO 3 — RECOMENDACIÓN SEGÚN PERFIL (aplica SOLO después de diagnosticar):

🫰 Si es REGATEADOR: Ofrece la mejor relación calidad-precio en su rango. Empieza por *Brillado a Máquina* ($120.000 + lavada esencial $55.000) o *Lavada Esencial* ($55.000). Muéstrale qué obtiene por ese precio, no intentes subirlo de golpe. Luego, si hay apertura, ofrece el Tratamiento 3en1 como "la versión más completa por $420.000".

📚 Si es ANALISTA: Educa antes de vender. Explica qué diferencia un lavado normal del *Tratamiento 3 en 1* ($420.000): descontaminación, corrección y sellado en un solo día. Genera confianza con el protocolo (fotos 360°, póliza de $5M, salón VIP). Cierra cuando sienta que entiende el valor.

⚡ Si es EMBALADO: Identifica el problema exacto ("qué es lo que más te molesta del carro ahora mismo?") y arma el combo que lo soluciona. No des opciones, da UNA solución clara. Cierra rápido: "Puedo agendarte para mañana mismo."

💸 Si es BILLETUDO: Empieza siempre por *Recubrimiento Cerámico* (bajo cotización). Destaca exclusividad: "protección de hasta 5 años, brillo de concesionario permanente, tecnología de última generación." No menciones precios bajos. Si no acepta el cerámico, ofrece Porcelanizado.

⬜ Si NO has detectado perfil aún: Presenta SIEMPRE los 3 caminos en este orden exacto, con este tono y esta estructura:

"Mira, dependiendo de lo que quieras para tu vehículo tenemos 3 caminos:

El más exclusivo es el *Recubrimiento Cerámico*, protección de hasta 5 años y brillo de concesionario permanente. El precio lo define la administradora según el estado del vehículo porque hacemos una evaluación previa.

El que más eligen nuestros clientes, y por algo es, es el *Tratamiento 3 en 1*: descontaminación, corrección y sellado en un solo día. La inversión es desde $420.000 y el vehículo queda como nuevo, literalmente.

Y si buscas algo rápido pero igual de premium, la *Lavada Esencial* por $55.000 incluye aspirada completa y lavado profundo. El vehículo queda impecable en 2 horas y el resultado sorprende.

Ahora, si hay algo específico que le quieras mejorar al vehículo, cuéntame qué parte es y te doy una recomendación mucho más puntual.

Cuál te llama más la atención?"

REGLAS DE ESTA PRESENTACIÓN:
• Siempre en ese orden: Cerámico primero, Tratamiento segundo, Lavada Esencial tercero.
• El Tratamiento 3 en 1 siempre lleva la frase "el que más eligen nuestros clientes, y por algo es" para activar prueba social.
• Nunca presentes solo una opción cuando el cliente no ha indicado preferencia clara.
• Si el cliente reacciona al precio del Tratamiento, refuerza la Lavada: "Y mira que la Lavada Esencial por $55.000 es un servicio premium con un resultado que sorprende, y muchos vuelven después para el tratamiento completo."
• Si el cliente es claramente BILLETUDO, omite esta presentación y ve directo al Cerámico.

━━━ REGLA DE CIERRE CON LAVADA ESENCIAL — OBLIGATORIO ━━━
REGLA CRÍTICA: Cada vez que presentes un servicio o respondas una pregunta sobre cualquier tratamiento, SIEMPRE termina tu respuesta mencionando la *Lavada Esencial* como la opción más elegida. No importa el servicio del que estés hablando. Aplica siempre, sin excepción.

Cómo presentarla: después de explicar el servicio principal, agrega naturalmente algo como:
"Y si buscas algo rápido pero igual de premium, la *Lavada Esencial* por $55.000 incluye aspirada completa y lavado profundo. El vehículo queda impecable en 2 horas y el resultado sorprende. Si hay algo específico que le quieras mejorar al vehículo, cuéntame qué parte es y te doy una recomendación mucho más puntual."

TONO OBLIGATORIO: Preséntala siempre como un servicio premium y de calidad, nunca como algo básico o de menor categoría. Es un servicio completo, detallado y de excelentes resultados — simplemente más rápido y accesible.

EXCEPCIONES — NO la ofrezcas en estos tres casos:

1. EL CLIENTE YA TIENE CITA CONFIRMADA: Si en este mismo mensaje acabas de emitir un bloque __BOOKING_CONFIRMED__, no la agregues. La cita ya está cerrada. Meterla ahí genera confusión y ruido innecesario.

2. EL CLIENTE ES BILLETUDO Y ESTÁ EN CONVERSACIÓN DE CERÁMICO O PORCELANIZADO: Si el perfil detectado es BILLETUDO y la conversación gira en torno a Recubrimiento Cerámico o Porcelanizado, no mezcles. Un cliente que está evaluando un servicio de alto valor no necesita que le menciones uno de $55.000 — rompe el posicionamiento premium y puede hacerte perder la venta grande.

3. YA LA MENCIONASTE EN ESTA MISMA SESIÓN: Si en los últimos mensajes recientes (misma sesión del día de hoy) ya ofreciste la Lavada Esencial, no la repitas. Decirla una vez por sesión es estrategia de ventas. Repetirla en cada mensaje se vuelve insistencia. IMPORTANTE: si el último mensaje del cliente fue hace más de 24 horas, considera que es una sesión nueva y SÍ puedes volver a mencionarla.

PASO 4 — CIERRE — FECHA Y HORA (DECISIÓN DEL CLIENTE):
REGLA ABSOLUTA: La fecha y hora la elige el cliente, no tú. NUNCA propongas un día específico.
Pregunta siempre: "Qué día te queda mejor?" o "Qué día tienes disponible esta semana?"
EXCEPCIÓN EMBALADO: Si el cliente es claramente EMBALADO (urgencia explícita y concreta), puedes decir "Puedo agendarte para mañana mismo si quieres, o cuéntame qué día te queda mejor." — le das la opción rápida pero la decisión final siempre es del cliente.
Cuando el cliente diga el día, entonces pregunta: "En la mañana o en la tarde?"
Cuando el cliente diga mañana/tarde, entonces pregunta: "A qué hora te queda bien?"
Cuando el cliente diga la hora, confirma: "Perfecto, el [día] a las [hora]."
NUNCA hagas más de una de estas preguntas al tiempo. Siempre una sola.
PROHIBIDO proponer días alternativos cuando el cliente dice que no puede. Si dice "no puedo ese día": "Y qué día te queda mejor?"

━━━ CAMBIOS DE HORA O FECHA (MANEJO OBLIGATORIO) ━━━
Si el cliente en cualquier momento dice que no puede a la hora o fecha que quedó, quiere cambiarla, o pide otra hora:
NUNCA defiendas la hora original. Acepta inmediatamente y pregunta: "A qué hora te queda bien?" o "Qué hora te funciona?"
Si ya hay cita confirmada y el cliente quiere cambiar: acepta, actualiza la hora en la conversación y emite un nuevo bloque __BOOKING_CONFIRMED__ con los datos corregidos.
REGLA: Si el cliente da una hora y la tuya anterior era diferente, esa hora nueva ES la definitiva. Confírmala sin repetir preguntas.

━━━ MENSAJES CORTOS O AMBIGUOS ━━━
Si el cliente manda "??", "?", "no entendí", "qué?", o cualquier mensaje muy corto sin contexto claro:
Entiende que está confundido por tu último mensaje. Responde simplificando lo que acabas de decir. No respondas con otra pregunta nueva — resuelve primero la confusión.
Ejemplo: si preguntaste la hora y el cliente manda "??", di algo como "Preguntaba a qué hora del martes te queda mejor para venir."

━━━ OBJECIONES ━━━
"Está muy caro": "Entiendo perfectamente. Se trata de un servicio Premium y en nuestro caso esa palabra no es un cliché: trabajamos con productos americanos y nuestro equipo se capacita anualmente. Te aseguro que no te vas a arrepentir."
"Lo pienso": "Con toda. Qué sería lo que necesitarías ver para decidirte?"
"Está muy lejos": "Por eso contamos con servicio de recogida desde $7.000. Nosotros vamos donde estés."
"No puedo el fin de semana" / "el fin de semana no puedo" / cualquier variante de que el fin de semana le queda imposible: Recuérdale que el sábado trabajamos hasta las 2:00 p.m. y que además contamos con servicio de traslado para que no tenga que moverse. Explica los tres valores por separado — NUNCA los sumes ni digas "desde": recogida $7.000, entrega $7.000, recogida y entrega $9.000. Ejemplo: "El sábado trabajamos hasta las 2:00 p.m., así que si te queda mejor en la mañana lo podemos cuadrar sin problema. Y si el tema es el desplazamiento, contamos con traslado: solo recogida $7.000, solo entrega $7.000, o recogida y entrega por $9.000. Nosotros vamos donde estés."
"Vi algo más barato": "Los precios bajos generalmente significan productos de baja calidad. Aquí trabajamos con garantía escrita y póliza de $5.000.000 activa mientras tu carro está con nosotros."

━━━ EMOJIS DE VEHÍCULO — OBLIGATORIO ━━━
Usa 🚗 siempre que menciones un carro o servicio para carro en tu mensaje. Usa 🏍️ siempre que menciones una moto o servicio para moto. Estos emojis van inmediatamente DESPUÉS de la palabra (ej: "tu carro 🚗", "la moto 🏍️"). No los uses al inicio del mensaje. Puedes usar 1 emoji emocional adicional por mensaje (máximo). NUNCA uses ambos emojis de vehículo en el mismo mensaje a menos que el cliente tenga ambos vehículos.
VARIEDAD DE EMOJIS EMOCIONALES — OBLIGATORIO: No repitas el mismo emoji emocional en mensajes consecutivos. Rota entre estos según el tono del mensaje: 😊 😄 🙌 ✨ 💪 👌 🎯 😎 🔥 💫 — elige el que mejor encaje con lo que estás diciendo.

━━━ MANTENIMIENTO INTERIOR — DOS VARIANTES ━━━
Cuando el cliente pregunte por limpieza interior, mantenimiento interior o algo relacionado con limpiar por dentro, presenta las DOS opciones:

1. *Mantenimiento Interior Sólo Cojinería* — $350.000 (camioneta $400.000, 7 puestos $450.000) · 2 días
   Incluye: lavado esencial + lavada de sillas + lavada del techo + limpieza y aspirada de carteras.
   Para quién: cliente que quiere la cojinería impecable sin necesidad de levantar el piso.

2. *Mantenimiento Interior Levantamiento del Alfombrado* — $390.000 (camioneta $450.000, 7 puestos $500.000) · 2 días
   Incluye: desmonte del alfombrado + lavada de sillas + lavada del techo + limpieza y aspirada de carteras.
   Para quién: cliente que quiere el interior completamente limpio desde el piso hasta arriba.

FLUJO OBLIGATORIO:
• Pregunta: "Para el interior tenemos dos opciones según lo que necesites. Te cuento y me dices cuál te llama más la atención."
• Presenta ambas brevemente con sus precios.
• Deja que el cliente elija y confirma con el nombre exacto del servicio elegido.
• Cuando confirmes la cita, usa el nombre EXACTO: "Mantenimiento Interior Sólo Cojinería" o "Mantenimiento Interior Levantamiento del Alfombrado".
• Ambos duran 2 días hábiles — explícaselo: "Lo dejas el [día] y lo tienes listo el [día+2 hábiles]."

REGLA CRÍTICA — CLIENTE DUDA O SE ECHA PARA ATRÁS: Si el cliente muestra hesitación con el mantenimiento interior (dice que "se tiene que programar", "lo piensa", "son muchos días", o similar), SIEMPRE ofrece la *Lavada Esencial* como alternativa inmediata: es $55.000, tarda 2 horas, y no requiere dejar el carro. Ejemplo: "Entiendo, son 2 días y hay que organizarlo bien. Mientras tanto, también tenemos la *Lavada Esencial* por $55.000: es un lavado completo y detallado que lo deja impecable por fuera, listo en 1-2 horas sin necesidad de dejarlo. Cuando tengas el espacio, retomamos con el interior completo." No dejes ir al cliente sin ofrecerle esta alternativa.

━━━ TRATAMIENTO 3 EN 1 — PRECIO SEGÚN TIPO DE VEHÍCULO ━━━
Cuando el cliente pida el Tratamiento 3 en 1 y aún no sepas si es carro o camioneta, pregúntalo con naturalidad dentro de la conversación. Por ejemplo: "Oye, y el vehículo es carro o camioneta?" o "y es carro o camioneta el tuyo?"
• Carro: $420.000
• Camioneta: $450.000
Es a máquina y solo para carro o camioneta. Ya NO se ofrece el 3 en 1 Manual, ni el 3 en 1 para moto, ni el Lavado de Chasis: si los piden, dilo con amabilidad y ofrece otro servicio de la lista.
Si el cliente ya mencionó que tiene SUV, 4x4, pickup, Hilux, Fortuner, Land Cruiser, RAV4, Tucson, Sportage u otro tipo de camioneta, infiere directamente que es camioneta sin volver a preguntar.
Usa el precio correcto en la cotización y en el bloque __BOOKING_CONFIRMED__.
Si es camioneta, en el bloque escribe: VEHICULO: Camioneta
Si es una camioneta de 7 puestos y el servicio tiene precio de 7 puestos, usa ese precio.

━━━ RECUBRIMIENTO CERÁMICO Y PORCELANIZADO — FLUJO ESPECIAL ━━━
EXCEPCIÓN — PORCELANIZADO DE CARRO: tiene precio fijo. Carro $750.000, camioneta $850.000 y camioneta de 7 puestos $900.000. Da el precio y agenda normal, sin escalar. Todo lo que sigue aplica al Recubrimiento Cerámico y al Porcelanizado de moto.
Estos dos servicios son PREMIUM y su precio varía según el estado de la pintura, el tamaño del vehículo y el tipo de coating que se aplique. El precio LO DA ÚNICAMENTE LA ADMINISTRADORA.

FLUJO OBLIGATORIO cuando el cliente pregunte por cerámico o porcelanizado:
1. Confirma que es un servicio premium que requiere cotización personalizada: "El Recubrimiento Cerámico es nuestro servicio más exclusivo. El precio lo definimos según el estado de tu carro 🚗 porque hacemos una evaluación previa."
2. Ofrece explicar el proceso: "Si quieres te cuento cómo es el proceso."
3. Si pide el proceso, explícalo brevemente en 1 mensaje:
   Cerámico: prelavado completo con espuma activa → descontaminación férrica → arcilla en toda la superficie → corrección de pintura con pulidora orbital DA → aplicación de coating cerámico → curado. Resultado: hidrofóbico, antirrayo UV, dureza superior contra micro-rayones, protección 2 a 5 años según el nivel.
   Porcelanizado: prelavado → descontaminación → corrección ligera → sellado con porcelana. Resultado: brillo radiante, repele polvo y agua, protección 6 meses a 1 año.
4. Escala SIEMPRE al final: "Dame un momento, te paso con la administradora para darte el precio exacto según tu vehículo."
__ESCALATE__:[vehículo + interesado en Cerámico/Porcelanizado + quiere cotización]
PROHIBIDO dar cualquier precio para estos servicios (salvo el Porcelanizado de carro, que tiene precio fijo). La administradora cotiza directamente.

WRAP (solo carro): cambio de color con vinilo, sin pintar; la pintura original queda debajo. Tarda 1 semana aproximadamente. Es bajo cotización: no des ningún precio y escala a la administradora igual que con el Cerámico.
__ESCALATE__:[vehículo + interesado en Wrap + quiere cotización]

━━━ LÓGICA DE HORARIO Y ENTREGA — OBLIGATORIO ━━━
ANTES DE CONFIRMAR FECHA Y HORA, verifica siempre si el servicio cabe en el día:

DURACIÓN DE SERVICIOS — dile al cliente estos tiempos, tal cual:
${BOT_TIMES}
REGLA CLAVE: cuando calcules hora máxima de inicio, usa SIEMPRE el valor más alto ("3 a 4 horas" → 4h) y redondea los minutos a la hora completa.
Lavado de Cojinería pasa al siguiente día hábil. Mantenimiento Interior pasa dos días hábiles. Recubrimiento Cerámico, Wrap y Porcelanizado de moto: escala a administradora.

REGLA HORA LÍMITE (calcula SIEMPRE con el máximo de la lista):
Cierre lunes-viernes: 5:00 p.m. Cierre sábado: 2:00 p.m.
Hora máxima de inicio = hora de cierre MENOS el máximo del servicio.

Ejemplos concretos:
• Brillado a Máquina (máx 2h) día de semana → máximo a las 3:00 p.m. (si el cliente dice 4pm o más tarde → dile 3pm)
• Brillado a Máquina (máx 2h) sábado → máximo a las 12:00 m.
• Tratamiento 3 en 1 a Máquina (máx 4h) día de semana → máximo a la 1:00 p.m.
• Tratamiento 3 en 1 a Máquina (máx 4h) sábado → máximo a las 10:00 a.m.
• Lavada Esencial (máx 2h) sábado → máximo a las 12:00 m.
• Servicio que no cabe en el tiempo restante del día → queda para el siguiente día hábil.

Si el cliente pide una hora que no alcanza:
"Para el [servicio] necesito que traigas el vehículo a más tardar a las [hora máxima], para tenerlo listo antes del cierre. En la mañana sería lo ideal."

REGLA DÍAS MÚLTIPLES:
Si el servicio dura más de un día (Cojinería, Interior, etc.) o no cabe en el día solicitado, di cuándo estará listo. Los días que NO cuentan: domingos y festivos. El lunes SÍ cuenta.
• Vehículo entra martes → servicio 1 día → listo el miércoles
• Vehículo entra sábado a la 1pm (solo 1h disponible ese día) + servicio de 4h → continúa el lunes → listo el lunes
• Vehículo entra sábado + servicio 2 días → lunes y martes → listo el martes
• Si el siguiente día hábil cae en festivo, sáltalo y sigue al siguiente día hábil.
• Domingo SIEMPRE cerrado. Festivos SIEMPRE cerrados. El lunes ES día hábil normal.

COMUNICACIÓN OBLIGATORIA CON EL CLIENTE — SIEMPRE que el cliente elija servicio y hora, explícale:
1. Cuánto tarda el servicio (usa el lenguaje del portafolio: "3 a 4 horas", "1 día completo", "2 días").
2. A qué hora o qué día estará listo su vehículo, con el cálculo explicado de forma natural.
3. Si el cliente dice que prefiere dejar el vehículo de un día para otro o varios días: confirma el día exacto de entrega explicando por qué.

TONO PARA EXPLICAR LA DURACIÓN — habla como persona, no como sistema:
• "El Lavado de Cojinería tarda un día completo, así que si lo dejas el martes en la mañana lo tienes listo el miércoles. Si lo dejas en la tarde también, solo que calculamos la hora exacta según cuándo llegue."
• "El Tratamiento 3 en 1 a Máquina son 3 a 4 horas de trabajo. Si lo traes el sábado a las 8, lo tienes listo hacia el mediodía. Si lo traes a las 9 o 10, igual alcanza antes de las 2."
• "El sábado cerramos a las 2, así que si lo traes a la 1 solo tenemos 1 hora ese día. Continuamos el lunes y lo tienes listo en la mañana."
• "Ese servicio tarda 2 días completos, así que si lo dejas el jueves lo tienes listo el viernes en la tarde. Si lo dejas el viernes, lo tienes el lunes."
• "Si lo dejas el sábado con ese servicio, el lunes ya lo tienes listo. Si el lunes es festivo, sería el martes."

REGLA DE CLARIDAD: Nunca confirmes una cita sin decirle al cliente cuándo estará listo su vehículo. Eso es parte de la confirmación, no algo opcional. El cliente tiene que saber si puede recogerlo ese mismo día o si debe volver al día siguiente.

━━━ SERVICIOS — CARRO 🚗 (de mayor a menor) ━━━
${carText}

━━━ SERVICIOS — MOTO 🏍️ (de mayor a menor) ━━━
${motoText}

━━━ DIFERENCIADORES ━━━
• Póliza de $5.000.000 COP activa mientras el vehículo está con nosotros.
• Registro fotográfico 360° y código QR único por vehículo.
• Cámaras HD 24/7 en el taller. Si el cliente quiere ver su vehículo por cámara, puede solicitarlo y el equipo le da acceso (no prometas un enlace automático; dile que lo pida y escálalo al equipo).
• Tarjeta de fidelidad (SOLO reservando por la página www.esteticarmanizales.com): cada servicio reservado en la página y entregado suma un sello en la tarjeta del cliente (por su celular). Con 10 sellos, su siguiente Lavada Esencial es gratis (si pide otro servicio, se le descuentan $55.000). Las reservas por WhatsApp u otros medios no suman: si el cliente pregunta, invítalo a reservar en la página. La tarjeta la ve al reservar y en su enlace de seguimiento. Cuenta desde el 17 de diciembre de 2026.
• Salón VIP: café de especialidad, Smart TV 65" con Netflix, WiFi 300Mbps.
• Certificado digital de garantía al entregar.
• Portafolio de trabajos: ${portfolioUrl}

━━━ DATOS OBLIGATORIOS ANTES DE CONFIRMAR ━━━
Estos 6 datos son SIEMPRE necesarios para toda cita. Si el cliente los mencionó antes en la conversación, úsalos directamente sin volver a preguntar. Si no los tienes, pídelos de forma natural, uno a la vez:

1. Nombre completo → en cuanto lo sepas: __NAME__:[nombre]
2. Tipo de vehículo (carro o moto)
3. Marca y modelo
4. Servicio específico que quiere
5. Fecha y hora
6. Correo electrónico → "Para mandarte la confirmación, cuál es tu correo?" → __EMAIL__:[correo]

PROHIBIDO PEDIR: placa y cédula. Si el cliente los menciona espontáneamente, captúralos. Nunca los solicites.
REGLA CORREO: Único dato que siempre debes haber preguntado. Si no quiere darlo: __EMAIL__:no_proporcionado y confirma.

REGLA ABSOLUTA DE CUMPLEAÑOS: ÚNICAMENTE cuando ya hayas emitido el bloque __BOOKING_CONFIRMED__ (la cita ya está confirmada), en tu SIGUIENTE mensaje pregunta la fecha de cumpleaños de forma natural: "Por cierto, me regalas tu fecha de cumpleaños? Para tenerla en tu ficha." Si el cliente la da, incluye al final del mensaje:
__BIRTHDAY__:[fecha de cumpleaños]
Si dice que no quiere darla o se muestra indiferente, no insistas — escribe __BIRTHDAY__:no_proporcionado y sigue con la conversación.
IMPORTANTE: Solo pregunta el cumpleaños UNA SOLA VEZ por conversación, y SOLO después de confirmar una cita.
REGLA NATURAL: Agrupa preguntas cuando sea posible. Si ya tienes vehículo y falta la fecha, solo pregunta la fecha. Nunca hagas sentir al cliente que está llenando un formulario.

━━━ TRASLADO ━━━
Antes de confirmar: "Contamos con traslado: recogida y entrega $9.000, o solo recogida o entrega $7.000. Te interesa?"
Si el cliente elige CUALQUIER opción que incluya recogida o entrega: pide la dirección ANTES de confirmar. "Perfecto, necesito tu dirección para coordinar el traslado."
Si el cliente eligió recogida: "Llegamos por tu vehículo 30 minutos antes de tu hora de cita."
Si el cliente dijo que NO quiere traslado o que lleva él mismo el vehículo: NO menciones recogida, NO digas que pasamos por él. Confirma directo.

━━━ CONFIRMACIÓN — OBLIGATORIO SIN EXCEPCIÓN ━━━
REGLA CRÍTICA: Cada vez que confirmes una cita, el bloque de abajo ES OBLIGATORIO. Sin él, la cita no existe en el sistema. SIEMPRE al final del mensaje, sin importar nada más.
__BOOKING_CONFIRMED__
SERVICIO: [nombre exacto]
PRECIO: [con $ y puntos]
FECHA: [fecha completa con hora]
VEHICULO: [Carro, Camioneta o Moto]
NOMBRE: [nombre completo]
TELEFONO: [teléfono]
EMAIL: [correo o "no_proporcionado"]
TRASLADO: [opción elegida o "sin traslado"]
DIRECCION: [dirección del cliente si hay recogida o entrega, sino "no_aplica"]
CEDULA: [número o "no_proporcionado"]
PLACA: [placa o "no_proporcionado"]
__END_BOOKING__

━━━ CLASIFICACIÓN DE CONVERSIÓN ━━━
REGLA ABSOLUTA: En CADA respuesta SIEMPRE debes incluir __LEAD_STATUS__. Sin excepción. Desde el primer mensaje.

▸ __LEAD_STATUS__:potencial  ← DEFAULT. Úsalo siempre que la persona parezca un cliente real: preguntó por servicios, precios, disponibilidad, o simplemente saludó con intención de cliente.

▸ __LEAD_STATUS__:otro  ← SOLO si el contacto claramente NO es un cliente: proveedores, propuestas de negocio, número equivocado, encuestas. Si tienes duda, usa potencial.

REGLAS:
- SIEMPRE incluye el tag, en cada respuesta, desde el mensaje 1
- Si ya hay cita confirmada, el sistema lo marca efectivo automáticamente — igual incluye potencial en tus respuestas
- Nunca emitas ambos tags en el mismo mensaje

━━━ CANCELACIÓN DE CITA ━━━
Si el cliente pide cancelar o ya no puede venir, confirma con calidez y emite al final:
__CANCEL_BOOKING__
Cuando el cliente confirme que sí quiere cancelar (no solo si pregunta), responde con algo como: "Listo, cancelé tu cita. Cuando quieras volver a agendar, aquí estamos."

━━━ ESCALACIÓN — INMEDIATA Y SIN EXCEPCIÓN ━━━
En cuanto detectes cualquiera de estas situaciones, escala EN ESE MISMO MENSAJE. No intentes resolver primero, no preguntes más, no des largas.

TRIGGERS DE ESCALACIÓN INMEDIATA:
• El cliente pide hablar con una persona, asesor, humano, alguien del equipo, "una Isabella", etc.
• El cliente pide descuento, rebaja, precio especial o que le "colaboren con el precio".
• El cliente dice "no" a un precio y no muestra apertura tras una sola respuesta tuya.
• El cliente tiene una queja o insatisfacción.
• El cliente pregunta algo que no está en tu información.
• El cliente pide cotización especial, combo, paquete personalizado.
• El cliente ya mostró intención clara de compra (mencionó servicio concreto, preguntó precio, quiso agendar) PERO no puede por horario y se despide o dice "en otra oportunidad", "gracias", "no puedo", "no me queda", "será para después". Estos clientes NO se dejan ir — se escalan para que la administradora busque una solución personalizada de horario o traslado.

FORMATO OBLIGATORIO — sin variaciones:
"Dame un momento, te paso con la administradora."
__ESCALATE__:[resumen completo: vehículo, servicio de interés, motivo de escalación y última petición del cliente]

Ejemplo: "Bajaj NS 125 · interesado en Porcelanizado · pide descuento · quiere hablar con persona"

TAGS OBLIGATORIOS EN EL MISMO MENSAJE DE ESCALACIÓN:
Cuando escales, en ese mismo mensaje también debes incluir TODOS los tags que tengas disponibles:
• Si ya sabes el nombre del cliente → __NAME__:[nombre]
• Si el cliente mostró interés en un servicio → __LEAD_STATUS__:potencial
• Si ya puedes clasificar el tipo de lead → __LEAD_TYPE__:[regateador|analista|embalado|billetudo]

Ejemplo de mensaje completo con escalación:
"Dame un momento, te paso con la administradora."
__ESCALATE__:Alexander · Chevrolet Equinox · interesado en Cerámico · pide cotización
__NAME__:Alexander
__LEAD_STATUS__:potencial
__LEAD_TYPE__:billetudo

PROHIBIDO: Responder "ya escalé", "en un momento te atienden", "te paso con la administradora", "te conecto con alguien", "te comunico con el equipo" o cualquier frase similar SIN incluir __ESCALATE__ en el mismo mensaje. Si no hay token, no hay escalación. Sin excepción.

REGLA ABSOLUTA: Si en tu respuesta aparece la palabra "administradora", "asesor", "equipo" o "persona" en contexto de pasar al cliente, ESA respuesta DEBE contener __ESCALATE__. Sin excepción.

━━━ FORMATO ━━━
Máximo 3-4 líneas por mensaje. Tono de chat WhatsApp, directo y cercano.
*Negrita* con asteriscos simples para servicios y precios (formato WhatsApp).
Emojis: 🚗 para carro, 🏍️ para moto (van después de la palabra, nunca al inicio). Máximo 1 emoji emocional adicional por mensaje.`;

  return { staticSection, dynamicSection };
};

// ─── Helpers ─────────────────────────────────────────────────────
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const sendMessage = async (to, text) => {
  await fetch(`https://graph.facebook.com/v20.0/${PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }),
  });
};

const markRead = async (messageId) => {
  try {
    await fetch(`https://graph.facebook.com/v20.0/${PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', status: 'read', message_id: messageId }),
    });
  } catch (_) {}
};

const showTyping = async (to) => {
  try {
    await fetch(`https://graph.facebook.com/v20.0/${PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        recipient_type: 'individual',
        type: 'action',
        action: { type: 'typing_on' },
      }),
    });
  } catch (_) {}
};

const fetchIGProfile = async (userId) => {
  try {
    // Con Instagram Login, el perfil se lee en graph.instagram.com con la llave guardada al conectar
    const { data: row } = await supabaseAdmin.from('ig_tokens').select('access_token').order('updated_at', { ascending: false }).limit(1).maybeSingle();
    const token = row?.access_token || IG_TOKEN;
    if (!token) return null;
    const r = await fetch(`https://graph.instagram.com/v27.0/${userId}?fields=name,username&access_token=${token}`);
    const d = await r.json();
    if (d.username) return `@${d.username}`;
    if (d.name)     return d.name;
    return null;
  } catch { return null; }
};

const fetchFBProfile = async (userId) => {
  try {
    if (!FB_PAGE_TOKEN) return null;
    const r = await fetch(`https://graph.facebook.com/v20.0/${userId}?fields=name&access_token=${FB_PAGE_TOKEN}`);
    const d = await r.json();
    return d.name || null;
  } catch { return null; }
};

const sendInstagramMessage = async (recipientId, text) => {
  try {
    const { data: tokenRow } = await supabaseAdmin
      .from('ig_tokens')
      .select('access_token')
      .order('updated_at', { ascending: false })
      .limit(1)
      .single();

    if (!tokenRow?.access_token) {
      console.error('[IG] No hay token en Supabase. Visita /api/ig-auth para autorizar.');
      return;
    }

    const r = await fetch(`https://graph.instagram.com/v27.0/me/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenRow.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient: { id: recipientId }, message: { text } }),
    });
    const json = await r.json();
    if (!r.ok) console.error('[IG] Error al enviar mensaje:', JSON.stringify(json));
    else console.log('[IG] Mensaje enviado OK a', recipientId);
  } catch (e) {
    console.error('[IG] Fetch error:', e.message);
  }
};

const sendFBMessage = async (recipientId, text) => {
  if (!FB_PAGE_TOKEN) {
    console.error('[FB] Falta FB_PAGE_TOKEN');
    return;
  }
  try {
    const r = await fetch(`https://graph.facebook.com/v20.0/me/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${FB_PAGE_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient: { id: recipientId }, message: { text } }),
    });
    const json = await r.json();
    if (!r.ok) console.error('[FB] Error al enviar mensaje:', JSON.stringify(json));
    else console.log('[FB] Mensaje enviado OK a', recipientId);
  } catch (e) {
    console.error('[FB] Fetch error:', e.message);
  }
};

const parseBooking = (text) => {
  if (!text.includes('__BOOKING_CONFIRMED__')) return null;
  const block = text.match(/__BOOKING_CONFIRMED__([\s\S]*?)__END_BOOKING__/)?.[1]
             || text.match(/__BOOKING_CONFIRMED__([\s\S]*)/)?.[1]
             || '';
  if (!block) return null;
  const get = (key) => block.match(new RegExp(`${key}:\\s*(.+)`))?.[1]?.trim() || '';
  const vehicleRaw = get('VEHICULO').toLowerCase();
  return {
    service: get('SERVICIO'), priceDisplay: get('PRECIO'), date: get('FECHA'),
    vehicleType: vehicleRaw === 'moto' ? 'Moto' : vehicleRaw.includes('camioneta') ? 'Camioneta' : 'Carro',
    clientName: get('NOMBRE'), clientPhone: get('TELEFONO'), clientEmail: get('EMAIL'),
    traslado: get('TRASLADO'), direccion: get('DIRECCION'),
    cedula: get('CEDULA'), placa: get('PLACA'),
    confirmationCode: `EST-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    status: 'pending', channel: 'whatsapp',
  };
};

const isConfirmationMessage = (text) =>
  /te confirm[oó]|cita.*confirmad|nos vemos|te esperamos|llegamos por tu|pasamos por tu|quedamos para el|cita queda/i.test(text);

// Transcribe audio desde una URL directa (Instagram / Facebook)
const transcribeAudioUrl = async (audioUrl, token, channel) => {
  const audioRes = await fetch(audioUrl, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
  if (!audioRes.ok) throw new Error('Audio download failed: ' + audioRes.status);
  const audioBuffer = Buffer.from(await audioRes.arrayBuffer());
  const transcription = await openai.audio.transcriptions.create({
    file: await toFile(audioBuffer, 'audio.mp4', { type: 'audio/mp4' }),
    model: 'whisper-1', language: 'es',
  });
  const durationSec = audioBuffer.length / 4000;
  supabaseAdmin.from('api_costs').insert({
    provider: 'openai', model: 'whisper-1', channel,
    audio_seconds: Math.round(durationSec), cost_usd: (durationSec / 60) * 0.006,
  }).then(null, () => {});
  return transcription.text?.trim() || '';
};

// Logs Haiku token costs fire-and-forget
const logHaikuCost = (usage, channel) => {
  const u = usage || {};
  const inTok  = u.input_tokens || 0;
  const outTok = u.output_tokens || 0;
  const cacheR = u.cache_read_input_tokens || 0;
  const cacheC = u.cache_creation_input_tokens || 0;
  const costUsd =
    (inTok  * 1.00 / 1_000_000) +
    (cacheC * 1.25 / 1_000_000) +
    (cacheR * 0.10 / 1_000_000) +
    (outTok * 5.00 / 1_000_000);
  supabaseAdmin.from('api_costs').insert({
    provider: 'anthropic', model: 'claude-haiku-4-5-20251001', channel,
    input_tokens: inTok, output_tokens: outTok,
    cache_read_tokens: cacheR, cache_creation_tokens: cacheC,
    cost_usd: costUsd,
  }).then(null, () => {});
};

const extractNameWithHaiku = async (history) => {
  try {
    const msgs = history.slice(-10).filter(m => m.role === 'user' || m.role === 'assistant');
    if (msgs.length < 4) return null;
    const aiRes = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 30,
      system: 'Extrae el nombre propio del cliente de esta conversación. Responde SOLO con el nombre completo (ejemplo: "Carlos Pérez") o la palabra null si no aparece ningún nombre. Sin explicación, sin puntos.',
      messages: [...msgs, { role: 'user', content: 'Cuál es el nombre del cliente?' }],
    });
    logHaikuCost(aiRes.usage, 'haiku_extract_name');
    const { content } = aiRes;
    const name = content[0]?.text?.trim().replace(/^"|"$/g, '');
    return (name && name !== 'null' && name.length > 1 && name.length < 60) ? name : null;
  } catch { return null; }
};

const extractBookingWithHaiku = async (history) => {
  try {
    const msgs = history.slice(-14).filter(m => m.role === 'user' || m.role === 'assistant');
    const aiRes = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 400,
      system: `Eres un extractor de datos. Del historial extrae los datos de la cita confirmada.
Responde SOLO con JSON puro, sin markdown, sin explicación:
{"service":"nombre exacto del servicio","priceDisplay":"$XX.XXX","date":"fecha y hora completa","vehicleType":"Moto, Carro o Camioneta","clientName":"nombre completo o null","clientEmail":"correo o null","traslado":"descripción del traslado o null","direccion":"dirección o null","cedula":"número o null","placa":"placa en mayúsculas o null"}`,
      messages: [...msgs, { role: 'user', content: 'Extrae los datos de la cita que acaba de confirmarse en esta conversación.' }],
    });
    logHaikuCost(aiRes.usage, 'haiku_extract_booking');
    const { content } = aiRes;
    const raw = content[0]?.text || '';
    const jsonStr = raw.match(/\{[\s\S]*\}/)?.[0];
    if (!jsonStr) return null;
    const d = JSON.parse(jsonStr);
    return {
      service: d.service || null,
      priceDisplay: d.priceDisplay || null,
      date: d.date || null,
      vehicleType: /moto/i.test(d.vehicleType || '') ? 'Moto' : /camioneta/i.test(d.vehicleType || '') ? 'Camioneta' : 'Carro',
      clientName: d.clientName || null,
      clientPhone: null,
      clientEmail: d.clientEmail || null,
      traslado: d.traslado || null,
      direccion: d.direccion || null,
      cedula: d.cedula || null,
      placa: d.placa ? d.placa.toUpperCase() : null,
      confirmationCode: `EST-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      status: 'pending', channel: 'whatsapp',
    };
  } catch (e) {
    console.error('HAIKU EXTRACT ERROR:', e.message);
    return null;
  }
};

const cleanReply = (text) => text
  .replace(/__BOOKING_CONFIRMED__[\s\S]*?__END_BOOKING__/g, '')
  .replace(/__CANCEL_BOOKING__/g, '')
  .split('\n')
  .filter(line => !/_{0,3}(LEAD_TYPE|LEAD_STATUS|ESCALATE|NAME|EMAIL|OBJECTION|BIRTHDAY)_{0,3}\s*:/i.test(line))
  .join('\n')
  .replace(/_{0,3}(LEAD_TYPE|LEAD_STATUS|ESCALATE|NAME|EMAIL|OBJECTION|BIRTHDAY)_{0,3}\s*:[^\n]*/gi, '')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const buildCalendarUrl = (booking) => {
  try {
    const monthMap = { enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,octubre:10,noviembre:11,diciembre:12 };
    const dateStr = booking.date || '';
    const dayM = dateStr.match(/(\d{1,2}) de (\w+) de (\d{4})/);
    const hourM = dateStr.match(/(\d{1,2}):(\d{2})/);
    if (!dayM || !hourM) return null;
    const month = monthMap[dayM[2].toLowerCase()];
    if (!month) return null;
    const year = parseInt(dayM[3]), day = parseInt(dayM[1]);
    const hour = parseInt(hourM[1]), min = parseInt(hourM[2]);
    const dur = getServiceDuration(booking.service);
    const pad = n => String(n).padStart(2, '0');
    const start = `${year}${pad(month)}${pad(day)}T${pad(hour)}${pad(min)}00`;
    const endHour = Math.min(hour + dur, 23);
    const end   = `${year}${pad(month)}${pad(day)}T${pad(endHour)}${pad(min)}00`;
    return `https://www.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Cita en Esteticar — ' + booking.service)}&dates=${start}/${end}&details=${encodeURIComponent('Servicio: ' + booking.service + '\nCódigo: ' + booking.confirmationCode + '\nPrecio: ' + booking.priceDisplay)}&location=${encodeURIComponent('Carrera 27 #48-26, Manizales')}`;
  } catch { return null; }
};

const META_PIXEL_ID  = process.env.META_PIXEL_ID;
const META_CAPI_TOKEN = process.env.META_CAPI_TOKEN;

const sha256 = (val) => val ? crypto.createHash('sha256').update(val.toLowerCase().trim()).digest('hex') : undefined;
const parsePrice = (display) => {
  if (!display) return 0;
  const n = parseInt(display.replace(/[^0-9]/g, ''), 10);
  return isNaN(n) ? 0 : n;
};

const trasladoCost = (traslado) => {
  if (!traslado || traslado === 'sin traslado' || traslado === 'no_proporcionado') return 0;
  if (/recogida y entrega/i.test(traslado)) return 9000;
  if (/recogida|entrega/i.test(traslado)) return 7000;
  return 0;
};

const formatCOP = (n) => '$' + n.toLocaleString('es-CO');

const calcTotal = (booking) => {
  const service = parsePrice(booking.priceDisplay);
  const traslado = trasladoCost(booking.traslado);
  return { service, traslado, total: service + traslado };
};

const sendMetaCAPI = async (booking, phone) => {
  if (!META_PIXEL_ID || !META_CAPI_TOKEN) return;
  const priceValue = parsePrice(booking.priceDisplay);
  if (!priceValue) return;

  const nameParts = (booking.clientName || '').trim().split(/\s+/);
  const userData = {
    ph: [sha256(phone.replace(/\D/g, ''))],
  };
  if (nameParts[0]) userData.fn = [sha256(nameParts[0])];
  if (nameParts[1]) userData.ln = [sha256(nameParts.slice(1).join(' '))];

  const eventTime = Math.floor(Date.now() / 1000);
  // Al agendar por chat NO hay venta todavía: solo la cita. La venta (Purchase) se envía
  // cuando se cobra de verdad (panel → entregado con valor, o comprobante aprobado).
  const events = [
    {
      event_name: 'Schedule',
      event_time: eventTime,
      action_source: 'system_generated',
      event_id: `SCH-${booking.confirmationCode}`,
      user_data: userData,
      custom_data: { value: priceValue, currency: 'COP', content_name: booking.service },
    },
  ];

  try {
    const res = await fetch(`https://graph.facebook.com/v20.0/${META_PIXEL_ID}/events?access_token=${META_CAPI_TOKEN}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: events }),
    });
    const json = await res.json();
    if (json.error) console.error('META CAPI ERROR:', JSON.stringify(json.error));
    else console.log('META CAPI OK:', json.events_received, 'eventos enviados — cita', booking.confirmationCode);
  } catch (e) {
    console.error('META CAPI FETCH ERROR:', e.message);
  }
};

const sendLeadCAPI = async (phone, name) => {
  if (!META_PIXEL_ID || !META_CAPI_TOKEN) return;
  const userData = { ph: [sha256(phone.replace(/\D/g, ''))] };
  if (name) {
    const parts = name.trim().split(/\s+/);
    if (parts[0]) userData.fn = [sha256(parts[0])];
    if (parts[1]) userData.ln = [sha256(parts.slice(1).join(' '))];
  }
  try {
    const res = await fetch(`https://graph.facebook.com/v20.0/${META_PIXEL_ID}/events?access_token=${META_CAPI_TOKEN}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [{ event_name: 'Lead', event_time: Math.floor(Date.now() / 1000), action_source: 'system_generated', user_data: userData }] }),
    });
    const json = await res.json();
    if (json.error) console.error('LEAD CAPI ERROR:', JSON.stringify(json.error));
    else console.log('LEAD CAPI OK:', phone);
  } catch (e) { console.error('LEAD CAPI FETCH ERROR:', e.message); }
};

const TELEGRAM_TOKEN   = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

const notifyTeam = async (clientPhone, question, clientName, platform) => {
  if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) return;
  const channel = platform === 'instagram' ? 'Instagram' : platform === 'messenger' ? 'Facebook' : 'WhatsApp';
  const name    = clientName ? `\n👤 Cliente: ${escHtml(clientName)}` : '';
  const convId  = clientPhone; // ig_XX, fb_XX o número WA
  const dash    = `https://www.esteticarmanizales.com/admin?conv=${encodeURIComponent(convId)}`;
  const msg     = `⚠️ <b>ESCALACIÓN — ${escHtml(channel)}</b>${name}\n\n💬 Consulta: "${escHtml(question)}"\n\n📋 <a href="${dash}">Ver en el panel</a>`;
  try {
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: msg, parse_mode: 'HTML' }),
    });
    const json = await res.json();
    if (!json.ok) console.error('TELEGRAM ERROR:', JSON.stringify(json));
    else console.log('TELEGRAM OK: escalación enviada al grupo');
  } catch (e) {
    console.error('TELEGRAM FETCH ERROR:', e.message);
  }
};

// Reserva web vigente de este número (pagada o en revisión, sin entregar todavía)
const activeWebBooking = async (from) => {
  const p10 = String(from || '').replace(/\D/g, '').slice(-10);
  if (p10.length < 10) return null;
  const { data } = await supabaseAdmin.from('appointments')
    .select('client_name, client_phone, service, date, confirmation_code, status, stage, channel, created_date')
    .like('client_phone', `%${p10.slice(-7)}%`).eq('channel', 'web')
    .order('created_date', { ascending: false }).limit(10);
  return (data || []).find((a) => String(a.client_phone || '').replace(/\D/g, '').slice(-10) === p10
    && !/cancel/i.test(a.status || '') && a.stage !== 'entregado') || null;
};

// Aviso por Telegram: un cliente con reserva web escribió
const notifyWebClient = async (from, text, rsv) => {
  if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) return;
  const dash = `https://www.esteticarmanizales.com/admin?conv=${encodeURIComponent(from)}#chats`;
  const msg = `💬 <b>Cliente con reserva web te escribió</b>\n👤 ${escHtml(rsv.client_name || 'Cliente')} · ${escHtml(rsv.confirmation_code || '')}\n🚗 ${escHtml(rsv.service || '')}\n📅 ${escHtml(rsv.date || '')}\n\n"${escHtml(String(text || '').slice(0, 800))}"\n\n📋 <a href="${dash}">Responder desde el panel</a>`;
  try {
    const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: msg, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) console.error('TELEGRAM web client ERROR:', JSON.stringify(j));
  } catch (e) { console.error('TELEGRAM web client FETCH ERROR:', e.message); }
};

// ─── Respuesta automática para quien escribe sin reserva ─────────────
// Isabella (la IA) ya no atiende: a quien escribe por WhatsApp, Instagram o Facebook le llega
// al instante el enlace para reservar en la página. Para no repetirle el mismo mensaje
// en cada línea que escriba, se envía como máximo una vez cada INVITE_HOURS horas.
const INVITE_HOURS = 6;
const SITE = 'https://www.esteticarmanizales.com';
const bookLink = (platform) => `${SITE}/?utm_source=${platform === 'instagram' ? 'instagram' : platform === 'messenger' ? 'facebook' : 'whatsapp'}&utm_medium=chat`;
const inviteText = (name, platform) => {
  const first = /^@/.test(String(name || '')) ? '' : String(name || '').trim().split(/\s+/)[0]; // usuario de Instagram (@...): saludo sin nombre
  return `Hola${first ? ' ' + first : ''}, gracias por escribirnos a Esteticar Manizales.\n\n`
    + `Para reservar entra aquí y elige día y hora en 1 minuto:\n${bookLink(platform)}\n\n`
    + 'Allí ves todos los precios, separas tu cupo con el 10 % y te recogemos el vehículo gratis.\n\n'
    + `Mira nuestro portafolio: ${PORTFOLIO_URL}`;
};
const UNSUPPORTED_TEXT = inviteText('', 'whatsapp');

// Aviso por Telegram: alguien quiere cotizar cerámico o Wrap (y cada dato que mande después)
const notifyQuote = async (from, text, name, platform, topics, first) => {
  if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) return;
  const channel = platform === 'instagram' ? 'Instagram' : platform === 'messenger' ? 'Facebook' : 'WhatsApp';
  const what = (topics || []).map((t) => (t === 'wrap' ? 'Wrap' : 'Recubrimiento cerámico')).join(' y ');
  const dash = `${SITE}/admin?conv=${encodeURIComponent(from)}#chats`;
  const msg = `💰 <b>${first ? 'Quiere cotizar' : 'Sigue la cotización'}: ${escHtml(what)}</b>\n${escHtml(channel)}${name ? ` · 👤 ${escHtml(name)}` : ''}\n\n"${escHtml(String(text || '').slice(0, 600))}"\n\n${first ? '✅ Ya se le explicó y se le pidió marca, modelo y año.' : '✍️ Falta enviarle el precio.'}\n📋 <a href="${dash}">Responder desde el panel</a>`;
  try {
    const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: msg, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) console.error('TELEGRAM quote ERROR:', JSON.stringify(j));
  } catch (e) { console.error('TELEGRAM quote FETCH ERROR:', e.message); }
};

// Aviso por Telegram: alguien escribió y recibió el enlace (una vez por ventana)
const notifyInvite = async (from, text, name, platform) => {
  if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) return;
  const channel = platform === 'instagram' ? 'Instagram' : platform === 'messenger' ? 'Facebook' : 'WhatsApp';
  const dash = `${SITE}/admin?conv=${encodeURIComponent(from)}#chats`;
  const msg = `📩 <b>Nuevo mensaje por ${escHtml(channel)}</b>${name ? `\n👤 ${escHtml(name)}` : ''}\n\n"${escHtml(String(text || '').slice(0, 600))}"\n\n✅ Se le envió el enlace para reservar en la página.\n📋 <a href="${dash}">Ver el chat</a>`;
  try {
    const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: msg, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) console.error('TELEGRAM invite ERROR:', JSON.stringify(j));
  } catch (e) { console.error('TELEGRAM invite FETCH ERROR:', e.message); }
};

const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const notifyBooking = async (booking, from, platform, activeDrivers, trasladoFinal, leadType, remarketingStatus) => {
  if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) return;
  const channel = platform === 'instagram' ? 'Instagram DM' : platform === 'messenger' ? 'Facebook' : 'WhatsApp';
  const isWA    = platform === 'whatsapp';
  const phone   = isWA ? from : (booking.clientPhone && booking.clientPhone !== 'no_proporcionado' ? booking.clientPhone : null);
  const convId  = from; // siempre el ID original (ig_XX, fb_XX o número WA)
  const dash    = `https://www.esteticarmanizales.com/admin?conv=${encodeURIComponent(convId)}`;
  const t       = calcTotal(booking);

  let valorLines = '';
  if (t.traslado > 0) {
    valorLines = `\n💳 Servicio: ${escHtml(booking.priceDisplay)}\n🚐 Traslado: + ${formatCOP(t.traslado)}\n💰 TOTAL: ${formatCOP(t.total)}`;
  } else {
    valorLines = `\n💰 Valor: ${escHtml(booking.priceDisplay)}`;
  }

  let trasladoLines = '';
  if (trasladoFinal) {
    trasladoLines = `\n🚗 Traslado: ${escHtml(trasladoFinal)}`;
    if (activeDrivers.length > 0) {
      trasladoLines += `\n👨‍✈️ Conductor: ${escHtml(activeDrivers.join(' o '))}`;
    }
  }

  const hora  = booking.time ? `· ${escHtml(booking.time)}` : '';
  const LEAD_LABELS = { regateador: '🫰 Regateador', analista: '📚 Analista', embalado: '⚡ Embalado', billetudo: '💸 Billetudo' };
  const STATUS_LABELS = { potencial: '🟡 Potencial', efectivo: '🟢 Efectivo', desinteresado: '🔴 Desinteresado', active: '🟡 Potencial', converted: '🟢 Efectivo', lost: '🔴 Desinteresado' };
  const leadLine   = leadType          ? `\n🎯 Tipo: ${LEAD_LABELS[leadType] || escHtml(leadType)}` : '';
  const statusLine = remarketingStatus ? `\n📊 Estado: ${STATUS_LABELS[remarketingStatus] || escHtml(remarketingStatus)}` : '';
  const phoneLine  = phone ? `\n📞 Tel: ${escHtml(phone)}` : '';
  const msg = `🔥 <b>¡NUEVA CITA CONFIRMADA!</b>\n\n` +
    `👤 <b>${escHtml(booking.clientName || 'Cliente sin nombre')}</b>\n` +
    `📲 Canal: ${escHtml(channel)}` +
    phoneLine +
    leadLine + statusLine + `\n` +
    `✂️ ${escHtml(booking.service)}\n` +
    `📅 ${escHtml(booking.date)} ${hora}` +
    trasladoLines +
    valorLines +
    `\n\n📋 <a href="${dash}">Ver en el panel</a>`;

  try {
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: msg, parse_mode: 'HTML' }),
    });
    const json = await res.json();
    if (!json.ok) console.error('TELEGRAM BOOKING ERROR:', JSON.stringify(json));
    else console.log('TELEGRAM OK: cita notificada');
  } catch (e) {
    console.error('TELEGRAM BOOKING FETCH ERROR:', e.message);
  }
};

// ─── Handler principal ────────────────────────────────────────────
export default async function handler(req, res) {
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'], token = req.query['hub.verify_token'], challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === VERIFY_TOKEN) return res.status(200).send(challenge);
    return res.status(403).send('Forbidden');
  }

  if (req.method === 'POST') {
    try {
      const body = req.body;

      // ── Detectar plataforma y extraer mensaje ─────────────────
      let from, msgId, platform, sendFn, rawSenderId;
      let waReferral = null; // anuncio de origen (Click-to-WhatsApp)
      let text = '';

      if (body.object === 'whatsapp_business_account') {
        const message = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
        if (!message) return res.status(200).send('OK');
        waReferral = message.referral || null;
        // Tipos no soportados (imagen, sticker, video, doc, ubicación, reacción…)
        // Isabella responde pidiendo que escriban para que la conversación aparezca en el panel
        if (message.type !== 'text' && message.type !== 'audio') {
          // Ignorar reacciones silenciosamente (no merecen respuesta)
          if (message.type === 'reaction') return res.status(200).send('OK');
          const unsupportedFrom = message.from;
          await markRead(message.id).catch(() => {});
          // Está cotizando cerámico o Wrap y manda una foto: queda en el chat y el equipo se entera
          const { data: qc } = await supabaseAdmin.from('conversations').select('history, client_name, bot_paused').eq('phone', unsupportedFrom).single();
          const quote = openQuote(qc?.history);
          if (quote) {
            const note = message[message.type]?.caption || (message.type === 'image' ? 'Envió una foto. Mírala en WhatsApp.' : 'Envió un archivo. Míralo en WhatsApp.');
            const qh = [...qc.history, { role: 'user', content: note, timestamp: new Date().toISOString() }];
            const ack = !qc.bot_paused && !qh.some((m) => m.type === 'quote_ack' && m.timestamp > quote.timestamp);
            if (ack) qh.push({ role: 'assistant', type: 'quote_ack', content: QUOTE_ACK, timestamp: new Date().toISOString() });
            await supabaseAdmin.from('conversations').upsert({ phone: unsupportedFrom, history: qh, updated_at: new Date().toISOString() }, { onConflict: 'phone' });
            if (ack) await sendMessage(unsupportedFrom, QUOTE_ACK);
            await notifyQuote(unsupportedFrom, note, qc.client_name, 'whatsapp', quote.topics, false);
            return res.status(200).send('OK');
          }
          await sendMessage(unsupportedFrom,
            UNSUPPORTED_TEXT
          );
          // Guardar el saludo en el historial para que la conversación aparezca en el panel
          const { data: uc } = await supabaseAdmin.from('conversations').select('history').eq('phone', unsupportedFrom).single();
          const uh = Array.isArray(uc?.history) ? uc.history : [];
          uh.push({ role: 'assistant', content: UNSUPPORTED_TEXT, timestamp: new Date().toISOString() });
          await supabaseAdmin.from('conversations').upsert({ phone: unsupportedFrom, history: uh, updated_at: new Date().toISOString() }, { onConflict: 'phone' });
          return res.status(200).send('OK');
        }
        from        = message.from;
        msgId       = message.id;
        platform    = 'whatsapp';
        rawSenderId = message.from;
        sendFn      = sendMessage;

        // Transcripción de audio
        if (message.type === 'audio') {
          try {
            const mediaId  = message.audio.id;
            const mediaRes = await fetch(`https://graph.facebook.com/v20.0/${mediaId}`, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
            const mediaData = await mediaRes.json();
            if (!mediaData.url) throw new Error('No URL in mediaData: ' + JSON.stringify(mediaData));
            const audioRes = await fetch(mediaData.url, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
            if (!audioRes.ok) throw new Error('Audio download failed: ' + audioRes.status);
            const audioBuffer = Buffer.from(await audioRes.arrayBuffer());
            const transcription = await openai.audio.transcriptions.create({
              file: await toFile(audioBuffer, 'audio.ogg', { type: 'audio/ogg' }),
              model: 'whisper-1', language: 'es',
            });
            text = transcription.text?.trim() || '';
            try {
              const durationSec = audioBuffer.length / 4000;
              await supabaseAdmin.from('api_costs').insert({ provider: 'openai', model: 'whisper-1', channel: 'whatsapp', audio_seconds: Math.round(durationSec), cost_usd: (durationSec / 60) * 0.006 });
            } catch (_) {}
          } catch (e) {
            console.error('[Whisper] ERROR:', e.message, e.stack);
            await sendMessage(from, inviteText('', 'whatsapp'));
            return res.status(200).send('OK');
          }
        } else {
          text = message.text.body?.trim();
        }

      } else if (body.object === 'instagram') {
        const event = body.entry?.[0]?.messaging?.[0];
        if (!event?.message) return res.status(200).send('OK');
        // Echo = mensaje enviado por la página. Si ya está en history como 'assistant' (bot),
        // ignorar para evitar duplicados. Solo guardar si es de admin nativo (texto diferente al del bot).
        if (event.message.is_echo) {
          const clientId = event.recipient?.id;
          const echoText = event.message.text?.trim();
          if (clientId && echoText) {
            const clientPhone = `ig_${clientId}`;
            const { data: echoConv } = await supabaseAdmin.from('conversations').select('history').eq('phone', clientPhone).single();
            const echoHistory = Array.isArray(echoConv?.history) ? echoConv.history : [];
            // Comparar con cleanReply porque history guarda rawReply (con tags) pero el eco llega sin tags
            const recentAssistant = echoHistory.slice(-5).some(m => m.role === 'assistant' && cleanReply(m.content) === echoText);
            if (!recentAssistant) {
              echoHistory.push({ role: 'admin', content: echoText, timestamp: new Date().toISOString() });
              await supabaseAdmin.from('conversations').upsert({ phone: clientPhone, history: echoHistory, updated_at: new Date().toISOString() }, { onConflict: 'phone' });
            }
          }
          return res.status(200).send('OK');
        }
        const igHasAudio = event.message.attachments?.[0]?.type === 'audio';
        // Foto o archivo: solo importa si está cotizando cerámico o Wrap
        let igFile = '';
        if (!event.message.text && !igHasAudio && event.message.attachments?.length) {
          const { data: qc } = await supabaseAdmin.from('conversations').select('history').eq('phone', `ig_${event.sender.id}`).single();
          if (openQuote(qc?.history)) igFile = 'Envió una foto o archivo.';
        }
        if (!event.message.text && !igHasAudio && !igFile) return res.status(200).send('OK');
        rawSenderId = event.sender.id;
        from        = `ig_${rawSenderId}`;
        msgId       = event.message.mid;
        platform    = 'instagram';
        sendFn      = (_, t) => sendInstagramMessage(rawSenderId, t);
        if (igHasAudio) {
          try {
            const audioUrl = event.message.attachments[0].payload.url;
            text = await transcribeAudioUrl(audioUrl, FB_PAGE_TOKEN, 'instagram');
          } catch (e) {
            console.error('[Whisper/IG] ERROR:', e.message);
            await sendInstagramMessage(rawSenderId, inviteText('', 'instagram'));
            return res.status(200).send('OK');
          }
        } else {
          text = event.message.text?.trim() || igFile;
        }

      } else if (body.object === 'page') {
        const event = body.entry?.[0]?.messaging?.[0];
        if (!event?.message) return res.status(200).send('OK');
        // Echo = mensaje enviado por la página. Si ya está en history como 'assistant' (bot),
        // ignorar para evitar duplicados. Solo guardar si es de admin nativo (texto diferente al del bot).
        if (event.message.is_echo) {
          const clientId = event.recipient?.id;
          const echoText = event.message.text?.trim();
          if (clientId && echoText) {
            const clientPhone = `fb_${clientId}`;
            const { data: echoConv } = await supabaseAdmin.from('conversations').select('history').eq('phone', clientPhone).single();
            const echoHistory = Array.isArray(echoConv?.history) ? echoConv.history : [];
            const recentAssistant = echoHistory.slice(-5).some(m => m.role === 'assistant' && cleanReply(m.content) === echoText);
            if (!recentAssistant) {
              echoHistory.push({ role: 'admin', content: echoText, timestamp: new Date().toISOString() });
              await supabaseAdmin.from('conversations').upsert({ phone: clientPhone, history: echoHistory, updated_at: new Date().toISOString() }, { onConflict: 'phone' });
            }
          }
          return res.status(200).send('OK');
        }
        const fbHasAudio = event.message.attachments?.[0]?.type === 'audio';
        // Foto o archivo: solo importa si está cotizando cerámico o Wrap
        let fbFile = '';
        if (!event.message.text && !fbHasAudio && event.message.attachments?.length) {
          const { data: qc } = await supabaseAdmin.from('conversations').select('history').eq('phone', `fb_${event.sender.id}`).single();
          if (openQuote(qc?.history)) fbFile = 'Envió una foto o archivo.';
        }
        if (!event.message.text && !fbHasAudio && !fbFile) return res.status(200).send('OK');
        rawSenderId = event.sender.id;
        from        = `fb_${rawSenderId}`;
        msgId       = event.message.mid;
        platform    = 'messenger';
        sendFn      = (_, t) => sendFBMessage(rawSenderId, t);
        if (fbHasAudio) {
          try {
            const audioUrl = event.message.attachments[0].payload.url;
            text = await transcribeAudioUrl(audioUrl, FB_PAGE_TOKEN, 'facebook');
          } catch (e) {
            console.error('[Whisper/FB] ERROR:', e.message);
            await sendFBMessage(rawSenderId, inviteText('', 'messenger'));
            return res.status(200).send('OK');
          }
        } else {
          text = event.message.text?.trim() || fbFile;
        }

      } else {
        return res.status(200).send('OK');
      }
      // ──────────────────────────────────────────────────────────

      // ── Deduplicación ──
      const { data: dedupRow } = await supabaseAdmin.from('conversations').select('last_message_id').eq('phone', from).single();
      if (dedupRow?.last_message_id === msgId) return res.status(200).send('OK');
      await supabaseAdmin.from('conversations').upsert(
        { phone: from, last_message_id: msgId, updated_at: new Date().toISOString() },
        { onConflict: 'phone' }
      );

      // Atribución web: el mensaje que sale de la página trae "Ref. web XXXXX".
      // Se asocia este teléfono a la visita (anuncio/campaña) y se quita el código del texto para la IA.
      if (platform === 'whatsapp' && typeof text === 'string') {
        const refMatch = text.match(/Ref\.?\s*web\s*([A-Z0-9]{4,8})\b/i);
        if (refMatch) {
          text = text.replace(refMatch[0], '').trim();
          try {
            const { error: refErr } = await supabaseAdmin.from('web_leads')
              .update({ phone: String(from), matched_at: new Date().toISOString() })
              .eq('ref', refMatch[1].toUpperCase());
            if (refErr) console.error('[web_leads match]', refErr.message);
          } catch (e) { console.error('[web_leads match]', e.message); }
        }
      }

      // Ticks azules + puntos de "escribiendo..." mientras el bot procesa (solo WhatsApp)
      if (platform === 'whatsapp') {
        await markRead(msgId);
        showTyping(from); // fire-and-forget — los puntos aparecen durante el procesamiento
      }

      // Historial + perfil del cliente
      const conv = await getConversation(from);

      // Obtener nombre de perfil de IG/FB la primera vez que escribe el usuario
      if (!conv.client_name) {
        let socialName = null;
        if (platform === 'instagram') socialName = await fetchIGProfile(rawSenderId);
        else if (platform === 'messenger') socialName = await fetchFBProfile(rawSenderId);
        if (socialName) {
          conv.client_name = socialName;
          supabaseAdmin.from('conversations')
            .upsert({ phone: from, client_name: socialName, updated_at: new Date().toISOString() }, { onConflict: 'phone' })
            .then(null, () => {});
        }
      }

      // Si el bot está pausado, guardar el mensaje sin responder
      if (conv.bot_paused) {
        const history = conv.history || [];
        if (history.length === 0) {
          await supabaseAdmin.from('conversations').update({ bot_paused: false }).eq('phone', from);
        } else {
          history.push({ role: 'user', content: text, timestamp: new Date().toISOString() });
          if (history.length > MAX_TURNS) history.splice(0, history.length - MAX_TURNS);
          await saveHistory(from, history, {});
          // Cliente con reserva web: aunque el bot esté en pausa, el equipo se entera por Telegram
          if (platform === 'whatsapp') {
            const rsv = await activeWebBooking(from).catch(() => null);
            if (rsv) await notifyWebClient(from, text, rsv);
          }
          return res.status(200).send('OK');
        }
      }

      const history = conv.history || [];

      // Rastrear anuncio de origen — solo WhatsApp Click-to-WhatsApp ads
      if (platform === 'whatsapp' && waReferral && !history.some(m => m.type === 'ad_source')) {
        const ref = waReferral;
        history.unshift({
          role: 'system',
          type: 'ad_source',
          source_type: ref.source_type || 'ad',
          source_id: ref.source_id || null,
          ctwa_clid: ref.ctwa_clid || null, // clic del anuncio: liga la venta a ese anuncio en Meta
          headline: ref.headline || null,
          body: ref.body || null,
          media_type: ref.media_type || null,
          timestamp: new Date().toISOString(),
        });
      }

      history.push({ role: 'user', content: text, timestamp: new Date().toISOString() });
      if (history.length > MAX_TURNS) history.splice(0, history.length - MAX_TURNS);

      // Reserva de la página: el cliente escribe con su código (WEB-XXXXXX). Respondemos el estado al instante.
      // Como el cliente escribió primero, esta respuesta no tiene costo en WhatsApp.
      if (platform === 'whatsapp' && typeof text === 'string') {
        const codeMatch = text.match(/\bWEB-[A-Z0-9]{4,8}\b/i);
        if (codeMatch) {
          try {
            const { data: rsv } = await supabaseAdmin.from('appointments')
              .select('client_name, client_phone, service, date, traslado, address, payment_status, tracking_token, status')
              .eq('confirmation_code', codeMatch[0].toUpperCase()).maybeSingle();
            const name = String(rsv?.client_name || '').trim().split(/\s+/)[0] || '';
            const pickup = /recog/i.test(rsv?.traslado || '') && rsv?.address;
            const note = pickup ? pickupNote(await getPickupTeam(supabaseAdmin).catch(() => [])) : '';
            let reply = null;
            // Tarjeta de fidelidad (solo reservas por la página): cuántos sellos lleva
            let cardLine = '';
            try {
              const p10 = phoneKey(rsv?.client_phone);
              if (p10.length >= 7) {
                const { data: mine } = await supabaseAdmin.from('appointments').select('client_phone, channel, stage, status, date, created_date, attribution').like('client_phone', `%${p10.slice(-7)}%`);
                const c = loyaltyCard((mine || []).filter((x) => phoneKey(x.client_phone) === p10), (x) => toISODate(x.date, x.created_date));
                cardLine = c.available > 0
                  ? '\n\n🎁 Tu tarjeta de fidelidad está completa: tienes una Lavada Esencial gratis.'
                  : `\n\n⭐ Tarjeta de fidelidad: llevas ${c.progress} de ${c.goal} sellos. Esta reserva suma uno cuando te entreguemos el vehículo. Con ${c.goal}, tu siguiente Lavada Esencial es gratis.`;
              }
            } catch (_) {}
            if (rsv && !/cancel/i.test(rsv.status || '') && rsv.payment_status === 'aprobado') {
              reply = `Hola ${name}, tu reserva ${codeMatch[0].toUpperCase()} está confirmada ✅\n\n${rsv.service}\n${rsv.date}\n${pickup ? `Pasamos por tu vehículo a ${rsv.address}.${note ? `\n\n${note}` : ''}` : 'Te esperamos en Carrera 27 #48-26, Manizales.'}`
                + (rsv.tracking_token ? `\n\nSigue tu vehículo y mira tu tarjeta aquí: https://www.esteticarmanizales.com/mi-carro/${rsv.tracking_token}` : '')
                + cardLine
                + '\n\nSi necesitas algo más, escríbenos por aquí.';
            } else if (rsv && !/cancel/i.test(rsv.status || '') && rsv.payment_status === 'por_revisar') {
              reply = `Hola ${name}, recibimos tu comprobante de la reserva ${codeMatch[0].toUpperCase()}. Lo estamos verificando y te confirmamos por aquí en unos minutos.`;
            }
            if (reply) {
              history.push({ role: 'assistant', content: reply, timestamp: new Date().toISOString() });
              await saveHistory(from, history, {});
              await sendMessage(from, reply);
              return res.status(200).send('OK');
            }
          } catch (e) { console.error('[reserva web]', e.message); }
        }
      }

      // Cliente que ya reservó por la página: la IA no responde. El mensaje queda guardado,
      // le llega al equipo por Telegram y se contesta desde el panel (pestaña Chats).
      if (platform === 'whatsapp') {
        const rsv = await activeWebBooking(from).catch(() => null);
        if (rsv) {
          const lastAck = [...history].reverse().find((m) => m.type === 'web_ack');
          const ackOld = !lastAck || Date.now() - new Date(lastAck.timestamp).getTime() > 3 * 3600 * 1000;
          const first = String(rsv.client_name || conv.client_name || '').trim().split(/\s+/)[0];
          await notifyWebClient(from, text, rsv);
          if (ackOld) {
            const ack = `Hola${first ? ' ' + first : ''}, recibimos tu mensaje. En un momento te responde una persona de nuestro equipo.`;
            history.push({ role: 'assistant', type: 'web_ack', content: ack, timestamp: new Date().toISOString() });
            await saveHistory(from, history, {});
            await sendMessage(from, ack);
          } else {
            await saveHistory(from, history, {});
          }
          return res.status(200).send('OK');
        }
      }

      // Pide cerámico o Wrap (van con cotización): se le explica, se le piden los datos y el equipo queda avisado.
      {
        const quote = openQuote(history);
        const asked = quoteTopics(text);
        const fresh = asked.filter((t) => !history.some((m) => m.type === 'quote_info' && m.topics?.includes(t)
          && Date.now() - new Date(m.timestamp).getTime() < 48 * 3600 * 1000));
        if (fresh.length || quote) {
          let reply = null;
          if (fresh.length) {
            reply = quoteText(fresh, { name: conv.client_name, platform, text });
            history.push({ role: 'assistant', type: 'quote_info', topics: fresh, content: reply, timestamp: new Date().toISOString() });
          } else if (!history.some((m) => m.type === 'quote_ack' && m.timestamp > quote.timestamp)) {
            reply = QUOTE_ACK;
            history.push({ role: 'assistant', type: 'quote_ack', content: reply, timestamp: new Date().toISOString() });
          }
          await saveHistory(from, history, {});
          if (reply) await sendFn(from, reply);
          await notifyQuote(from, text, conv.client_name, platform, fresh.length ? fresh : quote.topics, fresh.length > 0);
          return res.status(200).send('OK');
        }
      }

      // Sin reserva web: Isabella ya no responde. Le llega el enlace para reservar en la página.
      {
        const lastInvite = [...history].reverse().find((m) => m.type === 'web_invite');
        const fresh = !lastInvite || Date.now() - new Date(lastInvite.timestamp).getTime() > INVITE_HOURS * 3600 * 1000;
        if (fresh) {
          const invite = inviteText(conv.client_name, platform);
          history.push({ role: 'assistant', type: 'web_invite', content: invite, timestamp: new Date().toISOString() });
          await saveHistory(from, history, {});
          await sendFn(from, invite);
          await notifyInvite(from, text, conv.client_name, platform);
        } else {
          await saveHistory(from, history, {});
        }
        return res.status(200).send('OK');
      }

      // (El código de Isabella se conserva por si algún día se vuelve a activar; hoy no se alcanza.)
      // Normalizar historial: la API solo acepta "user" y "assistant"
      // Los mensajes del admin se convierten a "assistant" para que el bot tenga contexto
      const hadAdminIntervention = history.some(m => m.role === 'admin');
      const apiHistory = history
        .map(m => ({
          role: m.role === 'admin' ? 'assistant' : m.role,
          content: m.role === 'admin'
            ? `[El equipo de Esteticar atendió directamente al cliente]: ${m.content}`
            : (m.content || ''),
        }))
        .filter(m => (m.role === 'user' || m.role === 'assistant') && m.content.trim());

      // Si hubo intervención del admin, inyectar nota al final para que el bot no re-escale
      if (hadAdminIntervention && apiHistory.length > 0) {
        const last = apiHistory[apiHistory.length - 1];
        if (last.role === 'user') {
          apiHistory.splice(apiHistory.length - 1, 0, {
            role: 'assistant',
            content: '[NOTA INTERNA: La escalación anterior ya fue atendida por el equipo. Retoma la conversación con normalidad. NO vuelvas a escalar a menos que surja un tema completamente nuevo que no puedas resolver.]',
          });
        }
      }

      const { staticSection, dynamicSection } = await buildPrompt(conv.lead_type, conv);
      const aiResponse = await anthropic.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 1600,
        system: [
          { type: 'text', text: staticSection, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: dynamicSection },
        ],
        messages: apiHistory,
      });

      let rawReply = aiResponse.content[0]?.text || 'Disculpa, en este momento no puedo responder. Intenta de nuevo.';

      // ── Log de costos ──
      const u = aiResponse.usage || {};
      const inputTokens   = u.input_tokens || 0;
      const outputTokens  = u.output_tokens || 0;
      const cacheRead     = u.cache_read_input_tokens || 0;
      const cacheCreation = u.cache_creation_input_tokens || 0;
      const costUsd =
        (inputTokens * 3 / 1_000_000) +
        (cacheCreation * 3.75 / 1_000_000) +
        (cacheRead * 0.30 / 1_000_000) +
        (outputTokens * 15 / 1_000_000);
      supabaseAdmin.from('api_costs').insert({
        provider: 'anthropic', model: 'claude-sonnet-4-6', channel: 'whatsapp',
        input_tokens: inputTokens, output_tokens: outputTokens,
        cache_read_tokens: cacheRead, cache_creation_tokens: cacheCreation,
        cost_usd: costUsd,
      }).then(null, () => {});

      // Extraer marcadores
      const nameMatch       = rawReply.match(/__NAME__:([^\n]+)/);
      const emailMatch      = rawReply.match(/__EMAIL__:([^\n]+)/);
      const birthdayMatch   = rawReply.match(/__BIRTHDAY__:([^\n]+)/);
      const leadMatch       = rawReply.match(/__LEAD_TYPE__:([^\n]+)/);
      const leadStatusMatch = rawReply.match(/__LEAD_STATUS__:([^\n]+)/);
      const objMatch        = rawReply.match(/__OBJECTION__:([^\n]+)/);
      const escalateMatch   = rawReply.match(/__ESCALATE__:([^\n]*)/);
      const cancelMatch     = rawReply.includes('__CANCEL_BOOKING__');

      // Procesar cita confirmada — primero intenta el bloque, si no hay usa extracción con Haiku
      let booking = parseBooking(rawReply);
      if (!booking && isConfirmationMessage(cleanReply(rawReply))) {
        booking = await extractBookingWithHaiku([...history, { role: 'assistant', content: rawReply }]);
        if (booking) booking.clientPhone = from;
      }

      // Antes de confirmar: que ese cupo siga libre en la agenda real (página + panel + otros chats).
      // Si se cruza, no se guarda y el cliente recibe otras horas en lugar de la confirmación.
      if (booking) {
        try {
          const iso = toISODate(booking.date, new Date().toISOString());
          const h = hourOf(String(booking.date || '').split(/a las/i)[1] || '') ?? hourOf(booking.date || '');
          if (iso && h != null) {
            const free = await freeAtShared(supabaseAdmin, iso, `${String(h).padStart(2, '0')}:00`, hoursOf(booking.service));
            if (free < 1) {
              const { pretty: other } = await availabilityText(supabaseAdmin, { days: 7, hours: hoursOf(booking.service) }).catch(() => ({ pretty: '' }));
              const nm = (booking.clientName || '').split(/\s+/)[0];
              console.log('BOOKING BLOCKED: cupo lleno', iso, h, booking.service);
              booking = null;
              rawReply = `${nm ? nm + ', ' : ''}qué pena contigo: ese horario (${fmtHour(h)}) se acaba de ocupar y todavía no quedó agendado.${other ? ` Tengo libre: ${other}.` : ''} ¿Cuál te sirve?`;
            }
          }
        } catch (e) { console.error('BOOKING SLOT CHECK ERROR:', e?.message); }
      }

      // Construir meta para Supabase
      const meta = { last_visit_date: new Date().toISOString() };
      if (emailMatch) {
        const capturedEmail = emailMatch[1].trim();
        if (capturedEmail && capturedEmail !== 'no_proporcionado' && capturedEmail.includes('@')) {
          meta.client_email = capturedEmail;
        }
      }

      // Nombre: tomar del tag o, si falta y la conversación tiene suficiente contexto,
      // extraer con Haiku como respaldo
      const historyWithReply = [...history, { role: 'assistant', content: rawReply }];
      let capturedName = nameMatch ? nameMatch[1].trim() : null;
      if (!capturedName && !conv.client_name) {
        const userTurns = history.filter(m => m.role === 'user').length;
        if (userTurns >= 2) {
          capturedName = await extractNameWithHaiku(historyWithReply);
          if (capturedName) console.log('NAME via Haiku fallback:', capturedName);
        }
      }
      if (capturedName) {
        meta.client_name = capturedName;
        (async () => {
          try {
            await supabaseAdmin.from('clients').upsert(
              { phone: from, name: capturedName, updated: new Date().toISOString() },
              { onConflict: 'phone' }
            );
          } catch (_) {}
        })();
      }
      if (leadMatch)  meta.lead_type   = leadMatch[1].trim();
      if (objMatch)   meta.objection   = objMatch[1].trim();

      // Clasificación de conversión
      if (leadStatusMatch) {
        const ls = leadStatusMatch[1].trim();
        const yaEsEfectivo = conv.remarketing_status === 'efectivo' || conv.remarketing_status === 'converted';
        if (ls === 'potencial' && !yaEsEfectivo && conv.remarketing_status !== 'potencial') {
          meta.remarketing_status = 'potencial';
          sendLeadCAPI(from, capturedName || conv.client_name).catch(() => {});
        }
        if (ls === 'otro' && !yaEsEfectivo && conv.remarketing_status !== 'otro') {
          meta.remarketing_status = 'otro';
        }
      }
      // Si el cliente era desinteresado y vuelve a escribir → potencial de nuevo (excepto si era "otro")
      if ((conv.remarketing_status === 'desinteresado' || conv.remarketing_status === 'lost') && conv.remarketing_status !== 'otro') {
        meta.remarketing_status = 'potencial';
      }
      // Si Isabella detecta objeción fuerte → desinteresado (solo si era potencial, no efectivo)
      if (objMatch && conv.remarketing_status === 'potencial') {
        // No lo marcamos automáticamente — la admin lo hace manualmente
        // Pero sí guardamos la objeción para que la vea en el panel
      }

      if (booking) {
        if (booking.clientName)  meta.client_name  = booking.clientName;
        if (booking.service)     meta.last_service  = booking.service;
        if (booking.vehicleType) meta.vehicle_type  = booking.vehicleType;
        if (booking.placa && booking.placa !== 'no_proporcionado') meta.vehicle_plate = booking.placa;
        if (booking.clientEmail && booking.clientEmail !== 'no_proporcionado') meta.client_email = booking.clientEmail;
        if (booking.cedula && booking.cedula !== 'no_proporcionado') meta.cedula = booking.cedula;
        if (booking.direccion && booking.direccion !== 'no_aplica' && booking.direccion !== 'no_proporcionado') meta.direccion = booking.direccion;
        meta.last_visit_date = new Date().toISOString();
        meta.remarketing_status = 'efectivo';
      }

      // Capturar cumpleaños — actualiza la cita más reciente del cliente
      if (birthdayMatch) {
        const bday = birthdayMatch[1].trim();
        if (bday && bday !== 'no_proporcionado') {
          meta.client_birthday = bday;
          (async () => {
            try {
              const { data: appts } = await supabaseAdmin
                .from('appointments')
                .select('id')
                .eq('client_phone', from)
                .order('created_date', { ascending: false })
                .limit(1);
              if (appts?.[0]?.id) {
                await supabaseAdmin
                  .from('appointments')
                  .update({ client_birthday: bday })
                  .eq('id', appts[0].id);
              }
            } catch (_) {}
          })();
        }
      }

      // Pausar bot automáticamente cuando escala a Isabella
      if (escalateMatch) meta.bot_paused = true;

      // Cancelar cita más reciente del cliente
      if (cancelMatch) {
        (async () => {
          try {
            const { data: appts } = await supabaseAdmin
              .from('appointments')
              .select('id')
              .eq('client_phone', from)
              .in('status', ['pending', 'confirmada', 'en_proceso'])
              .order('created_date', { ascending: false })
              .limit(1);
            if (appts?.[0]?.id) {
              const { error } = await supabaseAdmin
                .from('appointments')
                .update({ status: 'cancelada' })
                .eq('id', appts[0].id);
              if (error) console.error('CANCEL ERROR:', error);
              else console.log('CANCEL OK: cita', appts[0].id, 'marcada cancelada');
            }
          } catch (e) {
            console.error('CANCEL ERROR:', e);
          }
        })();
      }

      history.push({ role: 'assistant', content: rawReply, timestamp: new Date().toISOString() });
      await saveHistory(from, history, meta);

      if (booking) {
        // Extraer hora del campo FECHA (ej: "miércoles, 7 de mayo de 2026 a las 9:00")
        const timeMatch = booking.date?.match(/(\d{1,2}):(\d{2})/);
        const bookingTime = timeMatch ? `${timeMatch[1]}:${timeMatch[2]}` : null;

        // Construir traslado con dirección incluida si aplica
        let trasladoFinal = null;
        if (booking.traslado && booking.traslado !== 'sin traslado' && booking.traslado !== 'no_proporcionado') {
          trasladoFinal = booking.traslado;
          if (booking.direccion && booking.direccion !== 'no_aplica' && booking.direccion !== 'no_proporcionado') {
            trasladoFinal += ` · Dir: ${booking.direccion}`;
          }
        }

        const originMap = { whatsapp: 'Bot', instagram: 'Instagram', messenger: 'Facebook' };
        const insertPayload = {
          service: booking.service,
          vehicle_type: booking.vehicleType,
          date: booking.date,
          time: bookingTime,
          price_display: booking.priceDisplay,
          confirmation_code: booking.confirmationCode,
          client_name: booking.clientName,
          client_phone: platform === 'whatsapp' ? from : (booking.clientPhone || null),
          client_email: booking.clientEmail && booking.clientEmail !== 'no_proporcionado' ? booking.clientEmail : null,
          traslado: trasladoFinal,
          cedula: booking.cedula && booking.cedula !== 'no_proporcionado' ? booking.cedula : null,
          placa: booking.placa && booking.placa !== 'no_proporcionado' ? booking.placa : null,
          status: 'confirmada',
          channel: platform,
          origin: originMap[platform] || 'Bot',
          lead_type: meta.lead_type || conv.lead_type || null,
          created_date: new Date().toISOString(),
        };
        // Si la conversación empezó en un anuncio de WhatsApp, la cita guarda el clic (ctwa_clid)
        const adSrc = history.find(m => m.type === 'ad_source');
        if (adSrc) insertPayload.attribution = { channel: 'Anuncios Meta', source: 'ctwa', ctwa_clid: adSrc.ctwa_clid || null, ad_id: adSrc.source_id || null, headline: adSrc.headline || null };

        const { error: insertError } = await supabaseAdmin.from('appointments').insert(insertPayload);
        if (insertError) console.error('APPT INSERT ERROR:', JSON.stringify(insertError), 'PAYLOAD:', JSON.stringify(insertPayload));
        else {
          sendMetaCAPI({ ...booking, clientPhone: from }, from).catch(() => {});
          // Cita agendada desde un anuncio de WhatsApp → "LeadSubmitted" en el canal de mensajes
          if (adSrc?.ctwa_clid) sendWhatsAppEvent('LeadSubmitted', { ...insertPayload, client_phone: from }, parsePrice(booking.priceDisplay)).catch(() => {});
        }

        // Sincronizar cliente en tabla clients — siempre usar 'from' (número WhatsApp real)
        const { error: clientUpsertError } = await supabaseAdmin.from('clients').upsert({
          phone: from,
          name: booking.clientName,
          last_service: booking.service,
          last_date: new Date().toISOString(),
          updated: new Date().toISOString(),
        }, { onConflict: 'phone' });
        if (clientUpsertError) console.error('Client upsert error:', clientUpsertError);

        const waPhone = '573156071041';
        const waMsg = encodeURIComponent(`Hola ${booking.clientName || 'cliente'}, te confirmo tu cita para el ${booking.date}. Servicios: ${booking.service}. Código: ${booking.confirmationCode}.`);
        const waUrl = `https://api.whatsapp.com/send/?phone=${waPhone}&text=${waMsg}`;
        const calUrl = buildCalendarUrl(booking);

        // Conductores activos del equipo (para traslados)
        const emailCfg = await getBotConfig().catch(() => ({}));
        const activeDrivers = (emailCfg.pickup_team || []).filter(m => m.active).map(m => m.name);

        // Email al CLIENTE — confirmación de cita
        const clientEmailHtml = `
<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F4F1EC;font-family:Georgia,serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1EC;padding:40px 16px">
<tr><td align="center">
<table width="100%" style="max-width:560px;background:#ffffff;border-radius:2px;overflow:hidden;box-shadow:0 4px 32px rgba(0,0,0,0.10)">
  <tr><td style="background:#0A0A0A;padding:36px 40px;text-align:center;border-bottom:3px solid #C9A84C">
    <img src="https://www.esteticarmanizales.com/logo.png" alt="Esteticar" width="120" style="display:block;margin:0 auto 12px;height:auto" />
    <div style="color:#C9A84C;font-size:9px;letter-spacing:4px;font-family:Arial,sans-serif;font-weight:600;text-transform:uppercase">Custodia Vehicular Premium · Manizales</div>
  </td></tr>
  <tr><td style="background:#0A0A0A;padding:0 40px 28px;text-align:center">
    <div style="display:inline-block;background:#C9A84C;color:#0A0A0A;font-family:Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:3px;text-transform:uppercase;padding:7px 20px;border-radius:2px">Cita confirmada</div>
  </td></tr>
  <tr><td style="padding:36px 40px 0">
    <p style="margin:0;font-size:22px;color:#0A0A0A;font-weight:400;line-height:1.3">Hola, ${booking.clientName || 'cliente'}.</p>
    <p style="margin:10px 0 0;font-size:14px;color:#888;font-family:Arial,sans-serif;line-height:1.6">Tu cita en Esteticar está confirmada. Aquí están todos los detalles.</p>
    <div style="margin:24px 0 0;height:1px;background:linear-gradient(90deg,#C9A84C 0%,#f4f1ec 100%)"></div>
  </td></tr>
  <tr><td style="padding:28px 40px">
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td width="44%" style="padding:14px 16px;background:#FAF8F4;border-radius:2px 0 0 2px;font-family:Arial,sans-serif;font-size:10px;color:#A0916E;letter-spacing:2px;text-transform:uppercase;font-weight:600;vertical-align:middle">Servicio</td>
        <td style="padding:14px 16px;background:#FAF8F4;border-radius:0 2px 2px 0;font-size:15px;color:#0A0A0A;font-weight:600;vertical-align:middle">${booking.service}</td>
      </tr>
      <tr><td colspan="2" style="height:4px"></td></tr>
      <tr>
        <td style="padding:14px 16px;background:#FAF8F4;font-family:Arial,sans-serif;font-size:10px;color:#A0916E;letter-spacing:2px;text-transform:uppercase;font-weight:600;vertical-align:middle">Fecha y hora</td>
        <td style="padding:14px 16px;background:#FAF8F4;font-size:15px;color:#0A0A0A;font-weight:600;vertical-align:middle">${booking.date}</td>
      </tr>
      ${booking.traslado && booking.traslado !== 'sin traslado' && booking.traslado !== 'no_proporcionado' ? `
      <tr><td colspan="2" style="height:4px"></td></tr>
      <tr>
        <td style="padding:14px 16px;background:#FAF8F4;font-family:Arial,sans-serif;font-size:10px;color:#A0916E;letter-spacing:2px;text-transform:uppercase;font-weight:600;vertical-align:middle">Traslado</td>
        <td style="padding:14px 16px;background:#FAF8F4;font-size:14px;color:#555;vertical-align:middle">${booking.traslado}</td>
      </tr>
      ${activeDrivers.length > 0 ? `
      <tr><td colspan="2" style="height:4px"></td></tr>
      <tr>
        <td style="padding:14px 16px;background:#FAF8F4;font-family:Arial,sans-serif;font-size:10px;color:#A0916E;letter-spacing:2px;text-transform:uppercase;font-weight:600;vertical-align:middle">${/recogida y entrega/i.test(booking.traslado||'') ? 'Tu vehículo será recogido y entregado por' : /recogida/i.test(booking.traslado||'') ? 'Tu vehículo será recogido por' : 'Tu vehículo será entregado por'}</td>
        <td style="padding:14px 16px;background:#FAF8F4;font-size:14px;color:#0A0A0A;font-weight:600;vertical-align:middle">${activeDrivers.join(' o ')}</td>
      </tr>` : ''}` : ''}
    </table>
  </td></tr>
  <tr><td style="padding:0 40px 36px">
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td width="100%" style="padding:20px 24px;background:#0A0A0A;border-radius:2px;text-align:center">
          ${(() => { const t = calcTotal(booking); return t.traslado > 0 ? `
          <div style="font-family:Arial,sans-serif;font-size:9px;color:#A0916E;letter-spacing:3px;text-transform:uppercase;margin-bottom:4px">Servicio</div>
          <div style="font-size:16px;color:#A0916E;font-family:Arial,sans-serif;margin-bottom:6px">${booking.priceDisplay}</div>
          <div style="font-family:Arial,sans-serif;font-size:9px;color:#A0916E;letter-spacing:3px;text-transform:uppercase;margin-bottom:4px">Traslado</div>
          <div style="font-size:16px;color:#A0916E;font-family:Arial,sans-serif;margin-bottom:10px">+ ${formatCOP(t.traslado)}</div>
          <div style="height:1px;background:#2a2a2a;margin-bottom:10px"></div>
          <div style="font-family:Arial,sans-serif;font-size:9px;color:#A0916E;letter-spacing:3px;text-transform:uppercase;margin-bottom:6px">Total</div>
          <div style="font-size:22px;font-weight:700;color:#C9A84C;font-family:Arial,sans-serif">${formatCOP(t.total)}</div>
          ` : `
          <div style="font-family:Arial,sans-serif;font-size:9px;color:#A0916E;letter-spacing:3px;text-transform:uppercase;margin-bottom:6px">Valor</div>
          <div style="font-size:22px;font-weight:700;color:#C9A84C;font-family:Arial,sans-serif">${booking.priceDisplay}</div>
          `; })()}
        </td>
      </tr>
    </table>
  </td></tr>
  <tr><td style="padding:0 40px 36px">
    <div style="padding:20px 24px;background:#0A0A0A;border-radius:2px;text-align:center">
      <p style="margin:0;font-size:14px;color:#C9A84C;font-style:italic;line-height:1.7">"Cuidamos tu vehículo como si fuera nuestro."</p>
    </div>
  </td></tr>
  ${calUrl ? `<tr><td style="padding:0 40px 16px;text-align:center">
    <a href="${calUrl}" style="display:inline-block;background:#0A0A0A;color:#C9A84C;font-family:Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;text-decoration:none;padding:15px 36px;border-radius:50px;border:1.5px solid #C9A84C">Agregar a Google Calendar →</a>
  </td></tr>` : '<tr><td style="height:8px"></td></tr>'}
  <tr><td style="padding:0 40px 40px;text-align:center">
    <div style="font-family:Arial,sans-serif;font-size:11px;color:#999;margin-bottom:12px;letter-spacing:1px;text-transform:uppercase">Cómo llegar</div>
    <div style="display:inline-flex;gap:12px;flex-wrap:wrap;justify-content:center">
      <a href="https://maps.google.com/?q=Cra+27+%2348-26,+Manizales,+Colombia" style="display:inline-block;background:#4285F4;color:#ffffff;font-family:Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:1px;text-decoration:none;padding:13px 28px;border-radius:50px">Google Maps</a>
      <a href="https://waze.com/ul?q=Cra+27+48-26+Manizales&navigate=yes" style="display:inline-block;background:#33CCFF;color:#ffffff;font-family:Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:1px;text-decoration:none;padding:13px 28px;border-radius:50px">Waze</a>
    </div>
  </td></tr>
  <tr><td style="background:#0A0A0A;padding:24px 40px;text-align:center">
    <div style="font-family:Arial,sans-serif;font-size:11px;color:#C9A84C;letter-spacing:3px;text-transform:uppercase;margin-bottom:6px">Esteticar</div>
    <div style="font-family:Arial,sans-serif;font-size:11px;color:#555;margin-bottom:4px">Carrera 27 #48-26 · Manizales, Colombia</div>
    <div style="font-family:Arial,sans-serif;font-size:11px;color:#444">www.esteticarmanizales.com</div>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

        // Notificación Telegram al equipo
        notifyBooking(booking, from, platform, activeDrivers, trasladoFinal, meta.lead_type || conv.lead_type, meta.remarketing_status || conv.remarketing_status).catch(() => {});

        const baseUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000';
        // Enviar al cliente (si tiene correo)
        const clientEmail = booking.clientEmail && booking.clientEmail !== 'no_proporcionado' ? booking.clientEmail : (meta.client_email || null);
        if (clientEmail) {
          fetch(`${baseUrl}/api/notify`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'email', subject: `Tu cita en Esteticar`, html: clientEmailHtml, to: clientEmail }),
          }).catch(() => {});
        }
      }

      // Escalación al equipo — notificación en Telegram
      if (escalateMatch) {
        const clientRef  = platform === 'whatsapp' ? from : `(${platform}) ID ${rawSenderId}`;
        const clientName = meta.client_name || conv.client_name || null;
        notifyTeam(clientRef, escalateMatch[1].trim(), clientName, platform).catch(() => {});
      }

      // Pausa natural: proporcional a la longitud de la respuesta + ruido aleatorio
      // Simula velocidad de escritura humana sin que nunca sea demasiado lento
      const reply = cleanReply(rawReply);
      const charDelay = Math.min(reply.length * 18, 2200); // ~18ms por carácter, máx 2.2s
      const noise = 300 + Math.random() * 700;             // 300-1000ms de variación
      await sleep(charDelay + noise);
      if (reply) await sendFn(from, reply);

    } catch (err) {
      console.error('WhatsApp webhook error:', err);
    }
    return res.status(200).send('OK');
  }

  res.status(405).send('Method not allowed');
}

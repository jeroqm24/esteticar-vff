// Respuestas del bot para lo que va con cotización: explica el servicio y pide los datos para cotizar.
// Los tiempos salen del catálogo de la página.
import { SERVICES, timeLabel } from '../../src/lib/constants.js';

const SITE = 'https://www.esteticarmanizales.com';
export const PORTFOLIO_URL = `${SITE}/portafolio.pdf`;
const plain = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const timeOf = (id) => timeLabel(SERVICES.find((s) => s.id === id)?.time);

/** Qué servicio con cotización está pidiendo: [], ['ceramico'], ['wrap'] o los dos */
export const quoteTopics = (text) => {
  const t = plain(text);
  const out = [];
  if (/\b[cs]eramic[oa]s?\b|\bceramic\b|nano ?ceramic/.test(t)) out.push('ceramico');
  if (/\bwrap+(ing|ear|eo|ed)?s?\b|\bvinil[oa]s?\b|\bforrar(lo|la)?\b|\b(cambi\w*|otro)\s+(de\s+|el\s+|su\s+)?color\b/.test(t)) out.push('wrap');
  return out;
};

export const quoteText = (topics, { name = '', platform = 'whatsapp', text = '' } = {}) => {
  const first = /^@/.test(String(name || '')) ? '' : String(name || '').trim().split(/\s+/)[0];
  const moto = /\bmotos?\b|\bmotocicleta/.test(plain(text));
  const b = (s) => (platform === 'whatsapp' ? `*${s}*` : s); // la negrita solo existe en WhatsApp
  const src = platform === 'instagram' ? 'instagram' : platform === 'messenger' ? 'facebook' : 'whatsapp';
  const ceramicId = moto ? 'recubrimiento-ceramico-moto' : 'recubrimiento-ceramico';
  const parts = [];
  if (topics.includes('ceramico')) {
    parts.push(`${b('Recubrimiento cerámico')}\nEs una capa que protege la pintura.\n`
      + '• Hasta 5 años contra el sol, los químicos y los rayones finos\n'
      + '• El agua y el polvo resbalan\n• El color se ve más profundo y brillante\n'
      + `• Se demora ${timeOf(ceramicId)}`);
  }
  if (topics.includes('wrap')) {
    parts.push(`${b('Wrap')}\nEs cambiar el color de tu carro con vinilo, sin pintarlo.\n`
      + '• La pintura original queda debajo\n• Tú eliges el color y el acabado\n'
      + `• Se demora ${timeOf('wrap')}${moto ? '\n• Lo hacemos en carro y camioneta' : ''}`);
  }
  const page = topics.length > 1 ? '/' : `/servicios/${topics[0] === 'wrap' ? 'wrap' : ceramicId}`;
  return `Hola${first ? ' ' + first : ''}, claro que sí. Te cuento:\n\n${parts.join('\n\n')}\n\n`
    + `El precio depende de tu vehículo. ${b('Escríbenos aquí la marca, el modelo y el año')} y te cotizamos.\n\n`
    + `Si quieres, aparta tu día sin pagar nada:\n${SITE}${page}?utm_source=${src}&utm_medium=chat\n\n`
    + `Portafolio: ${PORTFOLIO_URL}`;
};

export const QUOTE_ACK = 'Listo, recibimos tus datos. En un momento te enviamos la cotización por aquí.';

/** Última explicación enviada, si el cliente todavía está en esa conversación (48 horas) */
export const openQuote = (history, now = Date.now()) => {
  const last = [...(history || [])].reverse().find((m) => m.type === 'quote_info');
  return last && now - new Date(last.timestamp).getTime() < 48 * 3600 * 1000 ? last : null;
};

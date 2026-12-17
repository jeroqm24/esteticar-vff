// Lectura automática del comprobante de pago (Nequi, Bancolombia, Bre-B…) con Claude.
// Extrae los datos y los compara con la reserva. Si todo cuadra, la reserva se aprueba sola;
// si algo no cuadra o no se puede leer, queda para que el equipo la revise en el panel.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || process.env.VITE_ANTHROPIC_API_KEY });

const ReceiptSchema = z.object({
  es_comprobante: z.boolean().describe('true si la imagen es un comprobante de transferencia o pago'),
  exitosa: z.boolean().describe('true si el comprobante dice que el pago fue exitoso / enviado / aprobado'),
  monto: z.number().describe('Monto transferido en pesos colombianos, sin decimales. 0 si no se ve'),
  fecha: z.string().describe('Fecha del pago en formato YYYY-MM-DD, o cadena vacía si no se ve'),
  destino: z.string().describe('Número de celular, cuenta o llave de destino tal como aparece (puede venir enmascarado con *), o vacío'),
  destinatario: z.string().describe('Nombre del destinatario tal como aparece, o vacío'),
  referencia: z.string().describe('Número de referencia, comprobante o autorización, o vacío'),
  banco: z.string().describe('App o banco: Nequi, Bancolombia, Daviplata, Bre-B, otro'),
  sospechoso: z.boolean().describe('true si la imagen parece editada, recortada de forma rara o no es una captura real'),
});

const MEDIA = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };

/** Lee el comprobante. bytes: Buffer. ext: jpg|png|webp|pdf (heic no se puede leer). */
export async function readReceipt(bytes, ext) {
  const media = MEDIA[String(ext).toLowerCase()];
  if (!media || !process.env.ANTHROPIC_API_KEY && !process.env.VITE_ANTHROPIC_API_KEY) return null;
  const data = Buffer.from(bytes).toString('base64');
  const file = media === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: media, data } }
    : { type: 'image', source: { type: 'base64', media_type: media, data } };
  const res = await anthropic.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 8000,
    output_config: { effort: 'low', format: zodOutputFormat(ReceiptSchema) },
    messages: [{
      role: 'user',
      content: [file, { type: 'text', text: 'Este es el comprobante que un cliente subió para pagar una reserva en un taller de Colombia. Extrae los datos tal como aparecen en la imagen; no supongas lo que no se ve.' }],
    }],
  });
  if (res.stop_reason === 'refusal') return null;
  return res.parsed_output || null;
}

const onlyDigits = (s) => String(s || '').replace(/\D/g, '');

// ¿El destinatario es el titular de las cuentas? Acepta nombres tapados por el banco ("Jer*** Qui***").
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function holderMatches(destinatario, holder) {
  const want = plain(holder).split(/[^a-zñ]+/).filter((t) => t.length >= 3);
  const got = plain(destinatario).split(/\s+/).filter(Boolean);
  if (!want.length || !got.length) return false;
  const hits = want.filter((h) => got.some((g) => {
    const letters = g.replace(/[^a-zñ]/g, '');
    if (g.includes('*')) return letters.length >= 2 && h.startsWith(letters);
    return letters === h;
  })).length;
  return hits >= Math.min(2, want.length);
}

/**
 * Compara lo leído con la reserva y las cuentas del negocio.
 * Devuelve { ok, motivos[] }. ok = true solo si todo cuadra.
 */
export function checkReceipt(r, { deposit, pagos, today }) {
  const motivos = [];
  if (!r) return { ok: false, motivos: ['No se pudo leer el comprobante'] };
  if (!r.es_comprobante) motivos.push('La imagen no parece un comprobante');
  if (!r.exitosa) motivos.push('El comprobante no dice que el pago fue exitoso');
  if (r.sospechoso) motivos.push('La imagen parece editada');
  if (!(r.monto >= (deposit || 0) - 1) || !r.monto) motivos.push(`Llegaron $${Number(r.monto || 0).toLocaleString('es-CO')} y el anticipo es $${Number(deposit || 0).toLocaleString('es-CO')}`);

  // Destino: debe coincidir con alguna cuenta del negocio (se aceptan números enmascarados: últimos 4 dígitos)
  const dest = onlyDigits(r.destino);
  const cuentas = [pagos?.nequi, pagos?.bancolombia, pagos?.breb].map(onlyDigits).filter((c) => c.length >= 4);
  const destOk = (dest.length >= 4 && cuentas.some((c) => c === dest || c.endsWith(dest.slice(-4)) || dest.endsWith(c.slice(-4))))
    || holderMatches(r.destinatario, pagos?.holder);
  if (!destOk) motivos.push('No coincide la cuenta de destino');

  // Fecha: hoy o ayer
  if (r.fecha) {
    const days = Math.round((Date.parse(today) - Date.parse(r.fecha)) / 86400000);
    if (!(days >= 0 && days <= 1)) motivos.push(`La fecha del pago (${r.fecha}) no es reciente`);
  } else motivos.push('No se ve la fecha del pago');

  return { ok: motivos.length === 0, motivos };
}

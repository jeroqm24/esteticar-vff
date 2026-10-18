import { z } from "zod";
import { supabase } from "../../lib/supabase";
import { esPlacaValida, normalizarPlaca, type FilaCuenta } from "./comision";
import { hoyBogota } from "./formato";

const entero = z.coerce.number().int();
const pct = z.coerce.number().min(0, "El % no puede ser negativo").max(100, "El % no puede pasar de 100");

export const MecanicoSchema = z.object({
  id: z.string().uuid(),
  created_at: z.string(),
  negocio_id: z.string().uuid(),
  codigo: z.string(),
  nombre: z.string(),
  taller: z.string().nullable(),
  telefono: z.string().nullable(),
  comision_pct: z.coerce.number(),
  token_portal: z.string().uuid(),
  activo: z.boolean(),
  exclusividad_override: z.boolean().nullable(),
});
export type Mecanico = z.infer<typeof MecanicoSchema>;

export const ReferidoSchema = z.object({
  id: z.string().uuid(),
  created_at: z.string(),
  mecanico_id: z.string().uuid(),
  cupon_id: z.string().uuid().nullable(),
  reserva_id: z.string().nullable(),
  fecha: z.string(),
  placa: z.string(),
  cliente: z.string(),
  servicio: z.string(),
  valor: entero,
  comision_pct: z.coerce.number(),
  comision: entero,
});
export type Referido = z.infer<typeof ReferidoSchema>;

const FilaCuentaSchema: z.ZodType<FilaCuenta> = z.object({
  mecanico_id: z.string().uuid(),
  codigo: z.string(),
  nombre: z.string(),
  taller: z.string().nullable(),
  telefono: z.string().nullable(),
  activo: z.boolean(),
  carros: entero,
  ventas: entero,
  comision: entero,
  pagado: entero.nullable(),
  fecha_pago: z.string().nullable(),
});

const telefonoOpcional = z
  .string()
  .transform((s) => s.replace(/\D/g, ""))
  .refine((s) => s === "" || /^[0-9]{10}$/.test(s), "El celular debe tener 10 dígitos");

export const MecanicoFormSchema = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre del mecánico"),
  taller: z.string().trim(),
  telefono: telefonoOpcional,
  comision_pct: pct,
});
export type MecanicoForm = z.input<typeof MecanicoFormSchema>;

export const ReferidoFormSchema = z.object({
  mecanico_id: z.string().uuid("Elige el mecánico"),
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha")
    .refine((f) => f <= hoyBogota(), "La fecha no puede ser futura"),
  placa: z.string().refine(esPlacaValida, "Placa inválida: usa ABC123 o ABC12D").transform(normalizarPlaca),
  cliente: z.string().trim().min(2, "Escribe el nombre del cliente"),
  servicio: z.string().trim().min(2, "Elige o escribe el servicio"),
  valor: z.coerce.number().int("El valor va sin decimales").positive("El valor debe ser mayor que cero"),
});
export type ReferidoForm = z.input<typeof ReferidoFormSchema>;

/** Convierte el error de Postgres/PostgREST en un mensaje para mostrar. */
function falla(error: { message: string } | null, contexto: string): never {
  const msg = error?.message ?? "Error desconocido";
  if (/Failed to fetch|NetworkError/i.test(msg)) throw new Error("Sin conexión. Revisa el internet e intenta de nuevo.");
  if (/permission denied|JWT|not authenticated/i.test(msg)) throw new Error("Tu sesión expiró. Vuelve a entrar al panel.");
  throw new Error(`${contexto}: ${msg}`);
}

export async function listarMecanicos(negocioId: string): Promise<Mecanico[]> {
  const { data, error } = await supabase
    .from("mecanicos")
    .select("id, created_at, negocio_id, codigo, nombre, taller, telefono, comision_pct, token_portal, activo, exclusividad_override")
    .eq("negocio_id", negocioId)
    .order("codigo");
  if (error) falla(error, "No se pudieron cargar los mecánicos");
  return z.array(MecanicoSchema).parse(data);
}

export async function crearMecanico(negocioId: string, form: MecanicoForm): Promise<{ mecanico: Mecanico; pin: string }> {
  const f = MecanicoFormSchema.parse(form);
  const { data, error } = await supabase.rpc("aliados_crear_mecanico", {
    p_negocio_id: negocioId, p_nombre: f.nombre, p_taller: f.taller, p_telefono: f.telefono, p_comision_pct: f.comision_pct,
  });
  if (error) falla(error, "No se pudo crear el mecánico");
  const r = MecanicoSchema.extend({ pin: z.string().regex(/^\d{4}$/) }).parse(data);
  const { pin, ...mecanico } = r;
  return { mecanico, pin };
}

export async function editarMecanico(id: string, form: MecanicoForm, activo: boolean): Promise<Mecanico> {
  const f = MecanicoFormSchema.parse(form);
  const { data, error } = await supabase.rpc("aliados_editar_mecanico", {
    p_id: id, p_nombre: f.nombre, p_taller: f.taller, p_telefono: f.telefono, p_comision_pct: f.comision_pct, p_activo: activo,
  });
  if (error) falla(error, "No se pudo guardar el mecánico");
  return MecanicoSchema.parse(data);
}

export async function regenerarPin(id: string): Promise<string> {
  const { data, error } = await supabase.rpc("aliados_regenerar_pin", { p_id: id });
  if (error) falla(error, "No se pudo generar el PIN");
  return z.string().regex(/^\d{4}$/).parse(data);
}

export async function registrarReferido(form: ReferidoForm): Promise<Referido> {
  const f = ReferidoFormSchema.parse(form);
  const { data, error } = await supabase.rpc("aliados_registrar_referido", {
    p_mecanico_id: f.mecanico_id, p_fecha: f.fecha, p_placa: f.placa, p_cliente: f.cliente, p_servicio: f.servicio, p_valor: f.valor,
  });
  if (error) falla(error, "No se pudo registrar el referido");
  return ReferidoSchema.parse(data);
}

export async function eliminarReferido(id: string): Promise<void> {
  const { error } = await supabase.rpc("aliados_eliminar_referido", { p_id: id });
  if (error) falla(error, "No se pudo borrar el referido");
}

export async function cuentasMes(negocioId: string, mes: string): Promise<FilaCuenta[]> {
  const { data, error } = await supabase.rpc("aliados_cuentas_mes", { p_negocio_id: negocioId, p_mes: mes });
  if (error) falla(error, "No se pudieron cargar las cuentas");
  return z.array(FilaCuentaSchema).parse(data);
}

export async function referidosDelMes(mecanicoId: string, mes: string): Promise<Referido[]> {
  const [anio, m] = mes.split("-").map(Number) as [number, number];
  const fin = new Date(Date.UTC(anio, m, 0)).getUTCDate();
  const { data, error } = await supabase
    .from("referidos")
    .select("id, created_at, mecanico_id, cupon_id, reserva_id, fecha, placa, cliente, servicio, valor, comision_pct, comision")
    .eq("mecanico_id", mecanicoId)
    .gte("fecha", `${mes}-01`)
    .lte("fecha", `${mes}-${String(fin).padStart(2, "0")}`)
    .order("fecha", { ascending: false })
    .limit(500);
  if (error) falla(error, "No se pudo cargar el detalle");
  return z.array(ReferidoSchema).parse(data);
}

export async function marcarPago(mecanicoId: string, mes: string): Promise<void> {
  const { error } = await supabase.rpc("aliados_marcar_pago", { p_mecanico_id: mecanicoId, p_mes: mes });
  if (error) falla(error, "No se pudo marcar el pago");
}

export async function deshacerPago(mecanicoId: string, mes: string): Promise<void> {
  const { error } = await supabase.rpc("aliados_deshacer_pago", { p_mecanico_id: mecanicoId, p_mes: mes });
  if (error) falla(error, "No se pudo deshacer el pago");
}

export function linkPortal(token: string): string {
  return `${window.location.origin}/aliado/${token}`;
}

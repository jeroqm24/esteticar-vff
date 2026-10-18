import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { listarMecanicos, ReferidoFormSchema, registrarReferido, type Mecanico } from "../lib/api";
import { calcularComision } from "../lib/comision";
import { formatCOP, hoyBogota } from "../lib/formato";
import type { Negocio } from "../lib/negocio";
import { Boton, Campo, claseInput, ErrorEstado, Skeleton, useToast, Vacio } from "../ui/ui";
import type { Seccion } from "./tipos";

interface Props { negocio: Negocio; onRegistrado: () => void; onIrA: (s: Seccion) => void }

const OTRO = "__otro__";
const vacio = () => ({ mecanico_id: "", fecha: hoyBogota(), placa: "", cliente: "", servicio: "", valor: "" });

export default function RegistrarReferido({ negocio, onRegistrado, onIrA }: Props) {
  const toast = useToast();
  const [mecanicos, setMecanicos] = useState<Mecanico[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [error, setError] = useState("");
  const [form, setForm] = useState(vacio);
  const [servicioSel, setServicioSel] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(async () => {
    setEstado("cargando");
    try {
      setMecanicos((await listarMecanicos(negocio.id)).filter((m) => m.activo));
      setEstado("listo");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEstado("error");
    }
  }, [negocio.id]);

  useEffect(() => { void cargar(); }, [cargar]);

  const mecanico = mecanicos.find((m) => m.id === form.mecanico_id);
  const valorNum = Number(form.valor.replace(/\D/g, "")) || 0;
  const comision = useMemo(() => (mecanico ? calcularComision(valorNum, mecanico.comision_pct) : 0), [mecanico, valorNum]);

  const set = (campo: keyof ReturnType<typeof vacio>, valor: string) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: "" }));
  };

  const elegirServicio = (nombre: string) => {
    setServicioSel(nombre);
    if (nombre === OTRO) { set("servicio", ""); return; }
    const s = negocio.servicios.find((x) => x.nombre === nombre);
    setForm((f) => ({ ...f, servicio: nombre, valor: s?.precio ? String(s.precio) : f.valor }));
    setErrores((e) => ({ ...e, servicio: "", valor: "" }));
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const datos = { ...form, valor: valorNum };
    const r = ReferidoFormSchema.safeParse(datos);
    if (!r.success) {
      setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setEnviando(true);
    try {
      const ref = await registrarReferido(datos);
      toast("ok", `Referido registrado. Comisión de ${mecanico?.nombre}: ${formatCOP(ref.comision)}`);
      setForm((f) => ({ ...vacio(), mecanico_id: f.mecanico_id, fecha: f.fecha }));
      setServicioSel("");
      onRegistrado();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : String(err));
    } finally {
      setEnviando(false);
    }
  };

  if (estado === "cargando") return <Skeleton filas={5} />;
  if (estado === "error") return <ErrorEstado mensaje={error} onReintentar={() => void cargar()} />;
  if (mecanicos.length === 0) {
    return (
      <Vacio
        titulo="No hay mecánicos activos"
        texto="Para registrar un referido primero agrega al mecánico que te mandó el cliente."
        accion={<Boton onClick={() => onIrA("mecanicos")}>Agregar mecánico</Boton>}
      />
    );
  }

  const inv = (c: string) => (errores[c] ? { "aria-invalid": true, "aria-describedby": `ref-${c}-error` } : {});

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate className="bg-white rounded-2xl border border-black/[0.06] p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
      <p className="sm:col-span-2 font-body text-sm text-ec-text-muted">
        Úsalo para clientes que llegaron de parte de un mecánico pero sin cupón. La comisión se calcula con el % que tiene el mecánico hoy y no cambia aunque después le cambies el %.
      </p>

      <Campo id="ref-mecanico_id" etiqueta="Mecánico" error={errores.mecanico_id}>
        <select id="ref-mecanico_id" className={claseInput} value={form.mecanico_id} onChange={(e) => set("mecanico_id", e.target.value)} {...inv("mecanico_id")}>
          <option value="">Elige…</option>
          {mecanicos.map((m) => (
            <option key={m.id} value={m.id}>{m.codigo} · {m.nombre}{m.taller ? ` (${m.taller})` : ""} · {Number(m.comision_pct)}%</option>
          ))}
        </select>
      </Campo>

      <Campo id="ref-fecha" etiqueta="Fecha del servicio" error={errores.fecha}>
        <input id="ref-fecha" type="date" max={hoyBogota()} className={claseInput} value={form.fecha} onChange={(e) => set("fecha", e.target.value)} {...inv("fecha")} />
      </Campo>

      <Campo id="ref-cliente" etiqueta="Cliente" error={errores.cliente}>
        <input id="ref-cliente" autoComplete="off" className={claseInput} value={form.cliente} onChange={(e) => set("cliente", e.target.value)} placeholder="Nombre del cliente" {...inv("cliente")} />
      </Campo>

      <Campo id="ref-placa" etiqueta="Placa" error={errores.placa}>
        <input
          id="ref-placa"
          autoComplete="off"
          autoCapitalize="characters"
          className={`${claseInput} uppercase font-mono`}
          value={form.placa}
          onChange={(e) => set("placa", e.target.value.toUpperCase())}
          placeholder="ABC123"
          maxLength={8}
          {...inv("placa")}
        />
      </Campo>

      <Campo id="ref-servicio-sel" etiqueta="Servicio" error={servicioSel === OTRO ? undefined : errores.servicio}>
        <select id="ref-servicio-sel" className={claseInput} value={servicioSel} onChange={(e) => elegirServicio(e.target.value)} {...(servicioSel !== OTRO ? inv("servicio") : {})}>
          <option value="">Elige…</option>
          {negocio.servicios.map((s) => (
            <option key={s.nombre} value={s.nombre}>{s.nombre}{s.precio ? ` · ${formatCOP(s.precio)}` : ""}</option>
          ))}
          <option value={OTRO}>Otro servicio…</option>
        </select>
      </Campo>

      <Campo id="ref-valor" etiqueta="Valor cobrado" error={errores.valor} ayuda="Lo que pagó el cliente, en pesos.">
        <input
          id="ref-valor"
          inputMode="numeric"
          className={`${claseInput} tabular-nums`}
          value={valorNum ? formatCOP(valorNum) : ""}
          onChange={(e) => set("valor", e.target.value.replace(/\D/g, ""))}
          placeholder="$0"
          {...inv("valor")}
        />
      </Campo>

      {servicioSel === OTRO && (
        <div className="sm:col-span-2">
          <Campo id="ref-servicio" etiqueta="¿Qué servicio?" error={errores.servicio}>
            <input id="ref-servicio" className={claseInput} value={form.servicio} onChange={(e) => set("servicio", e.target.value)} placeholder="Ej: Lavado de motor y chasis" {...inv("servicio")} />
          </Campo>
        </div>
      )}

      <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-black/[0.06]">
        <p className="font-body text-sm text-ec-text-secondary" aria-live="polite">
          {mecanico && valorNum > 0
            ? <>Comisión para {mecanico.nombre}: <strong className="text-ec-dark">{formatCOP(comision)}</strong> ({Number(mecanico.comision_pct)}%)</>
            : "Elige el mecánico y el valor para ver la comisión."}
        </p>
        <Boton type="submit" cargando={enviando}>Registrar referido</Boton>
      </div>
    </form>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { crearMecanico, editarMecanico, linkPortal, listarMecanicos, MecanicoFormSchema, regenerarPin, type Mecanico } from "../lib/api";
import type { ConfigAliados, Negocio, Rol } from "../lib/negocio";
import { Boton, Campo, claseInput, Confirmar, copiar, ErrorEstado, Modal, Pill, Skeleton, useToast, Vacio } from "../ui/ui";

interface Props { negocio: Negocio; rol: Rol; config: ConfigAliados; onCambio: () => void }

interface Credenciales { mecanico: Mecanico; pin: string; nuevo: boolean }

export default function Mecanicos({ negocio, rol, config, onCambio }: Props) {
  const toast = useToast();
  const [lista, setLista] = useState<Mecanico[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [error, setError] = useState("");
  const [editando, setEditando] = useState<Mecanico | "nuevo" | null>(null);
  const [credenciales, setCredenciales] = useState<Credenciales | null>(null);
  const [confirmarPin, setConfirmarPin] = useState<Mecanico | null>(null);
  const puedeAdministrar = rol === "owner" || rol === "admin";

  const cargar = useCallback(async () => {
    setEstado("cargando");
    try {
      setLista(await listarMecanicos(negocio.id));
      setEstado("listo");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEstado("error");
    }
  }, [negocio.id]);

  useEffect(() => { void cargar(); }, [cargar]);

  const copiarLink = async (m: Mecanico) => {
    const ok = await copiar(linkPortal(m.token_portal));
    toast(ok ? "ok" : "error", ok ? `Link de ${m.nombre} copiado` : "No se pudo copiar");
  };

  const nuevoPin = async () => {
    if (!confirmarPin) return;
    try {
      const pin = await regenerarPin(confirmarPin.id);
      setCredenciales({ mecanico: confirmarPin, pin, nuevo: false });
      setConfirmarPin(null);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : String(e));
    }
  };

  const alGuardar = (m: Mecanico, pin?: string) => {
    setLista((l) => {
      const existe = l.some((x) => x.id === m.id);
      return (existe ? l.map((x) => (x.id === m.id ? m : x)) : [...l, m]).sort((a, b) => a.codigo.localeCompare(b.codigo));
    });
    setEditando(null);
    onCambio();
    if (pin) setCredenciales({ mecanico: m, pin, nuevo: true });
    else toast("ok", `${m.nombre} actualizado`);
  };

  if (estado === "cargando") return <Skeleton />;
  if (estado === "error") return <ErrorEstado mensaje={error} onReintentar={() => void cargar()} />;

  return (
    <section className="flex flex-col gap-4" aria-label="Mecánicos">
      {lista.length === 0 ? (
        <Vacio
          titulo="Agrega tu primer mecánico"
          texto={`Cada mecánico recibe un código (${config.prefijo_codigo}-01, -02…), un link privado y un PIN para ver sus comisiones. La comisión por defecto es ${Number(config.comision_pct_default)}%.`}
          accion={puedeAdministrar ? <Boton onClick={() => setEditando("nuevo")}>Agregar mecánico</Boton> : undefined}
        />
      ) : (
        <>
          {puedeAdministrar && (
            <div className="flex justify-end"><Boton onClick={() => setEditando("nuevo")}>+ Agregar mecánico</Boton></div>
          )}
          <ul className="flex flex-col gap-3">
            {lista.map((m) => (
              <li key={m.id} className={`bg-white rounded-2xl border border-black/[0.06] p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${m.activo ? "" : "opacity-70"}`}>
                <span className="font-ui text-[11px] tracking-[0.1em] text-ec-gold w-12 shrink-0">{m.codigo}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-body font-semibold text-ec-dark truncate">{m.nombre}</p>
                  <p className="font-body text-xs text-ec-text-muted truncate">
                    {[m.taller, m.telefono].filter(Boolean).join(" · ") || "Sin taller ni celular"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tono="dorado">{Number(m.comision_pct)}%</Pill>
                  {m.activo ? <Pill tono="verde">Activo</Pill> : <Pill tono="gris">Inactivo</Pill>}
                  <Boton variante="secundario" onClick={() => void copiarLink(m)}>Copiar link</Boton>
                  {puedeAdministrar && (
                    <>
                      <Boton variante="fantasma" onClick={() => setConfirmarPin(m)}>Nuevo PIN</Boton>
                      <Boton variante="fantasma" onClick={() => setEditando(m)}>Editar</Boton>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {editando && (
        <FormMecanico
          negocioId={negocio.id}
          mecanico={editando === "nuevo" ? null : editando}
          pctDefault={Number(config.comision_pct_default)}
          onCerrar={() => setEditando(null)}
          onGuardado={alGuardar}
        />
      )}

      <Confirmar
        abierto={!!confirmarPin}
        titulo="¿Generar un PIN nuevo?"
        texto={confirmarPin ? `El PIN actual de ${confirmarPin.nombre} deja de funcionar. Tendrás que mandarle el nuevo.` : ""}
        textoBoton="Generar PIN"
        onConfirmar={nuevoPin}
        onCancelar={() => setConfirmarPin(null)}
      />

      {credenciales && (
        <ModalCredenciales cred={credenciales} negocio={negocio.nombre} onCerrar={() => setCredenciales(null)} />
      )}
    </section>
  );
}

function FormMecanico({
  negocioId, mecanico, pctDefault, onCerrar, onGuardado,
}: { negocioId: string; mecanico: Mecanico | null; pctDefault: number; onCerrar: () => void; onGuardado: (m: Mecanico, pin?: string) => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    nombre: mecanico?.nombre ?? "",
    taller: mecanico?.taller ?? "",
    telefono: mecanico?.telefono ?? "",
    comision_pct: String(mecanico ? Number(mecanico.comision_pct) : pctDefault),
  });
  const [activo, setActivo] = useState(mecanico?.activo ?? true);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  const set = (c: keyof typeof form, v: string) => { setForm((f) => ({ ...f, [c]: v })); setErrores((e) => ({ ...e, [c]: "" })); };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const r = MecanicoFormSchema.safeParse(form);
    if (!r.success) {
      setErrores(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setGuardando(true);
    try {
      if (mecanico) onGuardado(await editarMecanico(mecanico.id, form, activo));
      else {
        const { mecanico: m, pin } = await crearMecanico(negocioId, form);
        onGuardado(m, pin);
      }
    } catch (err) {
      toast("error", err instanceof Error ? err.message : String(err));
    } finally {
      setGuardando(false);
    }
  };

  const inv = (c: string) => (errores[c] ? { "aria-invalid": true, "aria-describedby": `mec-${c}-error` } : {});

  return (
    <Modal titulo={mecanico ? `Editar ${mecanico.codigo}` : "Nuevo mecánico"} abierto onCerrar={onCerrar}>
      <form onSubmit={(e) => void guardar(e)} noValidate className="flex flex-col gap-4">
        <Campo id="mec-nombre" etiqueta="Nombre" error={errores.nombre}>
          <input id="mec-nombre" className={claseInput} value={form.nombre} onChange={(e) => set("nombre", e.target.value)} autoComplete="off" {...inv("nombre")} />
        </Campo>
        <Campo id="mec-taller" etiqueta="Taller" error={errores.taller}>
          <input id="mec-taller" className={claseInput} value={form.taller} onChange={(e) => set("taller", e.target.value)} autoComplete="off" />
        </Campo>
        <Campo id="mec-telefono" etiqueta="Celular" error={errores.telefono} ayuda="Opcional. 10 dígitos.">
          <input id="mec-telefono" inputMode="tel" className={claseInput} value={form.telefono} onChange={(e) => set("telefono", e.target.value)} placeholder="3001234567" {...inv("telefono")} />
        </Campo>
        <Campo
          id="mec-comision_pct"
          etiqueta="Comisión (%)"
          error={errores.comision_pct}
          ayuda={mecanico ? "Cambiarlo solo afecta los referidos nuevos." : undefined}
        >
          <input id="mec-comision_pct" inputMode="decimal" className={claseInput} value={form.comision_pct} onChange={(e) => set("comision_pct", e.target.value.replace(",", "."))} {...inv("comision_pct")} />
        </Campo>
        {mecanico && (
          <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="w-5 h-5 accent-ec-gold" />
            <span className="font-body text-sm text-ec-dark">Activo <span className="text-ec-text-muted">(si lo desactivas no se le pueden registrar referidos nuevos)</span></span>
          </label>
        )}
        <div className="flex gap-3 justify-end pt-2">
          <Boton type="button" variante="fantasma" onClick={onCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={guardando}>{mecanico ? "Guardar" : "Crear mecánico"}</Boton>
        </div>
      </form>
    </Modal>
  );
}

function ModalCredenciales({ cred, negocio, onCerrar }: { cred: Credenciales; negocio: string; onCerrar: () => void }) {
  const toast = useToast();
  const link = linkPortal(cred.mecanico.token_portal);
  const mensaje = `Hola ${cred.mecanico.nombre.split(" ")[0]}, este es tu portal de aliado de ${negocio}:\n${link}\n\nTu PIN: ${cred.pin}\n\nAhí vas a ver tus carros referidos y tus comisiones.`;
  return (
    <Modal titulo={cred.nuevo ? "Mecánico creado" : "PIN nuevo"} abierto onCerrar={onCerrar}>
      <p className="font-body text-sm text-ec-text-secondary">
        {cred.mecanico.codigo} · {cred.mecanico.nombre}. <strong>Este PIN solo se muestra ahora</strong>; mándaselo antes de cerrar.
      </p>
      <p className="mt-5 text-center font-heading text-5xl tracking-[0.3em] text-ec-dark tabular-nums" aria-label={`PIN ${cred.pin.split("").join(" ")}`}>{cred.pin}</p>
      <p className="mt-4 font-mono text-xs break-all text-ec-text-muted bg-ec-cream rounded-lg p-3">{link}</p>
      <p className="mt-2 font-body text-xs text-ec-text-muted">El portal del mecánico se activa en la Fase 3; el link ya queda listo desde hoy.</p>
      <div className="mt-6 flex flex-col sm:flex-row gap-3 sm:justify-end">
        <Boton
          variante="secundario"
          onClick={async () => { const ok = await copiar(mensaje); toast(ok ? "ok" : "error", ok ? "Mensaje copiado. Pégalo en WhatsApp." : "No se pudo copiar"); }}
        >
          Copiar mensaje con link y PIN
        </Boton>
        <Boton onClick={onCerrar}>Listo</Boton>
      </div>
    </Modal>
  );
}

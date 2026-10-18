import { useCallback, useEffect, useState } from "react";
import { cuentasMes, deshacerPago, eliminarReferido, marcarPago, referidosDelMes, type Referido } from "../lib/api";
import { estadoPago, porPagar, resumenWhatsApp, totalesMes, type FilaCuenta } from "../lib/comision";
import { fechaCorta, formatCOP, mesBogota, moverMes, nombreMes } from "../lib/formato";
import type { Negocio, Rol } from "../lib/negocio";
import { Boton, Confirmar, copiar, ErrorEstado, Pill, Skeleton, useToast, Vacio } from "../ui/ui";
import type { Seccion } from "./tipos";

interface Props { negocio: Negocio; rol: Rol; onIrA: (s: Seccion) => void }

type Pendiente =
  | { tipo: "deshacer"; fila: FilaCuenta }
  | { tipo: "borrar"; ref: Referido; fila: FilaCuenta };

export default function CuentasMes({ negocio, rol, onIrA }: Props) {
  const toast = useToast();
  const [mes, setMes] = useState(() => mesBogota(new Date()));
  const [filas, setFilas] = useState<FilaCuenta[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [error, setError] = useState("");
  const [abierto, setAbierto] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<Record<string, Referido[] | "cargando" | { error: string }>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const puedeAdministrar = rol === "owner" || rol === "admin";
  const esMesActual = mes === mesBogota(new Date());

  const cargar = useCallback(async () => {
    setEstado("cargando");
    setAbierto(null);
    setDetalle({});
    try {
      setFilas(await cuentasMes(negocio.id, mes));
      setEstado("listo");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEstado("error");
    }
  }, [negocio.id, mes]);

  useEffect(() => { void cargar(); }, [cargar]);

  const cargarDetalle = async (mecanicoId: string) => {
    setDetalle((d) => ({ ...d, [mecanicoId]: "cargando" }));
    try {
      const refs = await referidosDelMes(mecanicoId, mes);
      setDetalle((d) => ({ ...d, [mecanicoId]: refs }));
    } catch (e) {
      setDetalle((d) => ({ ...d, [mecanicoId]: { error: e instanceof Error ? e.message : String(e) } }));
    }
  };

  const alternar = (mecanicoId: string) => {
    if (abierto === mecanicoId) { setAbierto(null); return; }
    setAbierto(mecanicoId);
    if (!detalle[mecanicoId]) void cargarDetalle(mecanicoId);
  };

  const pagar = async (f: FilaCuenta) => {
    const antes = filas;
    setOcupado(f.mecanico_id);
    setFilas((fs) => fs.map((x) => (x.mecanico_id === f.mecanico_id ? { ...x, pagado: x.comision, fecha_pago: new Date().toISOString() } : x)));
    try {
      await marcarPago(f.mecanico_id, mes);
      toast("ok", `${f.nombre}: ${formatCOP(f.comision)} marcado como pagado`);
    } catch (e) {
      setFilas(antes);
      toast("error", e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(null);
    }
  };

  const confirmarPendiente = async () => {
    if (!pendiente) return;
    try {
      if (pendiente.tipo === "deshacer") {
        await deshacerPago(pendiente.fila.mecanico_id, mes);
        setFilas((fs) => fs.map((x) => (x.mecanico_id === pendiente.fila.mecanico_id ? { ...x, pagado: null, fecha_pago: null } : x)));
        toast("ok", `Pago de ${pendiente.fila.nombre} deshecho`);
      } else {
        await eliminarReferido(pendiente.ref.id);
        const r = pendiente.ref;
        setFilas((fs) => fs.map((x) => (x.mecanico_id === r.mecanico_id
          ? { ...x, carros: x.carros - 1, ventas: x.ventas - r.valor, comision: x.comision - r.comision } : x)));
        setDetalle((d) => {
          const actual = d[r.mecanico_id];
          return Array.isArray(actual) ? { ...d, [r.mecanico_id]: actual.filter((x) => x.id !== r.id) } : d;
        });
        toast("ok", "Referido borrado");
      }
      setPendiente(null);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : String(e));
    }
  };

  const copiarResumen = async () => {
    const ok = await copiar(resumenWhatsApp(negocio.nombre, mes, filas));
    toast(ok ? "ok" : "error", ok ? "Resumen copiado. Pégalo en WhatsApp." : "No se pudo copiar el resumen");
  };

  const t = totalesMes(filas);

  return (
    <section className="flex flex-col gap-5" aria-label="Cuentas del mes">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Boton variante="secundario" className="!px-0 w-11" aria-label="Mes anterior" onClick={() => setMes((m) => moverMes(m, -1))}>‹</Boton>
          <p className="font-heading text-2xl text-ec-dark capitalize min-w-[170px] text-center" aria-live="polite">{nombreMes(mes)}</p>
          <Boton variante="secundario" className="!px-0 w-11" aria-label="Mes siguiente" disabled={esMesActual} onClick={() => setMes((m) => moverMes(m, 1))}>›</Boton>
        </div>
        <Boton variante="secundario" onClick={() => void copiarResumen()} disabled={estado !== "listo" || t.carros === 0}>
          Copiar resumen para WhatsApp
        </Boton>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Comisiones", valor: formatCOP(t.comisiones) },
          { label: "Carros", valor: String(t.carros) },
          { label: "Ventas", valor: formatCOP(t.ventas) },
          { label: "Por pagar", valor: formatCOP(t.porPagar), destacado: t.porPagar > 0 },
        ].map((c) => (
          <div key={c.label} className={`rounded-2xl p-4 border ${c.destacado ? "bg-ec-dark text-white border-ec-dark" : "bg-white border-black/[0.06]"}`}>
            <p className={`font-ui text-[10px] tracking-[0.2em] uppercase ${c.destacado ? "text-ec-gold" : "text-ec-text-muted"}`}>{c.label}</p>
            <p className="font-heading text-2xl mt-1 tabular-nums">{estado === "listo" ? c.valor : "—"}</p>
          </div>
        ))}
      </div>

      {estado === "cargando" && <Skeleton />}
      {estado === "error" && <ErrorEstado mensaje={error} onReintentar={() => void cargar()} />}
      {estado === "listo" && filas.length === 0 && (
        <Vacio
          titulo="Todavía no tienes mecánicos aliados"
          texto="Agrega tu primer mecánico. Después, cada carro que te refiera se registra aquí y su comisión se calcula sola."
          accion={<Boton onClick={() => onIrA("mecanicos")}>Agregar mecánico</Boton>}
        />
      )}

      {estado === "listo" && filas.length > 0 && (
        <ul className="flex flex-col gap-3">
          {filas.map((f) => {
            const ep = estadoPago(f);
            const det = detalle[f.mecanico_id];
            const expandido = abierto === f.mecanico_id;
            return (
              <li key={f.mecanico_id} className="bg-white rounded-2xl border border-black/[0.06] overflow-hidden">
                <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <button
                    onClick={() => alternar(f.mecanico_id)}
                    aria-expanded={expandido}
                    disabled={f.carros === 0}
                    className="flex-1 flex items-center gap-3 text-left min-h-[44px] rounded-lg disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-ec-gold"
                  >
                    <span className="font-ui text-[11px] tracking-[0.1em] text-ec-gold w-12 shrink-0">{f.codigo}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-body font-semibold text-ec-dark truncate">{f.nombre}{!f.activo && <span className="font-normal text-ec-text-muted"> · inactivo</span>}</span>
                      <span className="block font-body text-xs text-ec-text-muted truncate">{f.taller || "Sin taller"}</span>
                    </span>
                    <span className="text-right shrink-0">
                      <span className="block font-heading text-xl text-ec-dark tabular-nums">{formatCOP(f.comision)}</span>
                      <span className="block font-body text-xs text-ec-text-muted">{f.carros} {f.carros === 1 ? "carro" : "carros"}</span>
                    </span>
                    {f.carros > 0 && <span aria-hidden className={`text-ec-text-muted transition-transform ${expandido ? "rotate-90" : ""}`}>›</span>}
                  </button>

                  <div className="flex items-center gap-2 justify-between sm:justify-end sm:w-[260px]">
                    {ep === "pagado" && <Pill tono="verde">Pagado</Pill>}
                    {ep === "pendiente" && <Pill tono="ambar">Pendiente</Pill>}
                    {ep === "pagado_parcial" && <Pill tono="ambar">Faltan {formatCOP(porPagar(f))}</Pill>}
                    {ep === "sin_movimiento" && <Pill tono="gris">Sin carros</Pill>}
                    {puedeAdministrar && (ep === "pendiente" || ep === "pagado_parcial") && (
                      <Boton cargando={ocupado === f.mecanico_id} onClick={() => void pagar(f)}>Marcar pagado</Boton>
                    )}
                    {puedeAdministrar && ep === "pagado" && (
                      <Boton variante="fantasma" onClick={() => setPendiente({ tipo: "deshacer", fila: f })}>Deshacer</Boton>
                    )}
                  </div>
                </div>

                {expandido && (
                  <div className="border-t border-black/[0.06] bg-ec-cream/40 px-4 py-3">
                    {det === "cargando" && <Skeleton filas={2} />}
                    {det && typeof det === "object" && !Array.isArray(det) && (
                      <ErrorEstado mensaje={det.error} onReintentar={() => void cargarDetalle(f.mecanico_id)} />
                    )}
                    {Array.isArray(det) && (
                      <ul className="divide-y divide-black/[0.06]">
                        {det.map((r) => (
                          <li key={r.id} className="py-2.5 flex items-center gap-3 font-body text-sm">
                            <span className="w-14 shrink-0 text-ec-text-muted">{fechaCorta(r.fecha)}</span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-ec-dark truncate">{r.cliente} · <span className="font-mono text-xs">{r.placa}</span></span>
                              <span className="block text-xs text-ec-text-muted truncate">{r.servicio} · {formatCOP(r.valor)} · {Number(r.comision_pct)}%</span>
                            </span>
                            <span className="tabular-nums text-ec-dark">{formatCOP(r.comision)}</span>
                            {puedeAdministrar && f.pagado == null && (
                              <button
                                onClick={() => setPendiente({ tipo: "borrar", ref: r, fila: f })}
                                aria-label={`Borrar referido de ${r.cliente}`}
                                className="w-10 h-10 rounded-full text-ec-text-muted hover:text-red-600 hover:bg-red-50"
                              >
                                ✕
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Confirmar
        abierto={pendiente?.tipo === "deshacer"}
        titulo="¿Deshacer el pago?"
        texto={pendiente?.tipo === "deshacer" ? `El mes de ${pendiente.fila.nombre} vuelve a quedar pendiente por ${formatCOP(pendiente.fila.comision)}.` : ""}
        textoBoton="Deshacer pago"
        onConfirmar={confirmarPendiente}
        onCancelar={() => setPendiente(null)}
      />
      <Confirmar
        abierto={pendiente?.tipo === "borrar"}
        titulo="¿Borrar este referido?"
        texto={pendiente?.tipo === "borrar" ? `${pendiente.ref.cliente} (${pendiente.ref.placa}) · ${formatCOP(pendiente.ref.valor)}. Se resta ${formatCOP(pendiente.ref.comision)} de la comisión de ${pendiente.fila.nombre}.` : ""}
        textoBoton="Borrar"
        peligro
        onConfirmar={confirmarPendiente}
        onCancelar={() => setPendiente(null)}
      />
    </section>
  );
}

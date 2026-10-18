import { useCallback, useEffect, useState } from "react";
import { configAliados, misMembresias, type ConfigAliados, type Membresia } from "../lib/negocio";
import { ErrorEstado, Skeleton, ToastProvider, Vacio } from "../ui/ui";
import CuentasMes from "./CuentasMes";
import Mecanicos from "./Mecanicos";
import RegistrarReferido from "./RegistrarReferido";
import type { Seccion } from "./tipos";

const SECCIONES: { id: Seccion; label: string }[] = [
  { id: "cuentas", label: "Cuentas del mes" },
  { id: "referido", label: "Registrar referido" },
  { id: "mecanicos", label: "Mecánicos" },
];

export default function AliadosAdmin() {
  const [membresia, setMembresia] = useState<Membresia | null>(null);
  const [config, setConfig] = useState<ConfigAliados | null>(null);
  const [estado, setEstado] = useState<"cargando" | "listo" | "sin_negocio" | "error">("cargando");
  const [error, setError] = useState("");
  const [seccion, setSeccion] = useState<Seccion>("cuentas");
  const [version, setVersion] = useState(0);

  const cargar = useCallback(async () => {
    setEstado("cargando");
    try {
      const [m] = await misMembresias();
      if (!m) { setEstado("sin_negocio"); return; }
      setMembresia(m);
      setConfig(await configAliados(m.negocio.id));
      setEstado("listo");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEstado("error");
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const refrescar = useCallback(() => setVersion((v) => v + 1), []);

  return (
    <ToastProvider>
      <div className="flex flex-col gap-6">
        <header>
          <span className="font-ui text-[10px] tracking-[0.4em] text-ec-gold uppercase">Programa de Aliados</span>
          <h2 className="font-heading text-3xl sm:text-4xl text-ec-dark mt-2">Mecánicos aliados</h2>
        </header>

        {estado === "cargando" && <Skeleton filas={3} />}
        {estado === "error" && <ErrorEstado mensaje={error} onReintentar={() => void cargar()} />}
        {estado === "sin_negocio" && (
          <Vacio
            titulo="Tu usuario no está vinculado a un negocio"
            texto="Para usar el Programa de Aliados tu usuario tiene que ser miembro del negocio. Pide al dueño que te agregue, o vuelve a correr la migración de aliados en Supabase después de crear tu usuario."
          />
        )}

        {estado === "listo" && membresia && config && (
          <>
            <nav className="flex gap-1 p-1 bg-white rounded-full border border-black/[0.06] overflow-x-auto" aria-label="Secciones de aliados">
              {SECCIONES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSeccion(s.id)}
                  aria-current={seccion === s.id ? "page" : undefined}
                  className={`flex-1 min-h-[44px] px-4 rounded-full font-ui text-[11px] tracking-[0.12em] uppercase whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ec-gold ${
                    seccion === s.id ? "bg-ec-dark text-white" : "text-ec-text-muted hover:text-ec-dark"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </nav>

            {seccion === "cuentas" && (
              <CuentasMes
                key={version}
                negocio={membresia.negocio}
                rol={membresia.rol}
                onIrA={setSeccion}
              />
            )}
            {seccion === "referido" && (
              <RegistrarReferido negocio={membresia.negocio} onRegistrado={refrescar} onIrA={setSeccion} />
            )}
            {seccion === "mecanicos" && (
              <Mecanicos negocio={membresia.negocio} rol={membresia.rol} config={config} onCambio={refrescar} />
            )}
          </>
        )}
      </div>
    </ToastProvider>
  );
}

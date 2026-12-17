import React, { useEffect } from "react";

// Política de tratamiento de datos personales (Ley 1581 de 2012, Colombia).
// Texto base para Esteticar: conviene que un abogado lo revise y agregar razón social y NIT.

const WA = "https://wa.me/573156071041?text=" + encodeURIComponent("Hola Esteticar, quiero consultar o actualizar mis datos personales.");

export default function Privacidad() {
  useEffect(() => { document.title = "Política de privacidad · Esteticar Manizales"; window.scrollTo(0, 0); }, []);
  return (
    <main className="min-h-dvh bg-[#F7F5F0] px-5 py-12 font-body text-[#141210]">
      <article className="mx-auto max-w-[680px]">
        <a href="/" className="text-[14px] font-semibold text-[#8a650a] underline underline-offset-4">← Volver a Esteticar</a>
        <h1 className="mt-6 font-heading text-[32px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[40px]">Política de tratamiento de datos personales</h1>
        <p className="mt-2 text-[14px] text-[#6b645b]">Actualizada en diciembre de 2026 · Ley 1581 de 2012 y Decreto 1377 de 2013</p>

        <Sec t="Quién trata tus datos">
          Esteticar Manizales, taller de estética automotriz ubicado en Carrera 27 #48-26, Manizales, Caldas. Puedes escribirnos por WhatsApp al +57 315 607 1041.
        </Sec>
        <Sec t="Qué datos pedimos">
          Nombre, número de celular, tipo de vehículo y placa, la dirección cuando pides recogida y entrega, y la imagen del comprobante cuando pagas el anticipo.
        </Sec>
        <Sec t="Para qué los usamos">
          <ul className="list-disc space-y-1 pl-5">
            <li>Agendar y confirmar tu cita, y verificar el pago del anticipo.</li>
            <li>Escribirte por WhatsApp sobre tu reserva y el estado de tu vehículo.</li>
            <li>Mostrarte en tu enlace privado el avance del servicio y, si lo tenemos disponible, la cámara del puesto donde está tu vehículo.</li>
            <li>Medir qué anuncios nos traen clientes. Para eso compartimos con Meta (Facebook e Instagram) datos cifrados que no permiten leer tu nombre ni tu número.</li>
          </ul>
        </Sec>
        <Sec t="Tus derechos">
          Puedes conocer, actualizar y corregir tus datos, pedir que los borremos y retirar esta autorización cuando quieras, siempre que no exista un deber legal de conservarlos. También puedes acudir a la Superintendencia de Industria y Comercio.
        </Sec>
        <Sec t="Cómo ejercerlos">
          Escríbenos por <a href={WA} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">WhatsApp</a> con tu nombre y tu solicitud. Respondemos consultas en máximo 10 días hábiles y reclamos en máximo 15 días hábiles.
        </Sec>
        <Sec t="Seguridad y tiempo">
          Guardamos tus datos en servidores con acceso restringido al equipo del taller, solo mientras sean necesarios para las finalidades descritas.
        </Sec>
        <Sec t="Autorización">
          Al reservar en esta página autorizas el tratamiento de tus datos según esta política.
        </Sec>
      </article>
    </main>
  );
}

const Sec = ({ t, children }) => (
  <section className="mt-8">
    <h2 className="font-heading text-[19px] font-bold">{t}</h2>
    <div className="mt-2 text-[16px] leading-relaxed text-[#3f3a34]">{children}</div>
  </section>
);

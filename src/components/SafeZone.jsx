import React from "react";

// Si algo falla al mostrarse, la persona ve un aviso con botón y nunca una pantalla en blanco.
export default class SafeZone extends React.Component {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e) { console.error("[pantalla]", e); }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div role="alert" className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-5 bg-[#F7F5F0] px-6 text-center font-body">
        <p className="max-w-[300px] font-heading text-[24px] font-bold leading-tight text-[#141210]">No cargó completo</p>
        <p className="max-w-[300px] text-[16px] leading-relaxed text-neutral-600">Revisa tu conexión y vuelve a intentar.</p>
        <button onClick={() => window.location.reload()} className="h-14 rounded-full bg-[#141210] px-8 text-[16px] font-bold text-white">Intentar de nuevo</button>
      </div>
    );
  }
}

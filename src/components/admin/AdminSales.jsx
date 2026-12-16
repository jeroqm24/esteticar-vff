import React, { useEffect, useMemo, useState } from "react";
import { db } from "../../lib/storage";

// Ventas por origen: qué canal (anuncios Meta, Google, orgánico, directo…) trae reservas y plata real.
// Las ventas salen de "Registrar venta" en cada cita; el origen, del seguimiento web (track.js).

const money = (n) => `$${Math.round(n || 0).toLocaleString("es-CO")}`;
const monthOf = (iso) => (iso ? String(iso).slice(0, 7) : "");

export default function AdminSales() {
  const [appts, setAppts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  useEffect(() => {
    db.appointments.list().then((d) => { setAppts(d); setLoading(false); });
  }, []);

  const { rows, totals } = useMemo(() => {
    const by = new Map();
    const get = (k) => {
      if (!by.has(k)) by.set(k, { channel: k, bookings: 0, sales: 0, revenue: 0 });
      return by.get(k);
    };
    for (const a of appts) {
      if (a.status === "cancelada" || a.status === "cancelled") continue;
      const ch = a.attribution?.channel || (a.channel === "web" ? "Web (sin dato)" : "Bot / admin sin dato web");
      if (a.channel === "web" && monthOf(a.created_date) === month) get(ch).bookings += 1;
      if (a.paidAt && monthOf(a.paidAt) === month) {
        const r = get(ch);
        r.sales += 1;
        r.revenue += Number(a.saleValue) || 0;
      }
    }
    const list = [...by.values()].sort((x, y) => y.revenue - x.revenue || y.bookings - x.bookings);
    const t = list.reduce((acc, r) => ({ bookings: acc.bookings + r.bookings, sales: acc.sales + r.sales, revenue: acc.revenue + r.revenue }), { bookings: 0, sales: 0, revenue: 0 });
    return { rows: list, totals: t };
  }, [appts, month]);

  const maxRevenue = Math.max(1, ...rows.map((r) => r.revenue));

  return (
    <section className="rounded-xl border border-black/[0.06] bg-white p-5 sm:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="font-heading text-xl text-ec-dark">Ventas por origen</h3>
          <p className="mt-1 font-body text-[13px] text-ec-text-muted">
            Reservas hechas en la web y ventas registradas en el mes, según de dónde llegó el cliente.
          </p>
        </div>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Mes"
          className="h-10 rounded-md border border-black/[0.12] px-3 font-body text-[14px]" />
      </div>

      <dl className="mb-6 grid grid-cols-3 gap-3">
        {[["Reservas web", totals.bookings], ["Ventas", totals.sales], ["Ingresos", money(totals.revenue)]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-[#FAFAF8] px-4 py-3">
            <dt className="font-body text-[12px] text-ec-text-muted">{k}</dt>
            <dd className="mt-1 font-heading text-[22px] tabular-nums text-ec-dark">{v}</dd>
          </div>
        ))}
      </dl>

      {loading ? (
        <p className="font-body text-[14px] text-ec-text-muted">Cargando…</p>
      ) : rows.length === 0 ? (
        <p className="font-body text-[14px] text-ec-text-muted">
          Aún no hay datos este mes. Cuando un cliente pague, abre su cita y usa “Registrar venta”.
        </p>
      ) : (
        <table className="w-full font-body text-[14px]">
          <thead>
            <tr className="text-left text-[12px] text-ec-text-muted">
              <th className="pb-2 font-medium">Origen</th>
              <th className="pb-2 text-right font-medium">Reservas</th>
              <th className="pb-2 text-right font-medium">Ventas</th>
              <th className="pb-2 text-right font-medium">Ingresos</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.channel} className="border-t border-black/[0.06]">
                <td className="py-2.5 pr-3">
                  <span className="text-ec-dark">{r.channel}</span>
                  <span className="mt-1 block h-1 rounded-full bg-ec-gold/70" style={{ width: `${Math.max(4, (r.revenue / maxRevenue) * 100)}%` }} />
                </td>
                <td className="py-2.5 text-right tabular-nums">{r.bookings}</td>
                <td className="py-2.5 text-right tabular-nums">{r.sales}</td>
                <td className="py-2.5 text-right font-semibold tabular-nums text-ec-dark">{money(r.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

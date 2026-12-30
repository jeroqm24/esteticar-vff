import { describe, it, expect } from 'vitest';
import { findChat, outOfWindow } from '../components/panel/Chats.jsx';

const now = Date.parse('2026-12-30T18:00:00Z');
const at = (h) => new Date(now - h * 3600e3).toISOString();

describe('abrir el chat del panel desde una ficha', () => {
  const list = [{ phone: 'ig_3000001001' }, { phone: '573000001001' }, { phone: '573000001002' }];
  it('encuentra el chat con o sin el 57 y no confunde Instagram con un celular', () => {
    expect(findChat(list, '573000001001').phone).toBe('573000001001');
    expect(findChat(list, '3000001002').phone).toBe('573000001002');
    expect(findChat(list, 'ig_3000001001').phone).toBe('ig_3000001001');
    expect(findChat(list, '573009999999')).toBe(null);
  });
  it('avisa cuando WhatsApp ya no entrega: más de 24 horas o nunca ha escrito', () => {
    const c = (h, phone = '573000001001') => ({ phone, history: [{ role: 'user', timestamp: at(h) }, { role: 'admin', timestamp: at(0) }] });
    expect(outOfWindow(c(2), now)).toBe(false);
    expect(outOfWindow(c(25), now)).toBe(true);
    expect(outOfWindow({ phone: '573000001001', history: [] }, now)).toBe(true);
    expect(outOfWindow(c(25, 'ig_1'), now)).toBe(false);
  });
});

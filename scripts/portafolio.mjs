// Genera el portafolio en PDF vertical e interactivo: public/portafolio.pdf
// Uso: node scripts/portafolio.mjs   (necesita Google Chrome instalado e internet para las fuentes)
// Los servicios, precios y combos salen de src/lib/constants.js: si cambia un precio, se vuelve a correr y listo.
// Reglas de diseño: una idea por pantalla, el vehículo siempre completo (o un detalle a propósito),
// sin descripciones ni tiempos (eso está en la página) y nada de transparencias (se ven rosadas en algunos lectores).
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { spawn } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { OFFER, COMBOS, MAX_COMBO_SAVE, regularOn } from "../src/lib/constants.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "portafolio.pdf");
const TMP = process.env.PORTAFOLIO_TMP || fs.mkdtempSync(path.join(os.tmpdir(), "portafolio-"));
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const W = 432, H = 936, BAR = 84;

const SITE = "https://www.esteticarmanizales.com";
const web = (p = "/", hash = "") => `${SITE}${p}?utm_source=portafolio&amp;utm_medium=pdf${hash}`;
const svc = (id) => web("/servicios/" + id);
const MAPS = "https://www.google.com/maps/dir/?api=1&amp;destination=Esteticar+Manizales+Carrera+27+%2348-26";
const WAZE = "https://waze.com/ul?q=Carrera%2027%20%2348-26%20Manizales%20Caldas&amp;navigate=yes";
const fmt = (n) => "$" + n.toLocaleString("es-CO");
const S = (id) => { const s = OFFER.find((x) => x.id === id); if (!s) throw new Error("Servicio que ya no existe: " + id); return s; };

// ─── Fotos: x, y = punto de la foto que queda en el centro; zoom 1 = lo máximo que cabe. fade = sombra pintada dentro de la foto ───
async function photo(file, w, h, { x = .5, y = .5, zoom = 1, k = 2.4, q = 80, fade } = {}) {
  const src = path.join(ROOT, file.includes("/") ? file : "scripts/portafolio-fotos/" + file);
  const m = await sharp(src).metadata();
  const r = Math.min(m.width / w, m.height / h) / zoom, cw = Math.round(w * r), ch = Math.round(h * r);
  const at = (c, size, crop) => Math.round(Math.min(Math.max(c * size - crop / 2, 0), size - crop));
  const pw = Math.round(w * k), ph = Math.round(h * k);
  const stops = (fade || []).map(([o, c, a]) => '<stop offset="' + o + '" stop-color="' + c + '" stop-opacity="' + a + '"/>').join("");
  const layer = fade ? [{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + pw + '" height="' + ph + '"><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' + stops + '</linearGradient><rect width="100%" height="100%" fill="url(#g)"/></svg>') }] : [];
  const b = await sharp(src).extract({ left: at(x, m.width, cw), top: at(y, m.height, ch), width: cw, height: ch }).resize(pw, ph).composite(layer).jpeg({ quality: q, mozjpeg: true }).toBuffer();
  return "data:image/jpeg;base64," + b.toString("base64");
}
const img = async (file, w, h, o = {}) => `<img src="${await photo(file, w, h, o)}" style="width:${w}px;height:${h}px;border-radius:${o.r || 0}px" alt="">`;
const logo = "data:image/png;base64," + (await sharp(path.join(ROOT, "public/logo-hero.png")).resize({ width: 700, withoutEnlargement: true }).png({ palette: true }).toBuffer()).toString("base64");

// ─── Piezas ───
const line = (d, s = 22, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.600 2.600 3.800 5.600 3.800 9s-1.200 6.400-3.800 9c-2.600-2.600-3.800-5.600-3.800-9S9.400 5.600 12 3Z"/>',
  pin: '<path d="M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  home: '<path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.500a.5.5 0 0 1-.5-.5Z"/>',
  go: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v7.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V12M12 8v12.5"/><path d="M12 8S10.6 3.5 8 3.5a2.250 2.250 0 0 0 0 4.500h4ZM12 8s1.400-4.500 4-4.500a2.250 2.250 0 0 1 0 4.500h-4Z"/>',
};
// En la portada "Inicio" no llevaría a ningún lado: ahí va la página web
const bar = (id) => `<footer>${id === "inicio" ? `<a href="${web("/")}">${line(I.web)}<span>Página web</span></a>` : `<a href="#inicio">${line(I.home)}<span>Inicio</span></a>`}<a href="${MAPS}">${line(I.pin)}<span>Cómo llegar</span></a><a class="rsv" href="${web("/", "#precios")}">Reservar</a></footer>`;
const site = `<a class="site" href="${web("/")}">www.esteticarmanizales.com</a>`;
const page = (id, body, cls = "") => `<section class="pg ${cls}" id="${id}"><main>${body}</main>${bar(id)}</section>`;
const list = (items) => `<div class="list">${items.map(([id, name]) => { const s = S(id); return `<a href="${svc(id)}"><span>${name}</span><b class="${s.cotizacion ? "q" : ""}">${s.cotizacion ? "A cotizar" : fmt(s.price)}</b></a>`; }).join("")}</div>`;
const from = (items) => "Desde " + fmt(Math.min(...items.map(([id]) => S(id).price).filter(Boolean)));

const LAV = [["lavada-esencial-carro", "Lavada Esencial"], ["desmanchado", "Desmanchado"], ["brillado-mano", "Brillado a mano"], ["brillado-maquina", "Brillado a máquina"], ["tratamiento-3en1-maquina", "Tratamiento 3 en 1"], ["porcelanizado", "Porcelanizado"]];
const INT = [["mantenimiento-plasticos", "Plásticos internos"], ["lavado-techo", "Techo"], ["lavado-cojineria", "Cojinería"], ["mantenimiento-interior-cojineria", "Interior con cojinería"], ["mantenimiento-interior-alfombrado", "Interior con alfombrado"]];
const DET = [["limpieza-motor", "Limpieza de motor"], ["descontaminacion-panoramico", "Vidrio panorámico"], ["restauracion-farolas", "Restauración de farolas"], ["descontaminacion-vidrios", "Todos los vidrios"]];
const MOTO = [["lavada-esencial-moto", "Lavada Esencial"], ["brillado-farolas-moto", "Brillado de farolas"], ["brillado-tanque-moto", "Brillado de tanque"], ["descontaminacion-tuberia", "Tubería"], ["restauracion-farola-moto", "Restauración de farola"], ["porcelanizado-moto", "Porcelanizado"], ["recubrimiento-ceramico-moto", "Cerámico"]];
// Si mañana se agrega un servicio a la página y no está aquí, avisa
const shown = new Set([...LAV, ...INT, ...DET, ...MOTO, ["recubrimiento-ceramico"], ["wrap"], ...COMBOS.map((c) => [c.id])].map(([id]) => id));
const missing = OFFER.filter((s) => !shown.has(s.id)); if (missing.length) throw new Error("Faltan en el portafolio: " + missing.map((s) => s.id).join(", "));

const SHORT = { "lavada-esencial-carro": "lavada", "brillado-maquina": "brillado a máquina", "descontaminacion-panoramico": "panorámico", "tratamiento-3en1-maquina": "3 en 1", "lavado-cojineria": "cojinería", "descontaminacion-vidrios": "vidrios", "mantenimiento-interior-alfombrado": "interior", "restauracion-farolas": "farolas", "limpieza-motor": "motor", "lavada-esencial-moto": "lavada", "brillado-tanque-moto": "tanque", "brillado-farolas-moto": "farolas", "restauracion-farola-moto": "farola restaurada", "descontaminacion-tuberia": "tubería" };
const joinY = (a) => { const t = a.slice(0, -1).join(", ") + " y " + a.at(-1); return t[0].toUpperCase() + t.slice(1); };
const combos = (cat) => { const l = COMBOS.filter((c) => c.category === cat).sort((a, b) => a.price - b.price); const i = l.findIndex((c) => c.recommended); if (i >= 0 && l.length === 3) l.splice(1, 0, l.splice(i, 1)[0]);
  return l.map((c) => `<a class="combo ${c.recommended ? "rec" : ""}" href="${svc(c.id)}"><h3>${c.name.replace(/^Combo | Moto$/g, "")}</h3><p>${joinY(c.items.map((id) => { if (!SHORT[id]) throw new Error("Falta nombre corto: " + id); return SHORT[id]; }))}</p><div><strong>${fmt(c.price)}</strong><em>Ahorras ${fmt(regularOn(c, "car") - c.price)}</em></div></a>`).join(""); };
const door = async (href, name, sub, file, o) => `<a href="${href}">${await img(file, 92, 92, { r: 22, k: 3, ...o })}<span><b>${name}</b><small>${sub}</small></span>${line(I.go, 22, 2.2)}</a>`;
const catalog = async (id, file, o, h, name, items, note, extra = "") => page(id, `${await img(file, W, h, o)}<div class="in"><div class="tl"><h2>${name}</h2>${extra}</div>${note ? `<p class="note">${note}</p>` : ""}${list(items)}</div>`);
const SIZE = "Precio para carro. Toca y mira el de camioneta.";
const CLARO = "#F7F5F0";
// Símbolos grandes: dicen de qué trata la pantalla sin leer
const sym = (d, s) => `<svg class="sym" width="${s}" height="${s}" viewBox="0 0 100 100">${d}</svg>`;
// Dibujo de calles, solo ilustrativo (la ruta real la da Google Maps)
const MAP = `<svg class="streets" width="432" height="420" viewBox="0 0 432 420" preserveAspectRatio="xMidYMid slice"><rect width="432" height="420" fill="#EAE4D8"/><path d="M-20 330 150 250 214 300 60 440H-20Z" fill="#D5DFC9"/><path d="M330-20h130v120l-90 36-70-90Z" fill="#D5DFC9"/><g fill="none" stroke="#fff" stroke-linecap="round"><path d="M-20 120 452 300" stroke-width="26"/><path d="M120-20 260 440" stroke-width="26"/><path d="M-20 30 452 210M-20 215 452 395M-20 310 300 432M20-20 160 440M225-20 365 440M330-20 452 380" stroke-width="11"/></g></svg>`;

const PAGES = [
  page("inicio", `<div class="sky">${await img("portada.jpg", W, 480, { x: .508, y: .5, q: 86, fade: [[0, CLARO, 1], [.08, CLARO, .9], [.36, CLARO, 0], [1, CLARO, 0]] })}</div><div class="in top"><img src="${logo}" class="logo" alt="Esteticar"><h1>Como el día que lo estrenaste.</h1></div><div class="two"><a href="#carro">Carro</a><a href="#moto">Moto</a></div>${site}`, "cover"),
  page("recogida", `<div class="hand">${await img("llaves.jpg", W, 640, { x: .5, y: .5, q: 84 })}<h1>Vamos por él. Gratis.</h1></div><div class="in end"><p class="say">Reserva en la página, separa tu cupo con el 10 % y pasamos por tu vehículo en Manizales.</p><a class="btn" href="${web("/", "#precios")}">Elegir día y hora</a></div>`),
  page("carro", `<div class="in top"><h1>Tu carro</h1></div><div class="doors">${(await Promise.all([
    door("#lavado", "Lavado y brillo", from(LAV), "lavado.jpg", { x: .5, y: .5, zoom: 1.15 }),
    door("#interior", "Interior", from(INT), "interior.jpg", { x: .4, y: .65, zoom: 1.2 }),
    door("#detalles", "Vidrios, farolas y motor", from(DET), "farola.jpg", { x: .6, y: .4, zoom: 1.1 }),
    door("#ceramico", "Cerámico", "Hasta 5 años", "gotas.jpg", { y: .4 }),
    door("#wrap", "Wrap", "Cambia de color", "wrap.jpg", { x: .25, y: .45, zoom: 1.6 }),
    door("#combos", "Combos", "Ahorra hasta " + fmt(MAX_COMBO_SAVE), "public/despues-3.jpg", { x: .5, y: .58, zoom: 1.05 }),
  ])).join("")}</div>`),
  await catalog("lavado", "lavado.jpg", { x: .53, y: .5, q: 84 }, 400, "Lavado y brillo", LAV, SIZE),
  await catalog("interior", "interior.jpg", { x: .5, y: .61, zoom: 1.14 }, 408, "Interior", INT, SIZE),
  await catalog("detalles", "farola.jpg", { x: .42, y: .42, zoom: 1.05 }, 440, "Vidrios, farolas y motor", DET, "El mismo precio en carro y camioneta."),
  page("ceramico", `<div class="in top"><h1>El agua resbala.</h1></div>${await img("gotas.jpg", W, 440, { x: .4, y: .3 })}<div class="in end"><h3>Recubrimiento cerámico</h3><p class="say">Hasta 5 años protegiendo tu pintura.</p><a class="btn" href="${svc("recubrimiento-ceramico")}">Cotizar el mío</a></div>`, "shot"),
  page("wrap", `<div class="in top"><h1>Otro color, sin pintar.</h1></div>${await img("wrap.jpg", W, 440, { x: .25, y: .5, zoom: 1.5 })}<div class="in end"><h3>Wrap</h3><p class="say">La pintura original queda debajo.</p><a class="btn" href="${svc("wrap")}">Cotizar el mío</a></div>`, "shot"),
  page("combos", `<div class="in top"><h1>Combos</h1><p class="note">Precio para carro, solo en la página.</p>${combos("car")}</div>`),
  await catalog("moto", "moto.jpg", { x: .5, y: .69, q: 82 }, 350, "Tu moto", MOTO, "", `<a class="pill" href="#combos-moto">Combos ${line(I.go, 18, 2.4)}</a>`),
  page("combos-moto", `<div class="in top"><h1>Combos de moto</h1><p class="note">Solo en la página.</p>${combos("moto")}</div>`),
  page("antes", `<div class="in top"><h1>Antes.</h1></div>${await img("public/antes-3.jpg", W, 286, { x: .52 })}<div class="in mid"><h1>Después.</h1></div>${await img("public/despues-3.jpg", W, 286, { x: .52 })}<div class="in"><p class="note cap">Camaro ZL1, Tratamiento 3 en 1</p></div>`, "ba"),
  page("respaldo", `<div class="panel soft tall"><h1>Tu vehículo, respaldado.</h1>${sym(`<path d="M50 8 86 22v25c0 23-15 38-36 46-21-8-36-23-36-46V22Z" fill="#E5B323"/><path d="M50 8 86 22v25c0 23-15 38-36 46Z" fill="#C99712"/><path d="m34 50 11 11 22-23" fill="none" stroke="#141210" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`, 340)}</div><div class="in end"><p class="say">Te respondemos hasta por</p><div class="huge">$5.000.000</div><p class="say">Por escrito, mientras tu vehículo esté con nosotros.</p></div>`),
  page("sellos", `<div class="panel cream tall"><h1>10 sellos, una lavada gratis.</h1><div class="fid"><img src="${logo}" alt=""><div class="dots">${Array.from({ length: 10 }, (_, i) => `<i class="${i === 0 ? "f" : i === 9 ? "l" : ""}">${i === 0 ? line(I.gift, 30, 2) : i === 9 ? line(I.gift, 28, 2) + "<span>Lavada gratis</span>" : i + 1}</i>`).join("")}</div></div></div><div class="in end"><p class="say">El primero va de regalo al reservar en la página.</p><a class="btn" href="${web("/", "#precios")}">Ganar mi primer sello</a></div>`),
  page("ubicacion", `<a class="panel map" href="${MAPS}">${MAP}${sym(`<ellipse cx="50" cy="93" rx="17" ry="4.5" fill="#b9ad97"/><path d="M50 92S20 64 20 38a30 30 0 0 1 60 0c0 26-30 54-30 54Z" fill="#E5B323"/><path d="M50 92V8a30 30 0 0 1 30 30c0 26-30 54-30 54Z" fill="#C99712"/><circle cx="50" cy="38" r="12.5" fill="#141210"/>`, 210)}</a><div class="in end"><h1>Aquí estamos.</h1><p class="say">Carrera 27 #48-26, Manizales.<br>Cerca al Hospital Universitario.</p><a class="btn g" href="${MAPS}">Abrir en Google Maps</a><a class="btn o" href="${WAZE}">Abrir en Waze</a><div class="hours"><span>Lunes a viernes</span><b>8:00 a 5:00</b><span>Sábado</span><b>8:00 a 2:00</b><span>Domingos y festivos</span><b>Cerrado</b></div>${site}</div>`),
];

const css = `@page{size:${W}px ${H}px;margin:0}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Geist,Arial,sans-serif;color:#141210;width:${W}px;font-variant-numeric:tabular-nums}a{color:inherit;text-decoration:none}img{display:block}svg{display:block;flex:none}i,em{font-style:normal}
.pg{width:${W}px;height:${H}px;position:relative;overflow:hidden;background:#F7F5F0;break-after:page;break-inside:avoid}.pg:last-child{break-after:auto}
h1,h2,h3,.huge{font-family:Montserrat,Arial,sans-serif;font-weight:800;text-wrap:balance}h1{font-size:50px;line-height:1;letter-spacing:-.045em}h2{font-size:32px;line-height:1.08;letter-spacing:-.035em}h3{font-size:24px;letter-spacing:-.025em;line-height:1.1}
main{height:${H - BAR}px;display:flex;flex-direction:column}.in{padding:26px 28px 14px;flex:1;display:flex;flex-direction:column}.in.end{flex:none;padding-bottom:34px}.top{padding-top:56px}.say{font-size:21px;line-height:1.4;color:#4a443d;text-wrap:pretty}.note{font-size:16px;color:#6b635a;margin-top:8px}
footer{position:absolute;left:0;right:0;bottom:0;height:${BAR}px;padding:0 20px 6px 14px;display:flex;align-items:center;gap:4px;background:#fff;color:#141210;border-top:1px solid #e9e3d8}footer a{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:14px;font-weight:500;width:96px}footer a:first-child{width:70px}footer .rsv{flex:1;margin-left:10px;height:56px;border-radius:28px;justify-content:center;background:#E5B323;font-size:20px;font-weight:700}
.bg{position:absolute;left:0;top:0}.over{position:absolute;left:28px;right:28px;top:56px;bottom:${BAR + 28}px;display:flex;flex-direction:column}.low{margin-top:auto}.low p{font-size:19px;color:#dcd6cb;margin-top:6px}
.btn{display:flex;align-items:center;justify-content:center;gap:10px;height:60px;border-radius:30px;background:#141210;color:#fff;font-size:19px;font-weight:600;margin-top:24px}.btn.g{background:#E5B323;color:#141210}.btn.o{background:none;border:1.5px solid #cfc7b8;color:#141210;margin-top:12px}
.sky{position:absolute;left:0;top:200px}.cover .in{position:relative}.shot .top{flex:none;padding-bottom:26px}.shot .end{margin:auto 0;padding:22px 28px}.shot .say{font-size:19px;margin-top:6px}.cover .logo{width:200px;height:auto;margin-bottom:36px}.cover h1{font-size:54px}.site{display:block;text-align:center;font-size:19px;font-weight:600;text-decoration:underline;text-underline-offset:5px;text-decoration-color:#E5B323;text-decoration-thickness:2px}.cover .site{padding:20px 0 24px}#ubicacion .site{margin-top:26px}#ubicacion .end{padding-bottom:26px}.cover footer a:first-child{width:84px}.two{padding:0 28px;margin-top:auto;display:flex;gap:12px}.two a{flex:1;height:68px;border-radius:34px;background:#141210;color:#fff;font:800 23px Montserrat;letter-spacing:-.02em;display:grid;place-items:center}
.hand{flex:1;position:relative;overflow:hidden;background:#d5dce2}.hand img{display:block}.hand h1{position:absolute;left:28px;right:28px;top:52px;font-size:60px}.panel{flex:1;display:grid;place-items:center;position:relative;overflow:hidden}.panel.soft{background:#EFE3C4}.panel.cream{background:#EFE3C4}.panel.tall{display:flex;flex-direction:column;padding:56px 28px 36px}.panel.tall h1{width:100%;font-size:50px}.panel.tall .sym{margin:auto}.panel.tall .fid{margin-top:36px;flex:1;display:flex;flex-direction:column;justify-content:space-between}.streets{position:absolute;inset:0;width:100%;height:100%}.sym{position:relative}
.doors{padding:0 28px 22px;flex:1;display:flex;flex-direction:column}#carro .in{flex:none;padding-bottom:16px}.doors a{display:flex;flex:1;align-items:center;gap:18px}.doors span{flex:1}.doors b{display:block;font:800 21px/1.12 Montserrat;letter-spacing:-.03em;text-wrap:balance}.doors small{display:block;font-size:17px;color:#6b635a;margin-top:4px}.doors svg{color:#a2998b}
.tl{display:flex;align-items:center;justify-content:space-between}.pill{display:flex;align-items:center;gap:7px;height:46px;padding:0 18px;border-radius:23px;background:#141210;color:#fff;font-size:17px;font-weight:600}
.list{margin-top:10px;flex:1;display:flex;flex-direction:column}.list a{display:flex;align-items:center;justify-content:space-between;flex:1;min-height:50px;font-size:20px}.list a+a{border-top:1px solid #e3ddd1}.list b{font-size:21px;font-weight:650;letter-spacing:-.02em}.list .q{color:#8a650a;font-weight:600;font-size:18px;letter-spacing:0}
.combo{display:flex;flex:1;flex-direction:column;justify-content:center;padding:8px 0;border-bottom:1px solid #ddd6c8}.combo:last-child,.combo:has(+.rec){border:0}.combo h3{font-size:27px}.combo p{font-size:17px;color:#5a534b;margin-top:6px}.combo div{display:flex;align-items:baseline;justify-content:space-between;margin-top:20px}.combo strong{font:800 42px Montserrat;letter-spacing:-.045em}.combo em{font-size:17px;font-weight:600;color:#14703f}.rec{background:#F2C744;border:0;border-radius:28px;margin:4px -12px 2px;padding:8px 24px}.rec p,.rec em{color:#141210}.top>.note+.combo{margin-top:10px}
.ba .in{flex:none}.ba .top{padding-top:44px;padding-bottom:16px}.ba .mid{padding-top:34px;padding-bottom:16px}.ba .in:last-child{padding-top:26px}.ba h1{font-size:42px}.ba .cap{margin-top:-8px}
.huge{font-size:63px;letter-spacing:-.06em;line-height:1.1;margin:2px 0 8px -3px}.fid{display:block;width:100%;border-radius:28px;padding:30px 28px 34px;background:#fff}.fid img{width:170px;height:auto}.dots{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 12px;margin-top:20px;flex:1}.dots i{border-radius:34px;font:700 22px Montserrat;color:#6b635a;border:1.5px solid #d9d1c2;display:grid;place-items:center}.dots .f{border:0;background:#E5B323;color:#141210}.dots .l{grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:12px;border-color:#E5B323;background:#FBF3DC;color:#141210}#ubicacion h1{font-size:44px}
#ubicacion .say{margin-top:12px}.hours{display:grid;grid-template-columns:1fr auto;gap:10px;font-size:18px;margin-top:30px;color:#4a443d}.hours b{font-weight:600;color:#141210;text-align:right}`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Esteticar Manizales · Servicios y precios</title><link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@800&family=Geist:wght@400;500;600;650;700&display=block" rel="stylesheet"><style>${css}</style></head><body>${PAGES.join("")}</body></html>`;
const file = path.join(TMP, "portafolio.html"); fs.writeFileSync(file, html);

// ─── Chrome → PDF ───
const port = 9500 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(TMP, "chrome")}`, "about:blank"]);
try {
  let tab; for (let i = 0; i < 50 && !tab; i++) { await new Promise((r) => setTimeout(r, 200)); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch { /* arrancando */ } }
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let n = 0; const wait = {}; ws.onmessage = (m) => { const d = JSON.parse(m.data); wait[d.id]?.(d); };
  const send = (method, params = {}) => new Promise((ok, no) => { const id = ++n; wait[id] = (d) => (d.error ? no(new Error(d.error.message)) : ok(d.result)); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
  await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: pathToFileURL(file).href });
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 200)); if (await run("document.readyState==='complete'&&!!document.querySelector('.hours')")) break; }
  const fonts = await run("document.fonts.ready.then(()=>[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family).join())");
  if (!/Montserrat/.test(fonts) || !/Geist/.test(fonts)) throw new Error("No cargaron las fuentes de la marca. Revisa el internet y vuelve a intentar.");
  // Ninguna pantalla puede quedar tapada por la barra de abajo
  const over = await run(`[...document.querySelectorAll('.pg')].map(p=>{const m=p.querySelector('main'),b=p.querySelector('footer').getBoundingClientRect().top,low=Math.max(...[...m.querySelectorAll('*')].map(e=>e.getBoundingClientRect().bottom));const last=Math.max(...[...m.querySelectorAll('.site,.list,.doors,.combo,.btn,.two,.hours,.cap,.end')].map(e=>e.getBoundingClientRect().bottom));return [p.id,Math.round(low>b+1?b-low:b-last),[...m.querySelectorAll('*')].some(e=>!e.closest('svg')&&e.getBoundingClientRect().right>${W}+1)||[...m.querySelectorAll('span,b,p,h1,h2,h3,strong,em,small,.huge')].some(e=>e.getBoundingClientRect().right>${W}-14)]})`);
  console.log("Espacio libre por pantalla:", over.map(([id, s, r]) => `${id} ${s}${r ? " (se sale a la derecha)" : ""}`).join(", "));
  const bad = over.filter(([, s, r]) => s < 0 || s > 60 || r);
  const { data } = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
  const out = bad.length ? path.join(TMP, "con-errores.pdf") : OUT;
  fs.writeFileSync(out, Buffer.from(data, "base64"));
  console.log(out, (fs.statSync(out).size / 1048576).toFixed(1), "MB");
  if (bad.length) { console.error("Hay pantallas que no caben:", bad.map((b) => b[0]).join(", ")); process.exitCode = 1; }
} finally { chrome.kill(); }

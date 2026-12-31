// Genera el portafolio en PDF vertical e interactivo: public/portafolio.pdf
// Uso: node scripts/portafolio.mjs   (necesita Google Chrome instalado e internet para las fuentes)
// Los servicios, precios, tiempos y combos salen de src/lib/constants.js: si cambia un precio, se vuelve a correr y listo.
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { spawn } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { OFFER, COMBOS, MAX_COMBO_SAVE, priceOn, regularOn, timeLabel } from "../src/lib/constants.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "portafolio.pdf");
const TMP = process.env.PORTAFOLIO_TMP || fs.mkdtempSync(path.join(os.tmpdir(), "portafolio-"));
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const W = 432, H = 936;

const SITE = "https://www.esteticarmanizales.com";
const web = (p = "/", hash = "") => `${SITE}${p}?utm_source=portafolio&amp;utm_medium=pdf${hash}`;
const svc = (id) => web(`/servicios/${id}`);
const MAPS = "https://www.google.com/maps/dir/?api=1&amp;destination=Esteticar+Manizales+Carrera+27+%2348-26";
const WAZE = "https://waze.com/ul?q=Carrera%2027%20%2348-26%20Manizales%20Caldas&amp;navigate=yes";
const fmt = (n) => "$" + n.toLocaleString("es-CO");
const S = (id) => { const s = OFFER.find((x) => x.id === id); if (!s) throw new Error(`Servicio que ya no existe: ${id}`); return s; };

// ─── Fotos: recortadas al tamaño justo y en JPG (el PDF pesa poco y abre rápido) ───
const cache = new Map();
async function photo(file, w, h, { pos = "centre", zoom = 1, k = 2.4, q = 80, fade } = {}) {
  const key = JSON.stringify([file, w, h, pos, zoom, fade]);
  if (!cache.has(key)) {
    const src = path.join(ROOT, "public", file);
    let im = sharp(src);
    if (zoom > 1 || typeof pos === "object") {
      const m = await sharp(src).metadata();
      const r = Math.min(m.width / w, m.height / h) / zoom, cw = Math.round(w * r), ch = Math.round(h * r);
      const { x = 0.5, y = 0.5 } = typeof pos === "object" ? pos : {};
      im = im.extract({ left: Math.round((m.width - cw) * x), top: Math.round((m.height - ch) * y), width: cw, height: ch });
    }
    // La sombra va pintada dentro de la foto: con transparencias, algunos lectores de PDF la muestran rosada
    const b = await im.resize(Math.round(w * k), Math.round(h * k), { fit: "cover", position: typeof pos === "string" ? pos : "centre" }).flatten({ background: "#141210" }).composite(fade ? [{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * k)}" height="${Math.round(h * k)}"><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${fade.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient><rect width="100%" height="100%" fill="url(#g)"/></svg>`) }] : []).jpeg({ quality: q, mozjpeg: true }).toBuffer();
    cache.set(key, `data:image/jpeg;base64,${b.toString("base64")}`);
  }
  return cache.get(key);
}
const pic = async (file, w, h, o = {}) => `<img src="${await photo(file, w, h, o)}" style="width:${w}px;height:${h}px;border-radius:${o.r ?? 16}px" alt="">`;
const SHADE = [[.2, "#0c0a08", 0], [1, "#0c0a08", .92]];
const F = (n) => `svc/${n}-1200.webp`;

// ─── Íconos ───
// Los de volumen son los mismos de la página (appkit.jsx)
const kit = fs.readFileSync(path.join(ROOT, "src/components/v2/appkit.jsx"), "utf8");
const kebab = (s) => s.replace(/\b(stopColor|stopOpacity|strokeWidth|strokeLinecap|strokeLinejoin|strokeOpacity|strokeDasharray)=/g, (m) => m.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()));
const vol = (n) => { const m = kit.match(new RegExp(`\\n  ${n}: <>([\\s\\S]*?)\\n  </>`)); if (!m) throw new Error(`Falta el ícono ${n}`); return kebab(m[1]).replace(/<[^<>]*pk-shine[^<>]*\/>/g, ""); };
const defs = kebab(kit.match(/<defs>([\s\S]*?)<\/defs>/)[0]);
const app = (n, s = 46) => `<span class="app" style="width:${s}px;height:${s}px"><svg width="${s * .58}" height="${s * .58}" viewBox="0 0 32 32">${vol(n)}</svg></span>`;
const line = (d, s = 20, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  pin: `<path d="M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>`,
  menu: `<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>`,
  go: `<path d="M5 12h14M13 6l6 6-6 6"/>`, chev: `<path d="m9 6 6 6-6 6"/>`, plus: `<path d="M12 5v14M5 12h14"/>`,
  gift: `<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v7.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V12M12 8v12.5"/><path d="M12 8S10.6 3.5 8 3.5a2.25 2.25 0 0 0 0 4.5h4ZM12 8s1.4-4.5 4-4.5a2.25 2.25 0 0 1 0 4.5h-4Z"/>`,
};
const logo = `data:image/png;base64,${(await sharp(path.join(ROOT, "public/logo-hero.png")).resize({ width: 700, withoutEnlargement: true }).png({ palette: true }).toBuffer()).toString("base64")}`;

// ─── Piezas ───
const TABS = [["combos", "Combos"], ["pintura", "Pintura"], ["interior", "Interior"], ["detalles", "Detalles"], ["proteccion", "Protección"], ["motos", "Motos"]];
const tabs = (on) => `<nav class="tabs">${TABS.map(([id, t]) => `<a href="#${id}" class="${id === on ? "on" : ""}">${t}</a>`).join("")}</nav>`;
const head = `<header><a href="#menu"><img src="${logo}" class="logo" alt="Esteticar"></a><a href="#menu" class="hmenu">${line(I.menu, 17, 2.2)} Menú</a></header>`;
const bar = `<footer><a class="b-pin" href="${MAPS}">${line(I.pin, 20, 2.2)}<span>Cómo llegar</span></a><a class="b-gold" href="${web("/", "#precios")}"><b>Reservar en la página</b><small>Separas tu cupo con el 10 %</small></a></footer>`;
const page = (id, body, { cls = "", tab, noHead } = {}) => `<section class="pg ${cls}" id="${id}">${noHead ? "" : head}${tab ? tabs(tab) : ""}<main>${body}</main>${bar}</section>`;
const title = (t, d) => `<h2>${t}</h2>${d ? `<p class="lead">${d}</p>` : ""}`;

function prices(s) {
  if (s.cotizacion) return `<div class="pr"><span><b>A cotizar</b><i>Reservas sin pagar nada</i></span></div>`;
  const c = priceOn(s, "car"), t = priceOn(s, "truck"), v = priceOn(s, "seven");
  if (s.category === "moto") return `<div class="pr"><span><b>${fmt(c)}</b></span></div>`;
  const cols = c === t && t === v ? [["Todos los tamaños", c]] : c === t ? [["Carro y camioneta", c], ["7 puestos", v]] : t === v ? [["Carro", c], ["Camioneta y 7 puestos", t]] : [["Carro", c], ["Camioneta", t], ["7 puestos", v]];
  return `<div class="pr">${cols.map(([l, p]) => `<span><i>${l}</i><b>${fmt(p)}</b></span>`).join("")}</div>`;
}
const row = async (id, name, desc, img, o) => { const s = S(id); return `<a class="row" href="${svc(id)}"><div class="tx"><h3>${name}</h3><p>${desc}</p>${prices(s)}<em>${timeLabel(s.time)}</em></div><div class="ph">${await pic(img, 92, 92, { k: 3, ...o })}<span class="add">${line(I.plus, 18, 2.8)}</span></div></a>`; };

const SHOT = {
  "combo-brillo": [[F("lavada-esencial-carro"), "Lavada"], [F("brillado-maquina"), "Brillado"], [F("descontaminacion-vidrios"), "Panorámico"]],
  "combo-como-nuevo": [[F("tratamiento-3en1-manual"), "3 en 1"], [F("lavado-cojineria"), "Cojinería"], [F("lavada-esencial-carro"), "Vidrios", { x: 0, y: 0 }]],
  "combo-concesionario": [[F("tratamiento-3en1-maquina"), "3 en 1"], [F("mantenimiento-interior-alfombrado"), "Interior"], [F("restauracion-farolas"), "Farolas"]],
  "combo-brillo-moto": [[F("lavada-esencial-moto-c"), "Lavada"], [F("brillado-tanque-moto"), "Tanque"], [F("brillado-farolas-moto"), "Farolas"]],
  "combo-como-nueva-moto": [[F("recubrimiento-ceramico-moto"), "Lavada"], [F("porcelanizado-moto"), "Tanque"], [F("descontaminacion-tuberia"), "Tubería", { x: 0, y: .4 }]],
  "combo-full-moto": [["hero-taller-moto.webp", "Lavada"], [F("brillado-farolas-moto"), "Farola", { x: 0, y: .1 }], [F("tratamiento-3en1-maquina-moto"), "Tubería"]],
};
async function combo(c) {
  const shots = SHOT[c.id]; if (!shots) throw new Error(`Faltan fotos del combo ${c.id}`);
  const ph = (await Promise.all(shots.map(async ([f, l, p]) => `<div>${await pic(f, 118, 76, { r: 0, pos: p || "centre" })}<span>${l}</span></div>`))).join("");
  const p = c.price, r = regularOn(c, "car"), t = priceOn(c, "truck"), v = priceOn(c, "seven");
  const sizes = c.category === "moto" ? "" : t === v ? `Camioneta y 7 puestos <b>${fmt(t)}</b>` : `Camioneta <b>${fmt(t)}</b> · 7 puestos <b>${fmt(v)}</b>`;
  return `<a class="combo ${c.recommended ? "rec" : ""}" href="${svc(c.id)}"><div class="tri">${ph}${c.recommended ? `<strong class="tag">El que más ahorra</strong>` : ""}</div><div class="cb"><div class="ct"><h3>${c.name.replace(/ Moto$/, "")}</h3><em>${timeLabel(c.time)}</em></div><p>${c.tagline}</p><div class="cp"><strong>${fmt(p)}</strong><s>${fmt(r)}</s><span class="save">Ahorras ${fmt(r - p)}</span></div>${sizes ? `<p class="sz">${sizes}</p>` : ""}</div></a>`;
}
// El recomendado va en la mitad, como en la página
const combosOf = async (cat) => { const l = COMBOS.filter((c) => c.category === cat).sort((a, b) => a.price - b.price); const i = l.findIndex((c) => c.recommended); if (i >= 0 && l.length === 3) l.splice(1, 0, l.splice(i, 1)[0]); return (await Promise.all(l.map(combo))).join(""); };

const tile = async (href, t, d, img, w, h, o) => `<a class="tile" href="${href}" style="width:${w}px;height:${h}px">${await pic(img, w, h, { r: 20, fade: SHADE, ...o })}<div class="tt"><b>${t}</b><small>${d}</small></div></a>`;
const from = (ids) => "Desde " + fmt(Math.min(...ids.map((i) => S(i).price)));
const mini = async (id, name, img, o) => { const s = S(id); return `<a class="mini" href="${svc(id)}"><div class="ph">${await pic(img, 190, 88, { r: 15, ...o })}<span class="add">${line(I.plus, 17, 2.8)}</span></div><h3>${name}</h3><p><b>${fmt(s.price)}</b> · ${timeLabel(s.time)}</p></a>`; };
const ba = async (when) => (await Promise.all([
  [`${when === "antes" ? "antes" : "despues"}-2.webp`, "Toyota Prado", "Lavado y descontaminación", web("/", "#resultados")],
  [`${when === "antes" ? "antes" : "despues"}-3.webp`, "Camaro ZL1", "Tratamiento 3 en 1", svc("tratamiento-3en1-maquina")],
  [`motos/${when === "antes" ? "sucia" : "limpia"}.webp`, "Moto", "Porcelanizado", svc("porcelanizado-moto")],
].map(async ([f, t, d, u]) => `<a class="ba" href="${u}">${await pic(f, 392, 172, { r: 20, pos: { x: .5, y: .55 } })}<div class="cap"><b>${t}</b><span>${d}</span></div></a>`))).join("");
const seg = (a, b, on) => `<nav class="seg"><a href="#${a[0]}" class="${on === 0 ? "on" : ""}">${a[1]}</a><a href="#${b[0]}" class="${on === 1 ? "on" : ""}">${b[1]}</a></nav>`;

const PINT = ["lavada-esencial-carro", "brillado-mano", "brillado-maquina", "desmanchado", "tratamiento-3en1-maquina"];
const INT = ["mantenimiento-plasticos", "lavado-techo", "lavado-cojineria", "mantenimiento-interior-cojineria", "mantenimiento-interior-alfombrado"];
const DET = ["limpieza-motor", "descontaminacion-panoramico", "restauracion-farolas", "descontaminacion-vidrios"];
const PROT = ["recubrimiento-ceramico", "porcelanizado", "wrap"];
const MOTO = ["brillado-farolas-moto", "brillado-tanque-moto", "lavada-esencial-moto", "descontaminacion-tuberia", "restauracion-farola-moto"];
const MOTOQ = ["porcelanizado-moto", "recubrimiento-ceramico-moto"];
// Si mañana se agrega un servicio a la página y no está aquí, avisa
const shown = new Set([...PINT, ...INT, ...DET, ...PROT, ...MOTO, ...MOTOQ, ...COMBOS.map((c) => c.id)]);
const missing = OFFER.filter((s) => !shown.has(s.id)); if (missing.length) throw new Error("Faltan en el portafolio: " + missing.map((s) => s.id).join(", "));

const PAGES = [
  // 1. Portada
  page("inicio", `<div class="cv-img"><img src="${await photo("process-clean.webp", 432, 500, { k: 2.2, q: 84, fade: [[0, "#050505", 1], [.22, "#050505", 0], [.58, "#050505", 0], [1, "#050505", 1]], pos: { x: .63, y: .5 } })}"></div>
    <img src="${logo}" class="cv-logo" alt="Esteticar">
    <div class="cv-tx"><h1>Tu vehículo, como el día que lo estrenaste.</h1><p>Toca lo que necesitas, mira el precio y reserva en 1 minuto. Vamos por él gratis.</p>
    <div class="cv-go"><a href="#menu">Ver servicios y precios ${line(I.go, 20, 2.4)}</a></div></div>`, { cls: "dark cover", noHead: true }),
  // 2. Menú
  page("menu", `${title("¿Qué necesita tu vehículo?")}
    <div class="grid">${(await Promise.all([
      tile("#combos", "Combos para carro", `Ahorra hasta ${fmt(MAX_COMBO_SAVE)}`, F("tratamiento-3en1-maquina"), 392, 138, { pos: { x: .5, y: .5 } }),
      tile("#pintura", "Lavado y pintura", from(PINT), F("brillado-maquina"), 191, 122),
      tile("#interior", "Interior", from(INT), F("mantenimiento-interior-cojineria"), 191, 122, { pos: { x: .4, y: .5 } }),
      tile("#detalles", "Vidrios, farolas, motor", from(DET), F("restauracion-farolas"), 191, 122),
      tile("#proteccion", "Cerámico y wrap", "Protección y color", F("recubrimiento-ceramico"), 191, 122, { pos: { x: .5, y: .35 } }),
      tile("#motos", "Motos", from(MOTO), F("recubrimiento-ceramico-moto"), 191, 122),
      tile("#combos-moto", "Combos para moto", from(COMBOS.filter((c) => c.category === "moto").map((c) => c.id)), "hero-taller-moto.webp", 191, 122),
    ])).join("")}</div>
    <div class="links">${[["antes", "Antes y después"], ["ventajas", "Cómo reservar"], ["garantia", "Garantía y sellos"], ["ubicacion", "Dónde estamos"]].map(([h, l]) => `<a href="#${h}">${l} ${line(I.chev, 16, 2.4)}</a>`).join("")}</div>`),
  // 3. Ventajas de reservar en la página
  page("ventajas", `${title("Reservar en la página te sale mejor.", "Mismo taller, misma garantía. Esto va por nuestra cuenta.")}
    <div class="card list">${[["car", "Recogida y entrega gratis", "En Manizales. Por otros medios cuesta $9.000."], ["tag", `Hasta ${fmt(MAX_COMBO_SAVE)} de ahorro`, "En combos, frente a pagar cada servicio aparte."], ["live", "Lo sigues en vivo", "Ves en qué va y a qué hora te lo entregamos."]].map(([i, t, d]) => `<div>${app(i)}<span><b>${t}</b><small>${d}</small></span></div>`).join("")}</div>
    <h2 class="h2b">Así de fácil</h2>
    <ol class="steps">${[["Elige tu servicio", "Ves el precio exacto para tu vehículo."], ["Escoge día y hora", "Separas con el 10 % por Nequi o Bre-B."], ["Nosotros hacemos el resto", "Vamos por él y pagas lo que falta al final."]].map(([t, d], i) => `<li><i>${i + 1}</i><span><b>${t}</b><small>${d}</small></span></li>`).join("")}</ol>
    <a class="big dk" href="${web("/", "#precios")}">Empezar mi reserva ${line(I.go, 20, 2.4)}</a>`),
  page("combos", `${title("Combos para carro", "Oferta solo reservando en la página web.")}${await combosOf("car")}`, { tab: "combos", cls: "cmb" }),
  page("pintura", `${title("Lavado y pintura")}<div class="rows">${(await Promise.all([
    row("lavada-esencial-carro", "Lavada Esencial", "Exterior a dos baldes y rines.", F("lavada-esencial-carro")),
    row("brillado-mano", "Brillado a Mano", "Panel por panel, sin máquina.", F("brillado-mano")),
    row("brillado-maquina", "Brillado a Máquina", "Reflejo tipo espejo.", F("brillado-maquina")),
    row("desmanchado", "Desmanchado", "Lo que el lavado normal no saca.", F("desmanchado")),
    row("tratamiento-3en1-maquina", "Tratamiento 3 en 1", "Descontamina, corrige y sella.", F("tratamiento-3en1-maquina")),
  ])).join("")}</div>`, { tab: "pintura" }),
  page("interior", `${title("Interior")}<div class="rows">${(await Promise.all([
    row("mantenimiento-plasticos", "Plásticos Internos", "Tablero, puertas y consola.", F("mantenimiento-interior-alfombrado")),
    row("lavado-techo", "Lavado de Techo", "Cielo raso limpio, sin manchas.", F("lavado-techo")),
    row("lavado-cojineria", "Lavado de Cojinería", "Lavado profundo con extractor.", F("lavado-cojineria")),
    row("mantenimiento-interior-cojineria", "Interior: Cojinería", "Lavada, sillas, techo y carteras.", F("mantenimiento-interior-cojineria")),
    row("mantenimiento-interior-alfombrado", "Interior: Alfombrado", "Lo anterior más el alfombrado.", F("lavado-cojineria"), { zoom: 2, pos: { x: 1, y: .7 } }),
  ])).join("")}</div>`, { tab: "interior" }),
  page("detalles", `${title("Vidrios, farolas y motor", "Los detalles que más se notan.")}<div class="rows roomy">${(await Promise.all([
    row("limpieza-motor", "Limpieza de Motor", "Cada sensor y conector va protegido.", F("limpieza-motor")),
    row("descontaminacion-panoramico", "Panorámico", "Sin cal ni manchas de agua.", F("descontaminacion-vidrios")),
    row("restauracion-farolas", "Restauración de Farolas", "Pulido y sellado UV.", F("restauracion-farolas")),
    row("descontaminacion-vidrios", "Todos los Vidrios", "Descontaminación completa.", F("lavada-esencial-carro"), { zoom: 1.7, pos: { x: .05, y: 0 } }),
  ])).join("")}</div>`, { tab: "detalles" }),
  page("proteccion", `<a href="${svc("recubrimiento-ceramico")}" class="hero">${await pic(F("recubrimiento-ceramico"), 392, 262, { r: 22, pos: { x: .5, y: .38 } })}</a>
    <a href="${svc("recubrimiento-ceramico")}" class="cer"><h2>Recubrimiento cerámico</h2><p>Hasta 5 años de protección. El agua y el polvo resbalan, y el color se ve profundo.</p><span class="btnw">Cotizar el mío ${line(I.go, 18, 2.4)}</span></a>
    <div class="rows">${await row("porcelanizado", "Porcelanizado", "Protección de 6 meses a 1 año.", F("porcelanizado"))}${await row("wrap", "Wrap", "Cambia de color sin pintar.", F("wrap"))}</div>`, { tab: "proteccion", cls: "dark" }),
  page("motos", `<div class="tl"><h2>Motos</h2>${seg(["motos", "Servicios"], ["combos-moto", "Combos"], 0)}</div>
    <a class="mhero" href="${svc("lavada-esencial-moto")}">${await pic(F("lavada-esencial-moto-c"), 392, 150, { r: 20, fade: SHADE, pos: { x: .5, y: .22 } })}<div class="tt"><b>Lavada Esencial</b><small>${fmt(S("lavada-esencial-moto").price)} · ${timeLabel(S("lavada-esencial-moto").time)}</small></div><span class="add">${line(I.plus, 18, 2.8)}</span></a>
    <div class="minis">${(await Promise.all([
      mini("brillado-tanque-moto", "Brillado de Tanque", F("brillado-tanque-moto"), { pos: { x: .5, y: .15 } }),
      mini("descontaminacion-tuberia", "Tubería", F("tratamiento-3en1-maquina-moto"), { pos: { x: .3, y: .6 } }),
      mini("brillado-farolas-moto", "Brillado de Farolas", F("brillado-farolas-moto"), { pos: { x: .3, y: .25 } }),
      mini("restauracion-farola-moto", "Restauración de Farola", F("recubrimiento-ceramico-moto"), { zoom: 2, pos: { x: .75, y: .1 } }),
    ])).join("")}</div>
    <div class="quote">${MOTOQ.map((id) => `<a href="${svc(id)}"><span><b>${S(id).name}</b><small>${id.startsWith("porc") ? "Protección de 6 meses a 1 año" : "Protección hasta por 5 años"}</small></span><em>A cotizar ${line(I.chev, 16, 2.4)}</em></a>`).join("")}</div>`, { tab: "motos" }),
  page("combos-moto", `<div class="tl"><h2>Motos</h2>${seg(["motos", "Servicios"], ["combos-moto", "Combos"], 1)}</div>${await combosOf("moto")}`, { tab: "motos", cls: "cmb" }),
  page("antes", `<div class="tl"><h2>Así llegan</h2>${seg(["antes", "Antes"], ["despues", "Después"], 0)}</div>${await ba("antes")}<a class="hint" href="#despues">Toca aquí y mira cómo salen ${line(I.go, 18, 2.4)}</a>`, { cls: "dark res" }),
  page("despues", `<div class="tl"><h2>Así salen</h2>${seg(["antes", "Antes"], ["despues", "Después"], 1)}</div>${await ba("despues")}<a class="hint gold" href="${web("/", "#precios")}">Quiero el mío así ${line(I.go, 18, 2.4)}</a>`, { cls: "res" }),
  // Garantía y fidelidad
  page("garantia", `<div class="gar">${app("shield", 58)}<h2>Tu vehículo está respaldado hasta por $5.000.000.</h2><p>Por escrito, todo el tiempo que esté con nosotros.</p></div>
    <a class="fid" href="${web()}"><div class="ftop"><img src="${logo}" alt=""><b>10 = 1</b></div><div class="dots">${Array.from({ length: 10 }, (_, i) => `<i class="${i === 0 ? "f" : i === 9 ? "l" : ""}">${i === 0 || i === 9 ? line(I.gift, 24, 2) : ""}</i>`).join("")}</div></a>
    <h2 class="h2b">10 sellos, 1 Lavada Esencial gratis</h2><p class="lead">El primer sello va de regalo. Cada servicio que reservas en la página suma otro, sin registrarte.</p>
    <a class="big dk" href="${web("/", "#precios")}">Reservar y ganar mi sello ${line(I.go, 20, 2.4)}</a>`),
  // Ubicación
  page("ubicacion", `<a href="${MAPS}" class="loc">${await pic("despues-2.webp", 392, 236, { r: 22, zoom: 1.12, pos: { x: .62, y: .22 } })}</a>
    <h2>Carrera 27 #48-26, Manizales</h2><p class="lead">Cerca al Hospital Universitario de Caldas.</p>
    <a class="big gd" href="${MAPS}">${line(I.pin, 22, 2.2)} Llévame con Google Maps</a><a class="big wh" href="${WAZE}">Abrir en Waze</a>
    <div class="card list hor"><div>${app("clock")}<span><b>Lunes a viernes, 8:00 a.m. a 5:00 p.m.</b><small>Sábados, 8:00 a.m. a 2:00 p.m. Domingos y festivos cerrado.</small></span></div><div>${app("car")}<span><b>¿No puedes venir?</b><small>Reserva en la página y vamos por tu vehículo gratis.</small></span></div></div>
    <p class="soc"><a href="${web()}">esteticarmanizales.com</a><a href="https://instagram.com/esteticar_manizales">Instagram</a><a href="https://facebook.com/esteticar.manizales">Facebook</a></p>`),
];

const css = `@page{size:${W}px ${H}px;margin:0}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Geist,Arial,sans-serif;color:#141210;width:${W}px;font-variant-numeric:tabular-nums}a{color:inherit;text-decoration:none}img{display:block;object-fit:cover}svg{display:block;flex:none}i,em{font-style:normal}
.pg{width:${W}px;height:${H}px;position:relative;overflow:hidden;background:#F7F5F0;break-after:page;break-inside:avoid}.pg:last-child{break-after:auto}
main{padding:0 20px}h1,h2,h3{font-family:Montserrat,Arial,sans-serif;font-weight:800;letter-spacing:-.025em;text-wrap:balance}
h2{font-size:28px;line-height:1.1;padding-top:8px}.h2b{font-size:23px;padding-top:24px}.lead{font-size:17px;line-height:1.4;color:#5a534b;margin-top:6px;text-wrap:pretty}
header{height:62px;padding:0 20px;display:flex;align-items:center;justify-content:space-between}.logo{height:36px;width:auto}.hmenu{display:flex;gap:7px;align-items:center;height:40px;padding:0 14px;border-radius:20px;background:#fff;border:1px solid #e6e0d4;font-size:14.5px;font-weight:600}
.tabs{display:flex;justify-content:space-between;padding:0 20px;border-bottom:1px solid #e3ddd1;margin-bottom:8px}.tabs a{font-size:15px;font-weight:600;color:#6b635a;padding:9px 1px 11px;border-bottom:3px solid transparent;margin-bottom:-1px}.tabs a.on{color:#141210;border-color:#D4A017}
footer{position:absolute;left:0;right:0;bottom:0;height:86px;padding:12px 16px 14px;display:flex;gap:10px;background:#fff;border-top:1px solid #e6e0d4}
.b-pin{width:104px;border-radius:18px;background:#141210;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:14.5px;font-weight:600}.b-pin svg{color:#F7D35A}
.b-gold{flex:1;border-radius:30px;background:linear-gradient(180deg,#F7D35A,#E5B323 48%,#D4A017);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.2;color:#141210}.b-gold b{font-size:19px;font-weight:700}.b-gold small{font-size:14.5px;font-weight:500;color:#3d3009}
.app{display:grid;place-items:center;flex:none;border-radius:15px;background:linear-gradient(180deg,#FFF9EA,#F3E2B8);border:1px solid #ecd694}
.card{background:#fff;border:1px solid #e9e3d8;border-radius:22px}.list{margin-top:16px;padding:2px 16px}.list>div{display:flex;gap:14px;align-items:center;padding:14px 0}.list>div+div{border-top:1px solid #efeae0}.list b{display:block;font-size:18px;font-weight:650;line-height:1.2}.list small,.steps small{display:block;font-size:16px;line-height:1.35;color:#5a534b;margin-top:3px}
.steps{list-style:none;margin-top:14px}.steps li{display:flex;gap:14px;padding-bottom:16px;position:relative}.steps li:not(:last-child)::before{content:"";position:absolute;left:18px;top:38px;bottom:0;width:2px;background:#e3d6b4}.steps i{width:38px;height:38px;border-radius:50%;background:#141210;color:#F7D35A;font:800 17px Montserrat;display:grid;place-items:center;flex:none}.steps b{font-size:18px;font-weight:650}
.big{display:flex;align-items:center;justify-content:center;gap:10px;height:56px;border-radius:28px;font-size:17px;font-weight:650;margin-top:12px}.dk{background:#141210;color:#fff}.gd{background:linear-gradient(180deg,#F7D35A,#D4A017)}.wh{background:#fff;border:1px solid #d9d2c4;margin-top:9px;height:50px}
.grid{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}.tile,.mhero{position:relative;display:block}.tt{position:absolute;left:14px;right:12px;bottom:11px;color:#fff}.tt b{display:block;font:800 18px/1.12 Montserrat;letter-spacing:-.02em}.tt small{display:block;font-size:16px;font-weight:600;color:#F7D35A;margin-top:3px}
.links{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}.links a{display:flex;justify-content:space-between;align-items:center;width:191px;height:52px;font-size:16px;font-weight:600;padding:0 12px 0 14px;background:#fff;border:1px solid #e6e0d4;border-radius:16px}
.rows{margin-top:2px}.row{display:flex;gap:12px;align-items:center;padding:8px 0 9px}.row+.row{border-top:1px solid #e3ddd1}.tx{flex:1;min-width:0}.row h3{font-size:19px;line-height:1.15}.row p{font-size:16px;color:#5a534b;margin-top:2px;line-height:1.3}.row em{font-size:15px;color:#6b635a;display:block;margin-top:3px}
.pr{display:flex;gap:12px;margin-top:5px}.pr i{display:block;font-size:14px;color:#6b635a;line-height:1.2;white-space:nowrap}.pr b{font-size:19px;letter-spacing:-.02em;font-weight:700;display:block;line-height:1.2}.ph{position:relative;flex:none}.add{position:absolute;right:-5px;bottom:-5px;width:36px;height:36px;border-radius:50%;background:#E5B323;border:3px solid #F7F5F0;display:grid;place-items:center;color:#141210}.roomy .row{padding:18px 0 19px}
.combo{display:block;background:#fff;border:1px solid #e6e0d4;border-radius:20px;overflow:hidden;margin-top:11px}.tri{display:flex;gap:2px;height:70px;overflow:hidden}.tri div{position:relative;flex:1;overflow:hidden}.tri img{width:100%!important}.tri span{position:absolute;left:7px;bottom:6px;background:#141210;color:#fff;font-size:13.5px;font-weight:600;padding:2px 7px;border-radius:6px}
.cb{padding:10px 14px 11px}.ct{display:flex;justify-content:space-between;align-items:center}.combo h3{font-size:19px}.ct em{font-size:15px;color:#5a534b}.rec .ct em{color:#cfc8bc}.combo p{font-size:15.5px;line-height:1.3;color:#5a534b;margin-top:2px}.tri{position:relative}.tag{position:absolute;right:8px;top:8px;background:#D4A017;color:#141210;font-size:14px;font-weight:700;padding:4px 10px;border-radius:7px}.cp{display:flex;align-items:baseline;gap:9px;margin-top:5px}.cp strong{font:800 23px Montserrat;letter-spacing:-.03em}.cp s{font-size:16px;color:#7a7268}.save{margin-left:auto;font-size:16px;font-weight:700;color:#14703f}.sz{font-size:15.5px!important}.sz b{color:#141210;font-weight:650}
.rec{background:#141210;border-color:#141210;color:#fff}.rec p,.rec .cp s{color:#cfc8bc}.rec .sz b{color:#fff}.rec .cp strong{color:#F7D35A}.rec .save{color:#7FE0A8}
.cmb h2{font-size:26px}.cmb .lead{font-size:16px;margin-top:3px}
.dark{background:#141210;color:#fff}.dark .logo{}.dark .hmenu{background:#26221d;border-color:#3b352d}.dark .tabs{border-color:#37312a}.dark .tabs a{color:#b5ada0}.dark .tabs a.on{color:#fff}.dark .row+.row{border-color:#37312a}.dark .row p,.dark .row em,.dark .pr i{color:#c2baad}.dark .add{border-color:#141210}
.cer{display:block}.cer h2{padding-top:14px}.cer p{font-size:17px;line-height:1.4;color:#d5cec2;margin-top:6px}.btnw{display:inline-flex;gap:8px;align-items:center;height:46px;padding:0 20px;border-radius:23px;background:#fff;color:#141210;font-weight:650;font-size:16px;margin-top:12px}.hero{display:block;margin-top:14px}.dark .rows{margin-top:8px}
.tl{display:flex;justify-content:space-between;align-items:center;padding-top:4px}.tl h2{padding:0}.seg{display:flex;background:#E6E1D7;border-radius:22px;padding:4px}.seg a{height:36px;padding:0 16px;border-radius:18px;font-size:14.5px;font-weight:600;display:flex;align-items:center;color:#5a534b}.seg a.on{background:#fff;color:#141210}.dark .seg{background:#2b2620}.dark .seg a{color:#c2baad}.dark .seg a.on{background:#fff;color:#141210}
.mhero{margin-top:12px}.mhero .tt b{font-size:21px}.mhero .tt small{font-size:16px}.mhero .add{right:12px;bottom:12px;border:0;width:42px;height:42px}.minis{display:flex;flex-wrap:wrap;gap:12px;margin-top:12px}.mini{width:190px}.mini h3{letter-spacing:-.035em;font-size:16px;margin-top:8px;line-height:1.15}.mini p{font-size:15.5px;color:#5a534b;margin-top:2px}.mini p b{color:#141210;font-size:18px}
.quote{margin-top:10px;border-top:1px solid #e3ddd1}.quote a{display:flex;justify-content:space-between;align-items:center;padding:9px 0}.quote a+a{border-top:1px solid #e3ddd1}.quote b{font-size:17.5px;font-weight:650;display:block}.quote small{font-size:15.5px;color:#5a534b}.quote em{display:flex;gap:4px;align-items:center;font-size:16px;font-weight:650;color:#8a650a}
.ba{display:block;position:relative;margin-top:12px}.cap{display:flex;justify-content:space-between;align-items:baseline;padding:6px 4px 0}.cap b{font:800 17.5px Montserrat}.cap span{font-size:16px;color:#5a534b}.dark .cap span{color:#c2baad}.hint{display:flex;align-items:center;justify-content:center;gap:9px;height:46px;margin-top:10px;border-radius:23px;border:1px solid #5a5146;font-size:16px;font-weight:600}.hint.gold{background:#141210;color:#fff;border:0}
.gar{background:#E6F4EB;border-radius:24px;padding:20px 20px 22px;margin-top:6px}.gar h2{font-size:27px;padding-top:14px}.gar p{font-size:17px;color:#3c5648;margin-top:7px}
.fid{display:block;margin-top:18px;border-radius:22px;padding:20px 22px 24px;background:linear-gradient(140deg,#2b251e,#120f0c 55%,#1f1a14);border:1px solid #8a6a14}.ftop{display:flex;justify-content:space-between;align-items:center}.ftop img{height:38px;width:auto}.ftop b{font:800 20px Montserrat;color:#E9C766}.dots{display:grid;grid-template-columns:repeat(5,1fr);gap:12px 16px;margin-top:18px}.dots i{aspect-ratio:1;border-radius:50%;border:1.5px dashed #6b6255;display:grid;place-items:center}.dots .f{border:0;background:linear-gradient(145deg,#F1CF6A,#D4A017 55%,#A97C0C);color:#141210}.dots .l{border:1.5px solid #D4A017;color:#F1CF6A}
.loc{display:block;margin-top:4px}#ubicacion h2{padding-top:16px;font-size:25px}.hor{margin-top:13px}.hor>div{padding:11px 0}.hor b{font-size:16.5px}.soc{display:flex;justify-content:space-between;font-size:15px;font-weight:600;padding:14px 4px 0}.soc a{text-decoration:underline;text-underline-offset:4px;text-decoration-color:#D4A017}
.cover main{padding:0}.cv-img{position:absolute;left:0;top:120px}.cv-img img{width:432px;height:500px}.cover{background:#050505}.cv-logo{position:absolute;left:50%;top:40px;width:300px;margin-left:-150px}.cv-tx{position:absolute;left:24px;right:24px;bottom:108px}.cv-tx h1{font-size:38px;line-height:1.03}.cv-tx p{font-size:18px;line-height:1.4;color:#d5cec2;margin-top:12px}.cv-go a{display:flex;align-items:center;justify-content:center;gap:10px;height:54px;border-radius:27px;background:#fff;color:#141210;font-size:17px;font-weight:650;margin-top:16px}`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Esteticar Manizales · Servicios y precios</title><link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@800&family=Geist:wght@400;500;600;650;700&display=block" rel="stylesheet"><style>${css}</style></head><body><svg width="0" height="0" style="position:absolute">${defs}</svg>${PAGES.join("")}</body></html>`;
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
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 200)); if (await run("document.readyState==='complete'&&!!document.querySelector('.soc')")) break; }
  const fonts = await run("document.fonts.ready.then(()=>[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family).join())");
  if (!/Montserrat/.test(fonts) || !/Geist/.test(fonts)) throw new Error("No cargaron las fuentes de la marca. Revisa el internet y vuelve a intentar.");
  // Ninguna pantalla puede quedar tapada por la barra de abajo
  const over = await run(`[...document.querySelectorAll('.pg:not(.cover)')].map(p=>{const m=p.querySelector('main'),b=p.querySelector('footer').getBoundingClientRect().top;return [p.id,Math.round(b-m.getBoundingClientRect().bottom),[...m.querySelectorAll('*')].some(e=>e.getBoundingClientRect().right>${W}-8)]})`);
  console.log("Espacio libre por pantalla:", over.map(([id, s, r]) => `${id} ${s}${r ? " (se sale a la derecha)" : ""}`).join(", "));
  const bad = over.filter(([, s, r]) => s < 0 || r);
  const { data } = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
  const out = bad.length ? path.join(TMP, "con-errores.pdf") : OUT;
  fs.writeFileSync(out, Buffer.from(data, "base64"));
  console.log(out, (fs.statSync(out).size / 1048576).toFixed(1), "MB");
  if (bad.length) { console.error("Hay pantallas que no caben:", bad.map((b) => b[0]).join(", ")); process.exitCode = 1; }
} finally { chrome.kill(); }

// ═══════════════════════════════════════════
// ESTETICAR — CONSTANTS & DATA
// ═══════════════════════════════════════════

export const BRAND = {
  name: "Esteticar",
  tagline: "Custodia Vehicular Premium",
  location: "Carrera 27 #48-26, Manizales",
  address: "Carrera 27 #48-26, Manizales",
  whatsapp: "+57 315 607 1041",
  whatsappUrl: "https://wa.me/573156071041",
  instagram: "@esteticar_manizales",
  instagramUrl: "https://instagram.com/esteticar_manizales",
  facebook: "@esteticar.manizales",
  facebookUrl: "https://facebook.com/esteticar.manizales",
  email: "esteticar.manizales@gmail.com",
  logo: "/logo-hero.webp",
  hours: "Lunes a Viernes: 8:00 a.m. - 5:00 p.m. Sábados: 8:00 a.m. - 2:00 p.m.",
  heroLines: [
    "Cuidamos tu vehículo",
    "como si fuera nuestro.",
  ],
  heroSub: "Esto no es un lavado. Es custodia.",
  trustBreaker: "¿Nosotros? ¡Sí! Solo nosotros lo hacemos único.",
};

// Advisor names for the WhatsApp bot (random selection)
export const ADVISOR_NAMES = ["Camila", "Sofía", "Manuela", "Daniela"];

// Admin secret code to access admin from bot
export const ADMIN_SECRET = "ESTETICAR2026";

// Calendar / availability constants
export const MAX_BAYS = 3; // Max simultaneous vehicles per day
export const WORK_HOURS = { start: "08:00", end: "18:00" };
export const WORK_DAYS = [1, 2, 3, 4, 5, 6]; // Mon=1 ... Sat=6 (0=Sun, excluded)

export const NAV_ITEMS = [
  { label: "Servicios", href: "#servicios" },
  { label: "Protocolo", href: "#protocolo" },
  { label: "Transformación", href: "#transformacion" },
  { label: "Equipo", href: "#equipo" },
  { label: "VIP", href: "#vip" },
  { label: "Portafolio", href: "/portafolio" },
];

// ─── TAMAÑO DEL VEHÍCULO ─────────────────────────
// Un solo cálculo para la página, el cobro, el panel y los bots.
// truckSurcharge / sevenSurcharge: cuánto más vale que en carro. Sin precio propio de 7 puestos, vale como camioneta.
export const VEHICLE_LABEL = { car: "Carro", truck: "Camioneta", seven: "Camioneta 7 puestos", moto: "Moto" };
export const sizeOf = (label) => (/7|siete/i.test(label || "") ? "seven" : /camioneta/i.test(label || "") ? "truck" : /moto/i.test(label || "") ? "moto" : "car");
export const priceOn = (s, v) => s.price + (v === "seven" ? s.sevenSurcharge ?? s.truckSurcharge ?? 0 : v === "truck" ? s.truckSurcharge || 0 : 0);
/** Lo que cuestan por separado los servicios de un combo, para ese tamaño de vehículo */
export const regularOn = (c, v) => c.regulars?.[v] ?? c.regular;

// ─── CAR SERVICES ────────────────────────────────
export const CAR_SERVICES = [
  {
    id: "lavada-esencial-carro",
    category: "car",
    name: "Lavada Esencial Carro",
    price: 55000,
    truckSurcharge: 10000,
    priceDisplay: "$55.000",
    time: "2 horas",
    durationHours: 2,
    description: "Lavado exterior meticuloso con protocolo de dos baldes, secado con microfibra premium y limpieza de rines.",
    why: "La base de todo tratamiento. Sin una limpieza profunda, cualquier protección es inútil.",
  },
  {
    id: "tratamiento-3en1-manual",
    retired: true, // ya no se ofrece
    category: "car",
    name: "Tratamiento 3 en 1 Manual",
    price: 300000,
    priceDisplay: "$300.000",
    truckSurcharge: 10000,
    time: "4-5 horas",
    durationHours: 5,
    description: "Descontaminación, corrección de brillo manual y sellado. Triple intervención en una sola sesión.",
    why: "Elimina micro-rayones, restaura profundidad y protege con un acabado que dura semanas.",
  },
  {
    id: "tratamiento-3en1-maquina",
    category: "car",
    name: "Tratamiento 3 en 1 a Máquina",
    price: 420000,
    truckSurcharge: 30000,
    priceDisplay: "$420.000",
    time: "3-4 horas",
    durationHours: 4,
    description: "Corrección profesional con pulidora orbital de doble acción. Máximo nivel de restauración de brillo.",
    why: "Para vehículos que necesitan corrección severa. Resultados de nivel concurso.",
  },
  {
    id: "brillado-maquina",
    category: "car",
    name: "Brillado a Máquina",
    price: 120000,
    truckSurcharge: 30000,
    priceDisplay: "$120.000",
    time: "1:30-2 horas",
    durationHours: 2,
    description: "Pulido profesional con máquina rotativa para obtener un reflejo perfecto tipo espejo.",
    why: "Cuando necesitas ese brillo imposible que solo consigue la máquina.",
  },
  {
    id: "brillado-mano",
    category: "car",
    name: "Brillado a Mano",
    price: 80000,
    truckSurcharge: 10000,
    priceDisplay: "$80.000",
    time: "1:30-2 horas",
    durationHours: 2,
    description: "Brillado de la pintura a mano, panel por panel, para devolverle vida al color.",
    why: "Una forma más suave y económica de recuperar el brillo, sin máquina.",
  },
  {
    id: "desmanchado",
    category: "car",
    name: "Desmanchado",
    price: 80000,
    truckSurcharge: 20000,
    priceDisplay: "$80.000",
    time: "45 minutos",
    durationHours: 0.75,
    description: "Quitamos las manchas que el lavado normal no saca.",
    why: "Cuando el carro está limpio pero las manchas siguen ahí.",
  },
  {
    id: "mantenimiento-interior-cojineria",
    category: "car",
    name: "Mantenimiento Interior Sólo Cojinería",
    price: 350000,
    truckSurcharge: 50000,
    sevenSurcharge: 100000,
    priceDisplay: "$350.000",
    time: "2 días",
    durationHours: 16,
    description: "Lavado esencial + lavada de sillas, lavada del techo y limpieza y aspirada de carteras.",
    why: "Ideal cuando la cojinería necesita atención especial sin levantar el alfombrado.",
  },
  {
    id: "mantenimiento-interior-alfombrado",
    category: "car",
    name: "Mantenimiento Interior Levantamiento del Alfombrado",
    price: 390000,
    truckSurcharge: 60000,
    sevenSurcharge: 110000,
    priceDisplay: "$390.000",
    time: "2 días",
    durationHours: 16,
    description: "Lavado esencial + desmonte del alfombrado, lavada de sillas, lavada del techo y limpieza y aspirada de carteras.",
    why: "El tratamiento más completo para un interior impecable desde adentro hacia afuera.",
  },
  {
    id: "lavado-chasis",
    retired: true, // ya no se ofrece
    category: "car",
    name: "Lavado de Chasis",
    price: 59000,
    priceDisplay: "$59.000",
    time: "2 horas",
    durationHours: 2,
    description: "Desengrase y limpieza del chasis inferior, removiendo barro, grasa acumulada y residuos de carretera.",
    why: "Protege contra la corrosión y extiende la vida útil de los componentes mecánicos.",
  },
  {
    id: "lavado-techo",
    category: "car",
    name: "Lavado de Techo",
    price: 65000,
    priceDisplay: "$65.000",
    time: "1 hora",
    durationHours: 1,
    description: "Limpieza especializada del cielo raso del vehículo, eliminación de manchas y restauración de la tela.",
    why: "El techo acumula bacterias y olores. Un cielo limpio transforma el ambiente interior.",
  },
  {
    id: "lavado-cojineria",
    category: "car",
    name: "Lavado de Cojinería",
    price: 249000,
    sevenSurcharge: 31000,
    priceDisplay: "$249.000",
    time: "1 día",
    durationHours: 8,
    description: "Lavado profundo de asientos con extractor, eliminación de manchas y neutralización de olores.",
    why: "Recupera la apariencia original de tus asientos. Ideal después de derrames o uso intensivo.",
  },
  {
    id: "descontaminacion-vidrios",
    category: "car",
    name: "Descontaminación de Vidrios",
    price: 280000,
    priceDisplay: "$280.000",
    time: "2-3 horas",
    durationHours: 3,
    description: "Remoción de contaminación férrica, cal y residuos adheridos al vidrio para máxima visibilidad. Incluye todos los vidrios del vehículo.",
    why: "Vidrios limpios no es solo estética. Es seguridad. Mejora la visibilidad nocturna hasta un 40%.",
  },
  {
    id: "descontaminacion-panoramico",
    category: "car",
    name: "Descontaminación del Panorámico",
    price: 75000,
    priceDisplay: "$75.000",
    time: "45 minutos",
    durationHours: 0.75,
    description: "Remoción de cal, manchas de agua y residuos adheridos al vidrio panorámico delantero.",
    why: "Es el vidrio por el que miras la vía. Limpio, ves mejor de noche y con lluvia.",
  },
  {
    id: "restauracion-farolas",
    category: "car",
    name: "Restauración de Farolas",
    price: 220000,
    priceDisplay: "$220.000",
    time: "2 horas",
    durationHours: 2,
    description: "Pulido y sellado UV de farolas opacas. Restauración completa de transparencia y luminosidad.",
    why: "Farolas opacas reducen la iluminación hasta un 70%. Restaurarlas es proteger tu inversión.",
  },
  {
    id: "mantenimiento-plasticos",
    category: "car",
    name: "Mantenimiento de Plásticos Internos",
    price: 40000,
    priceDisplay: "$40.000",
    time: "30 minutos",
    durationHours: 0.5,
    description: "Limpieza y cuidado de los plásticos del interior: tablero, puertas y consola.",
    why: "Es lo que ves y tocas cada vez que manejas.",
  },
  {
    id: "limpieza-motor",
    category: "car",
    name: "Limpieza Técnica de Motor",
    price: 40000,
    priceDisplay: "$40.000",
    time: "30 minutos",
    durationHours: 0.5,
    description: "Limpieza especializada del motor con protocolo de seguridad riguroso que protege cada componente eléctrico y mecánico.",
    why: "No solo limpiamos, protegemos. Cada sensor y conector queda cubierto antes de aplicar cualquier producto.",
  },
  {
    id: "porcelanizado",
    category: "car",
    name: "Porcelanizado",
    price: 750000,
    truckSurcharge: 100000,
    sevenSurcharge: 150000,
    priceDisplay: "$750.000",
    time: "2 días",
    durationHours: 16,
    description: "Acabado terso y brillo radiante que repele el polvo y el agua. Protección de 6 meses a 1 año que resalta el color original.",
    why: "Facilita el lavado diario y mantiene el color original radiante. Ideal para vehículos que quieren verse siempre recién salidos del concesionario.",
  },
  {
    id: "recubrimiento-ceramico",
    category: "car",
    name: "Recubrimiento Cerámico",
    price: 0,
    priceDisplay: "Bajo cotización",
    cotizacion: true,
    time: "2 días",
    durationHours: 16,
    description: "Protección de alta gama con tecnología avanzada. Brillo profundo y dureza superior contra químicos, rayos UV y micro-rayones hasta por 5 años.",
    why: "La inversión definitiva para mantener tu vehículo siempre como nuevo. Efecto hidrofóbico inigualable que ningún otro tratamiento logra.",
  },
  {
    id: "wrap",
    category: "car",
    name: "Wrap",
    price: 0,
    priceDisplay: "Bajo cotización",
    cotizacion: true,
    time: "1 semana aprox.",
    durationHours: 51,
    description: "Cambia el color de tu carro con vinilo, sin pintarlo. La pintura original queda debajo.",
    why: "Le das otra imagen a tu carro sin pasar por pintura. Te cotizamos según el tamaño y el acabado que elijas.",
  },
];

// ─── MOTO SERVICES ────────────────────────────────
export const MOTO_SERVICES = [
  {
    id: "lavada-esencial-moto",
    category: "moto",
    name: "Lavada Esencial Moto",
    price: 55000,
    priceDisplay: "$55.000",
    time: "2 horas",
    durationHours: 2,
    description: "Lavado completo exterior con atención a motor, rines, guardabarros y todos los detalles de la moto.",
    why: "Mantener una moto limpia no es vanidad. Es prevenir corrosión y preservar su valor.",
  },
  {
    id: "tratamiento-3en1-manual-moto",
    retired: true, // ya no se ofrece
    category: "moto",
    name: "Tratamiento 3 en 1 Manual",
    price: 300000,
    priceDisplay: "$300.000",
    time: "3-4 horas",
    durationHours: 4,
    description: "Descontaminación, corrección de brillo manual y sellado en toda la carrocería de la moto. Triple intervención en una sola sesión.",
    why: "Devuelve la profundidad de color y protege la pintura de tu moto contra los elementos.",
  },
  {
    id: "tratamiento-3en1-maquina-moto",
    retired: true, // ya no se ofrece
    category: "moto",
    name: "Tratamiento 3 en 1 a Máquina",
    price: 380000,
    priceDisplay: "$380.000",
    time: "4-5 horas",
    durationHours: 5,
    description: "Corrección profesional con pulidora orbital de doble acción aplicada a la carrocería y tanque. Máxima restauración de brillo.",
    why: "Para motos que necesitan corrección severa. Resultados de concurso en tu motocicleta.",
  },
  {
    id: "brillado-tanque-moto",
    category: "moto",
    name: "Brillado de Tanque",
    price: 50000,
    priceDisplay: "$50.000",
    time: "1:30 horas",
    durationHours: 1.5,
    description: "Corrección y brillado del tanque de combustible, removiendo micro-rayones y restaurando el acabado.",
    why: "El tanque es la pieza más visible. Un tanque perfecto transforma la presencia de tu moto.",
  },
  {
    id: "brillado-farolas-moto",
    category: "moto",
    name: "Brillado de Farolas",
    price: 35000,
    priceDisplay: "$35.000",
    time: "30 minutos",
    durationHours: 0.5,
    description: "Pulido profesional de la óptica de la farola para restaurar la transparencia y máxima luminosidad.",
    why: "Seguridad nocturna. Una farola transparente puede ser la diferencia entre ver y no ver.",
  },
  {
    id: "restauracion-farola-moto",
    category: "moto",
    name: "Restauración de Farola",
    price: 65000,
    priceDisplay: "$65.000",
    time: "1 hora",
    durationHours: 1,
    description: "Restauración de la farola opaca o amarilla de la moto para que vuelva a ser transparente.",
    why: "Cuando el brillado ya no alcanza porque la farola está muy opaca.",
  },
  {
    id: "descontaminacion-tuberia",
    category: "moto",
    name: "Descontaminación de Tubería",
    price: 59000,
    priceDisplay: "$59.000",
    time: "30 minutos",
    durationHours: 0.5,
    description: "Limpieza profunda del sistema de escape, remoción de residuos de combustión y restauración del brillo metálico.",
    why: "Tuberías limpias no solo lucen mejor; previenen la acumulación de depósitos corrosivos.",
  },
  {
    id: "porcelanizado-moto",
    category: "moto",
    name: "Porcelanizado",
    price: 0,
    priceDisplay: "Bajo cotización",
    cotizacion: true,
    time: "1-2 días",
    durationHours: 16,
    description: "Acabado terso y brillo radiante adaptado a la carrocería de la moto. Repele el polvo y el agua. Protección de 6 meses a 1 año.",
    why: "Facilita el lavado diario y mantiene el color de tu moto siempre radiante. Ideal para motos de alto valor.",
  },
  {
    id: "recubrimiento-ceramico-moto",
    category: "moto",
    name: "Recubrimiento Cerámico",
    price: 0,
    priceDisplay: "Bajo cotización",
    cotizacion: true,
    time: "2 días",
    durationHours: 16,
    description: "Protección cerámica de alta gama para motos. Dureza superior contra UV, químicos y micro-rayones hasta por 5 años.",
    why: "La inversión definitiva para preservar tu moto. El efecto hidrofóbico hace que el agua y el barro simplemente resbalen.",
  },
];

// Combined for easy access
// ─── COMBOS (oferta solo en la página web) ────────────────────────
// Varios servicios juntos a un precio menor, como los combos del cine. "regular" es la suma por separado.
// time: suma de horas de taller de los servicios incluidos (la agenda reserva ese tiempo).
// Regla del dueño: ningún combo baja más que el Como Nuevo (13 %), en ningún tamaño de vehículo.
const COMBO_DEFS = [
  { id: "combo-brillo", category: "car", name: "Combo Brillo", price: 219000, truckSurcharge: 36000, time: "4-5 horas",
    items: ["lavada-esencial-carro", "brillado-maquina", "descontaminacion-panoramico"],
    tagline: "Lavado, brillo a máquina y panorámico impecable." },
  { id: "combo-como-nuevo", category: "car", name: "Combo Como Nuevo", price: 829000, truckSurcharge: 26000, sevenSurcharge: 51000, time: "2 días",
    items: ["tratamiento-3en1-maquina", "lavado-cojineria", "descontaminacion-vidrios"],
    tagline: "Pintura corregida y sellada, sillas limpias y vidrios sin manchas." },
  { id: "combo-concesionario", category: "car", name: "Combo Concesionario", price: 935000, truckSurcharge: 80000, sevenSurcharge: 120000, time: "3 días",
    items: ["tratamiento-3en1-maquina", "mantenimiento-interior-alfombrado", "restauracion-farolas", "limpieza-motor"],
    tagline: "Por fuera y por dentro, como salió del concesionario." },
  { id: "combo-brillo-moto", category: "moto", name: "Combo Brillo Moto", price: 125000, time: "4 horas",
    items: ["lavada-esencial-moto", "brillado-tanque-moto", "brillado-farolas-moto"],
    tagline: "Lavado completo, tanque brillante y farolas claras." },
  { id: "combo-como-nueva-moto", category: "moto", name: "Combo Como Nueva Moto", price: 175000, time: "4-5 horas",
    items: ["lavada-esencial-moto", "brillado-tanque-moto", "brillado-farolas-moto", "descontaminacion-tuberia"],
    tagline: "Lavado completo, tanque y farolas con brillo, y tubería limpia." },
  { id: "combo-full-moto", category: "moto", name: "Combo Full Moto", price: 199000, time: "5 horas",
    items: ["lavada-esencial-moto", "brillado-tanque-moto", "restauracion-farola-moto", "descontaminacion-tuberia"],
    tagline: "Lavado completo, tanque con brillo, farola restaurada y tubería limpia." },
];
const BASE = [...CAR_SERVICES, ...MOTO_SERVICES];
const COMBO_LIST = COMBO_DEFS.map((c) => {
  const parts = c.items.map((id) => BASE.find((s) => s.id === id)).filter(Boolean);
  const sum = (v) => parts.reduce((t, s) => t + priceOn(s, v), 0);
  const regulars = { car: sum("car"), truck: sum("truck"), seven: sum("seven") };
  const regular = regulars.car;
  return {
    ...c, combo: true, regular, regulars, webOnly: true,
    priceDisplay: "$" + c.price.toLocaleString("es-CO"),
    durationHours: Math.ceil(parts.reduce((t, s) => t + (s.durationHours || 0), 0)),
    description: `${c.tagline} Incluye: ${parts.map((s) => s.name).join(", ")}.`,
    why: (regular > c.price ? "Todo en una sola visita y a menor precio que por separado. " : "Todo en una sola visita. ") + "Oferta solo reservando en la página web.",
  };
});
// Recomendado = el combo con el que más dinero se ahorra (uno para carro y uno para moto)
// (si solo queda un combo, no hay nada que recomendar)
const active = (c) => !c.retired;
const save = (c) => c.regular - c.price;
const rivals = (cat) => COMBO_LIST.filter((c) => active(c) && c.category === cat);
export const COMBOS = COMBO_LIST.filter(active).map((c) => ({ ...c, recommended: rivals(c.category).length > 1 && save(c) === Math.max(...rivals(c.category).map(save)) }));
export const MAX_COMBO_SAVE = Math.max(...COMBOS.map(save));

// SERVICES guarda también lo retirado (retired): las citas ya agendadas necesitan sus horas y su nombre.
// Para mostrar, vender o cotizar se usa siempre OFFER.
export const SERVICES = [...BASE, ...COMBO_LIST.filter((c) => c.retired), ...COMBOS];
export const OFFER = SERVICES.filter(active);

// Lista de precios para los bots: sale del mismo catálogo, así nunca dice un precio distinto al de la página.
const pesos = (n) => "$" + n.toLocaleString("es-CO");
const botPrice = (s) => {
  if (s.id.startsWith("recubrimiento-ceramico")) return "Bajo cotización · protección 5 años";
  if (s.cotizacion) return "Bajo cotización";
  const seven = s.sevenSurcharge ? `7 puestos ${pesos(priceOn(s, "seven"))}` : "";
  const sizes = [s.truckSurcharge ? `camioneta ${pesos(priceOn(s, "truck"))}` : "", seven].filter(Boolean).join(", ");
  return pesos(s.price) + (sizes ? ` (${sizes})` : "") + (/día/.test(s.time) ? ` · ${s.time}` : "");
};
export const BOT_SERVICES = BASE.filter(active).map((s) => ({ name: s.name, price: botPrice(s), vehicle: s.category }));
/** "1:30-2 horas" → "1:30 a 2 horas" */
export const timeLabel = (t) => String(t || "").replace("-", " a ");
// Duraciones para los bots: las mismas de la página.
export const BOT_TIMES = BASE.filter(active).map((s) => `${s.name}: ${timeLabel(s.time)}`).join("\n");

// ─── PICKUP OPTIONS (Fixed pricing logic) ────────────────────────────────
// El cliente trae y recoge = GRATIS
// El cliente trae, nosotros entregamos = $7.000
// Nosotros recogemos y entregamos = $9.000
export const PICKUP_OPTIONS = [
  {
    id: "traer-recoger",
    label: "Traigo y recojo mi vehículo",
    price: 0,
    priceDisplay: "GRATIS",
    description: "Llevas tu vehículo a nuestro centro y lo recoges cuando esté listo.",
    confirmMsg: "llevarás tu vehículo y lo recogerás en nuestras instalaciones"
  },
  {
    id: "traer-entregar",
    label: "Yo lo llevo, ustedes lo entregan",
    price: 7000,
    priceDisplay: "$7.000",
    description: "Tú llevas tu vehículo a nuestro centro y te lo entregamos en tu casa.",
    confirmMsg: "llevarás tu vehículo y nosotros te lo entregaremos en tu domicilio"
  },
  {
    id: "recoger-entregar",
    label: "Recogida y entrega a domicilio",
    price: 9000,
    priceDisplay: "$9.000",
    description: "Recogemos tu vehículo en tu ubicación y te lo devolvemos cuando esté listo.",
    confirmMsg: "recogeremos tu vehículo en tu domicilio y te lo devolveremos allí"
  },
];

// ─── HERO TEXT ────────────────────────────────
export const HERO_LINES = [
  "No es solo un lavado.",
  "Es un protocolo de restauración y custodia.",
  "Diseñado para quienes exigen perfección en cada detalle.",
];

export const FINAL_CTA = {
  line1: "Tu vehículo ya no necesita",
  line2: "un lavado. Necesita un estándar.",
};

// ─── TEAM ────────────────────────────────
export const TEAM = [
  {
    name: "Isabella Montoya",
    role: "Administradora",
    authority: "Gestión operativa y atención al cliente de primer nivel. Isabella garantiza que cada proceso cumpla con los estándares Esteticar.",
    image: "/team-sara.webp",
  },
  {
    name: "Federico Cárdenas",
    role: "Experto Técnico",
    authority: "Maestro en protección cerámica e interiores. Formación continua en las últimas técnicas del sector.",
    image: "/team-federico.webp",
  },
  {
    name: "Jerónimo Quintero",
    role: "Estratega y desarrollador",
    authority: "Diseñador de la experiencia Esteticar. Responsable de elevar el estándar del detailing en Manizales.",
    image: "/team-jeronimo.webp",
  },
];

// ─── PROTOCOLS ────────────────────────────────
export const PROTOCOLS = [
  {
    id: "identidad-blindada",
    title: "Identidad Blindada",
    subtitle: "QR VALIDATION SYSTEM",
    description: "Cada vehículo recibe una identidad digital única al ingresar. Escaneo perimetral, registro fotográfico 360° y etiqueta de custodia inteligente.",
    details: [
      "Código QR único generado por vehículo",
      "Registro fotográfico en alta resolución",
      "Sistema de trazabilidad en tiempo real",
      "Vinculación digital propietario-vehículo",
    ],
  },
  {
    id: "protocolo-5m",
    title: "Protocolo 5M",
    subtitle: "GARANTÍA LEGAL",
    description: "Tu vehículo está protegido por nuestro sistema de garantía premium de hasta $5.000.000 COP durante toda su permanencia.",
    details: [
      "Póliza de responsabilidad civil activa",
      "Cobertura de hasta $5.000.000 COP",
      "Certificado digital de garantía",
      "Protección integral mientras esté en custodia",
    ],
  },
  {
    id: "transparencia-total",
    title: "Transparencia Total",
    subtitle: "MONITOREO EN TIEMPO REAL",
    description: "Sistema de vigilancia HD 24/7 con acceso remoto. Sabrás exactamente qué está pasando con tu vehículo en todo momento.",
    details: [
      "Cámaras HD de alta definición",
      "Acceso remoto vía WhatsApp",
      "Alertas de estado en tiempo real",
      "Zona de custodia climatizada",
    ],
  },
  {
    id: "salon-vip",
    title: "Salón VIP",
    subtitle: "EXPERIENCIA DE ESPERA",
    description: "Un espacio diseñado para quienes valoran su tiempo. Café premium, TV, biblioteca y ambiente de lounge exclusivo.",
    details: [
      "Café de especialidad gratuito",
      "Pantalla 4K con streaming",
      "Biblioteca y revistas premium",
      "WiFi de alta velocidad",
    ],
  },
];

// ─── TRANSFORMATIONS (BEFORE/AFTER) — Highest ticket services ────────────────
export const TRANSFORMATIONS = [
  {
    before: "/antes-1.webp",
    after: "/despues-1.webp",
    treatment: "Recubrimiento Cerámico",
    label: "BMW X7 — Recubrimiento Cerámico",
    tag: "RECUBRIMIENTO CERÁMICO",
    price: "Bajo cotización",
    desc: "Sellado cerámico de alta resistencia que forma una capa de protección dura sobre la pintura. Brillo de espejo duradero, repelente al agua y resistente a rayones menores.",
    process: [
      "Prelavado con espuma activa para disolver contaminantes adheridos",
      "Descontaminación férrica y lavado de arcilla en toda la superficie",
      "Corrección de pintura en 3 pasos con pulidora orbital DA",
      "Sellado cerámico con protección UV de larga duración",
    ],
  },
  {
    before: "/motos/sucia.webp",
    after: "/motos/limpia.webp",
    treatment: "Porcelanizado",
    label: "Motocicletas — Porcelanizado",
    tag: "PORCELANIZADO DE MOTO",
    price: "Bajo cotización",
    desc: "Tratamiento porcelanizado que devuelve y potencia el brillo original de la moto. Protección contra la oxidación, suciedad y rayos UV con acabado de exhibición.",
    process: [
      "Lavado profundo con énfasis en motor, cadena y guardabarros",
      "Descontaminación y restauración del brillo en el sistema de escape",
      "Corrección de micro-rayones y brillado en el tanque de combustible",
      "Aplicación de porcelanizado para sellado y protección duradera",
    ],
  },
  {
    before: "/antes-3.webp",
    after: "/despues-3.webp",
    treatment: "Tratamiento 3 en 1 a Máquina",
    label: "Camaro ZL1 — Tratamiento 3 en 1 a Máquina",
    tag: "TRATAMIENTO 3 EN 1 A MÁQUINA",
    price: "$420.000",
    desc: "Corrección profesional con pulidora orbital de doble acción en 3 pasos. De una pintura opaca con swirl marks a un acabado de showroom con brillo de espejo.",
    process: [
      "Prelavado y descontaminación completa de la superficie",
      "Corrección de pintura en 3 pasos con pulidora orbital DA",
      "Eliminación de swirl marks, micro-rayones y manchas de agua",
      "Sellado protector final para conservar el brillo conseguido",
    ],
  },
];

// Note: MAX_BAYS, WORK_HOURS, WORK_DAYS already exported above (lines 32-34)

// ─── WHATSAPP MESSAGE GENERATOR ────────────────────
export const generateWhatsAppMessage = (services, vehicleType, pickup) => {
  const servicesList = services.map(s => `• ${s.name} — ${s.priceDisplay}`).join('%0A');
  const total = services.reduce((sum, s) => sum + s.price, 0) + (pickup?.price || 0);
  return `Hola Esteticar, quiero reservar una cita para mi ${vehicleType === 'car' ? 'Carro' : 'Moto'}.%0A%0A*Servicios:*%0A${servicesList}%0A%0A*Entrega:* ${pickup?.label || 'No especificada'}%0A*Total estimado:* $${total.toLocaleString('es-CO')} COP%0A%0AQué fechas tienen disponibles?`;
};

// ─── VERIFICATION CODE GENERATOR ────────────────────
export const generateVerificationCode = (clientName) => {
  const base = clientName.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(" ")[0];
  const year = new Date().getFullYear();
  const seq = Math.floor(Math.random() * 999) + 1;
  return `${base}${year}-${seq}`;
};

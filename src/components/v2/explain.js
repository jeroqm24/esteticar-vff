// "Explicado fácil": cada servicio contado como lo diría el técnico, en frases cortas (se leen de un vistazo).
// Solo datos que ya publicamos en el catálogo (sin cifras inventadas).
//   simple: qué es, en una frase corta
//   para:   "Es para ti si…" (3 frases cortas)
//   notas:  "Lo que vas a notar" (3 frases cortas)
//   dura:   cuánto dura la protección (solo si el catálogo lo dice)

const ceramic = (v) => ({
  simple: `Una capa dura que protege la pintura de ${v} por años.`,
  para: [v === "tu moto" ? "Tu moto es nueva" : "Tu carro es nuevo", "Duerme al sol o al agua", "Lo quieres como nuevo por años"],
  notas: ["Brillo profundo", "El agua y el polvo resbalan", "Lavar es más fácil"],
  dura: "Hasta 5 años",
});
const porcelain = (v) => ({
  simple: `Más brillo y protección para la pintura de ${v} por meses.`,
  para: ["Quieres brillo que dure", "Lavas seguido", "Aún no quieres el cerámico"],
  notas: ["Pintura tersa y brillante", "El polvo se pega menos", "Lavados más rápidos"],
  dura: "6 meses a 1 año",
});
const manual3 = (v) => ({
  simple: `Limpiamos, brillamos a mano y sellamos la pintura de ${v}.`,
  para: ["La pintura se ve opaca", "Tiene rayones muy finos", "Quieres renovarla sin máquina"],
  notas: ["Pintura lisa al tacto", "Más brillo", "Protegida por semanas"],
});
const machine3 = (v) => ({
  simple: `Quitamos micro-rayones con máquina y sellamos la pintura de ${v}.`,
  para: ["Al sol se ven rayitas", "La pintura perdió brillo", v === "tu moto" ? "La quieres como nueva" : "Lo quieres como nuevo"],
  notas: ["Menos rayones a la vista", "Brillo tipo espejo", "Pintura sellada"],
});

export const EXPLAIN = {
  "lavada-esencial-carro": {
    simple: "Lavado por fuera que cuida la pintura, con rines incluidos.",
    para: ["Tu carro está sucio", "No tienes tiempo", "Lo quieres listo hoy"],
    notas: ["Sin marcas de agua", "Rines limpios", "Listo el mismo día"],
  },
  "tratamiento-3en1-manual": manual3("tu carro"),
  "tratamiento-3en1-maquina": machine3("tu carro"),
  "brillado-maquina": {
    simple: "Pulimos la pintura con máquina para un brillo tipo espejo.",
    para: ["Tu carro se ve apagado", "Tienes una salida especial", "Quieres brillo rápido"],
    notas: ["Reflejo tipo espejo", "Color más vivo", "Listo en 2 horas o menos"],
  },
  "brillado-mano": {
    simple: "Brillamos la pintura a mano para devolverle vida al color.",
    para: ["Tu carro se ve apagado", "Lo prefieres sin máquina", "Quieres algo económico"],
    notas: ["Más brillo", "Color más vivo", "Listo el mismo día"],
  },
  "desmanchado": {
    simple: "Quitamos las manchas que el lavado normal no saca.",
    para: ["Lo lavas y la mancha sigue", "Quieres venderlo", "Quieres verlo parejo"],
    notas: ["Menos manchas", "Se ve más limpio", "Listo el mismo día"],
  },
  "descontaminacion-panoramico": {
    simple: "Dejamos el vidrio de adelante transparente y sin manchas.",
    para: ["Hay manchas de agua", "De noche ves borroso", "Las plumillas dejan rayas"],
    notas: ["Vidrio transparente", "Mejor visibilidad", "Menos reflejos"],
  },
  "mantenimiento-plasticos": {
    simple: "Limpiamos y cuidamos los plásticos de adentro.",
    para: ["El tablero tiene polvo", "Los plásticos se ven opacos", "Quieres un interior cuidado"],
    notas: ["Tablero limpio", "Puertas y consola limpias", "Listo el mismo día"],
  },
  "mantenimiento-interior-cojineria": {
    simple: "Sillas, techo y puertas limpios por dentro, y lavado por fuera.",
    para: ["Hay manchas o mal olor", "Llevas niños o mascotas", "Compraste un carro usado"],
    notas: ["Sillas y techo limpios", "Olor a limpio", "Limpio dentro y fuera"],
  },
  "mantenimiento-interior-alfombrado": {
    simple: "La limpieza interior más completa, hasta debajo del alfombrado.",
    para: ["Hay un olor que no se va", "Hay barro bajo los tapetes", "Lo quieres como el primer día"],
    notas: ["Piso limpio a fondo", "Sillas y techo limpios", "Olor a limpio"],
  },
  "lavado-chasis": {
    simple: "Le quitamos el barro y la grasa a la parte de abajo.",
    para: ["Andas por destapada", "Hace mucho no se limpia", "Vas a venderlo"],
    notas: ["Chasis sin barro", "Fugas más fáciles de ver", "Menos riesgo de óxido"],
  },
  "lavado-techo": {
    simple: "Limpiamos la tela del techo por dentro.",
    para: ["El techo tiene manchas", "Alguien fuma en el carro", "Quieres un interior más claro"],
    notas: ["Techo parejo", "Menos manchas", "Mejor olor"],
  },
  "lavado-cojineria": {
    simple: "Lavamos las sillas con máquina que saca la mugre de adentro.",
    para: ["Se regó algo", "Las sillas tienen manchas", "La tela guarda olor"],
    notas: ["Color de antes", "Menos manchas", "Olor neutro"],
  },
  "descontaminacion-vidrios": {
    simple: "Quitamos de los vidrios las manchas que el lavado no saca.",
    para: ["Hay manchas de agua", "De noche ves borroso", "Las plumillas dejan rayas"],
    notas: ["Vidrios transparentes", "Mejor visibilidad", "Menos reflejos"],
  },
  "restauracion-farolas": {
    simple: "Farolas amarillas otra vez transparentes y selladas.",
    para: ["Las farolas están amarillas", "De noche alumbran poco", "Quieres el carro más nuevo"],
    notas: ["Farolas transparentes", "Más luz en la vía", "Sellado contra el sol"],
  },
  "limpieza-motor": {
    simple: "Motor limpio, con sensores y conexiones protegidos.",
    para: ["Tiene grasa o polvo", "Vas a vender el carro", "Quieres ver fugas fácil"],
    notas: ["Motor presentable", "Conexiones protegidas", "Fugas fáciles de ver"],
  },
  "porcelanizado": porcelain("tu carro"),
  "recubrimiento-ceramico": ceramic("tu carro"),
  "wrap": {
    simple: "Forramos tu carro con vinilo del color que elijas.",
    para: ["Quieres otro color", "No quieres pintarlo", "Buscas un carro diferente"],
    notas: ["Color nuevo", "Tu pintura queda debajo", "Listo en 1 semana aprox."],
  },

  "lavada-esencial-moto": {
    simple: "Lavamos tu moto completa: motor, rines y cada rincón.",
    para: ["Tiene barro o grasa", "La usas a diario", "No quieres lavarla tú"],
    notas: ["Limpia de punta a punta", "Rines y motor sin mugre", "Lista el mismo día"],
  },
  "tratamiento-3en1-manual-moto": manual3("tu moto"),
  "tratamiento-3en1-maquina-moto": machine3("tu moto"),
  "brillado-tanque-moto": {
    simple: "Corregimos y brillamos el tanque de tu moto.",
    para: ["El tanque tiene rayones", "Se ve opaco", "Quieres un cambio rápido"],
    notas: ["Tanque brillante", "Menos rayones", "Listo en hora y media"],
  },
  "brillado-farolas-moto": {
    simple: "Tu farola otra vez transparente para que alumbre mejor.",
    para: ["La farola está opaca", "De noche ves poco", "Quieres la moto más nueva"],
    notas: ["Farola transparente", "Más luz de noche", "Lista en 30 minutos"],
  },
  "restauracion-farola-moto": {
    simple: "Recuperamos la farola opaca o amarilla de tu moto.",
    para: ["La farola está amarilla", "De noche alumbra poco", "El brillado ya no alcanza"],
    notas: ["Farola transparente", "Más luz de noche", "Lista el mismo día"],
  },
  "descontaminacion-tuberia": {
    simple: "Limpiamos el exhosto y le devolvemos el brillo al metal.",
    para: ["El exhosto está manchado", "Tiene residuos negros", "Quieres que brille"],
    notas: ["Metal brillante", "Sin residuos", "Moto más presentable"],
  },
  "porcelanizado-moto": porcelain("tu moto"),
  "recubrimiento-ceramico-moto": ceramic("tu moto"),
};

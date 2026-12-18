// "Explicado fácil": cada servicio contado como lo diría el técnico en el taller.
// Solo datos que ya publicamos en el catálogo (sin cifras inventadas).
//   simple: qué es, en una frase
//   para:   "Es para ti si…"
//   notas:  "Lo que vas a notar"
//   dura:   cuánto dura la protección (solo si el catálogo lo dice)

const ceramic = (v) => ({
  simple: `Una capa de protección dura sobre la pintura de ${v} que la cuida del sol, la lluvia y los químicos hasta por 5 años, con brillo profundo.`,
  para: [`${v === "tu moto" ? "Tu moto es nueva" : "Tu carro es nuevo"} o la pintura está en buen estado`, "Lo dejas al sol o a la intemperie", "Quieres que se vea recién comprado por años"],
  notas: ["Brillo profundo y color más vivo", "El agua y el polvo resbalan", "Lavar es mucho más fácil"],
  dura: "Hasta 5 años",
});
const porcelain = (v) => ({
  simple: `Una capa que le da brillo a la pintura de ${v} y hace que el polvo y el agua se peguen menos, por 6 meses a 1 año.`,
  para: ["Quieres más brillo y que dure meses", "Lavas seguido y quieres que sea más rápido", "Quieres proteger la pintura sin llegar al cerámico"],
  notas: ["Pintura tersa y brillante", "El agua escurre y el polvo se pega menos", "Lavados más rápidos"],
  dura: "6 meses a 1 año",
});
const manual3 = (v) => ({
  simple: `Tres trabajos en una sola visita: quitamos la suciedad pegada de la pintura de ${v}, le devolvemos el brillo a mano y la dejamos sellada.`,
  para: ["La pintura se ve opaca o sin vida", "Tiene rayones muy finos", "Quieres renovarla sin un trabajo tan intensivo como el de máquina"],
  notas: ["Pintura más lisa al tacto", "Más brillo y profundidad en el color", "Una capa que la protege por semanas"],
});
const machine3 = (v, parts) => ({
  simple: `La corrección más completa: descontaminamos ${parts}, la pulimos con máquina para quitar micro-rayones y la sellamos.`,
  para: ["Al sol se ven micro-rayones o marcas en forma de telaraña", "La pintura perdió el brillo", `Quieres que ${v} luzca como nuevo`.replace("tu moto luzca como nuevo", "tu moto luzca como nueva")],
  notas: ["Muchos menos micro-rayones a la vista", "Brillo profundo, tipo espejo", "Pintura sellada y protegida"],
});

export const EXPLAIN = {
  "lavada-esencial-carro": {
    simple: "Lavamos tu carro por fuera con el método de dos baldes, que cuida la pintura, lo secamos con microfibra y limpiamos los rines.",
    para: ["Tu carro está sucio y no tienes tiempo de llevarlo", "Quieres un lavado que cuide la pintura", "Lo quieres listo para el fin de semana"],
    notas: ["Pintura limpia y sin marcas de agua", "Rines limpios", "Listo el mismo día"],
  },
  "tratamiento-3en1-manual": manual3("tu carro"),
  "tratamiento-3en1-maquina": machine3("tu carro", "la pintura"),
  "brillado-maquina": {
    simple: "Pulimos la pintura con máquina para sacarle un brillo tipo espejo en pocas horas.",
    para: ["Tu carro está bien cuidado pero se ve apagado", "Tienes un evento o una salida especial", "Quieres brillo sin un tratamiento largo"],
    notas: ["Reflejo tipo espejo", "Color más vivo", "Listo en 2 a 3 horas"],
  },
  "mantenimiento-interior-cojineria": {
    simple: "Lavamos a fondo las sillas y el techo, limpiamos y aspiramos las puertas por dentro y, además, lo lavamos por fuera.",
    para: ["Las sillas tienen manchas o mal olor", "Llevas niños o mascotas", "Compraste un carro usado y quieres empezar de cero"],
    notas: ["Sillas y techo limpios", "Interior con olor a limpio", "Carro limpio por dentro y por fuera"],
  },
  "mantenimiento-interior-alfombrado": {
    simple: "La limpieza interior más completa: desmontamos el alfombrado para lavar lo que normalmente no se ve, además de sillas, techo y puertas.",
    para: ["Se derramó algo y el olor no se va", "Hay barro o humedad debajo de los tapetes", "Quieres el interior como el primer día"],
    notas: ["Piso limpio hasta debajo del alfombrado", "Sillas y techo limpios", "Interior con olor a limpio"],
  },
  "lavado-chasis": {
    simple: "Lavamos la parte de abajo del carro para quitarle el barro, la grasa y la mugre de la carretera.",
    para: ["Andas por carretera destapada o vas a finca", "Hace mucho no se limpia por debajo", "Vas a venderlo o a hacerle revisión"],
    notas: ["Chasis sin barro ni grasa", "Más fácil ver fugas o daños", "Menos mugre que favorezca el óxido"],
  },
  "lavado-techo": {
    simple: "Limpiamos la tela del techo por dentro para quitar manchas y dejarla pareja.",
    para: ["El techo tiene manchas o se ve amarillento", "Alguien fuma o fumaba en el carro", "Quieres un interior más claro y limpio"],
    notas: ["Techo más claro y parejo", "Menos manchas", "Mejor olor dentro del carro"],
  },
  "lavado-cojineria": {
    simple: "Lavamos las sillas a fondo con una máquina extractora que saca la mugre de adentro de la tela, no solo la de encima.",
    para: ["Se regó café, comida o algo más", "Las sillas se ven opacas o con manchas", "Hay olor guardado en la tela"],
    notas: ["Sillas con su color de antes", "Menos manchas", "Olor neutro"],
  },
  "descontaminacion-vidrios": {
    simple: "Quitamos de los vidrios la cal, los puntos de óxido y la suciedad pegada que un lavado normal no saca.",
    para: ["Ves manchas de agua que no salen", "De noche las luces se ven borrosas en el panorámico", "Las plumillas dejan rayas"],
    notas: ["Vidrios transparentes de verdad", "Mejor visibilidad con lluvia y de noche", "Menos reflejos"],
  },
  "restauracion-farolas": {
    simple: "Pulimos las farolas opacas o amarillas y las sellamos contra el sol para que vuelvan a ser transparentes.",
    para: ["Las farolas están amarillas u opacas", "De noche sientes que alumbran poco", "Quieres que el carro se vea más nuevo"],
    notas: ["Farolas transparentes", "Más luz en la vía", "Sellado contra el sol"],
  },
  "limpieza-motor": {
    simple: "Limpiamos el motor con cuidado: primero tapamos sensores y conexiones, después quitamos el polvo y la grasa.",
    para: ["El motor tiene grasa o polvo acumulado", "Vas a vender el carro", "Quieres ver más fácil cualquier fuga"],
    notas: ["Motor limpio y presentable", "Conexiones protegidas durante el lavado", "Más fácil detectar fugas"],
  },
  "porcelanizado": porcelain("tu carro"),
  "recubrimiento-ceramico": ceramic("tu carro"),

  "lavada-esencial-moto": {
    simple: "Lavamos tu moto completa y con detalle: motor, rines, guardabarros y cada rincón.",
    para: ["Tu moto tiene barro o grasa", "La usas todos los días", "Quieres que luzca bien sin hacerlo tú"],
    notas: ["Moto limpia de punta a punta", "Rines y motor sin mugre", "Lista el mismo día"],
  },
  "tratamiento-3en1-manual-moto": manual3("tu moto"),
  "tratamiento-3en1-maquina-moto": machine3("tu moto", "la carrocería y el tanque"),
  "brillado-tanque-moto": {
    simple: "Corregimos y brillamos el tanque, la pieza que más se ve de tu moto.",
    para: ["El tanque tiene rayones finos por roce", "Se ve opaco", "Quieres un cambio rápido"],
    notas: ["Tanque brillante", "Menos rayones a la vista", "Listo en 1 a 2 horas"],
  },
  "brillado-farolas-moto": {
    simple: "Pulimos la farola de tu moto para que vuelva a ser transparente y alumbre mejor.",
    para: ["La farola está opaca o amarilla", "De noche ves poco", "Quieres que la moto se vea más nueva"],
    notas: ["Farola transparente", "Más luz de noche", "Lista en 1 hora"],
  },
  "descontaminacion-tuberia": {
    simple: "Limpiamos a fondo el exhosto, le quitamos los residuos pegados y le devolvemos el brillo al metal.",
    para: ["El exhosto está manchado u opaco", "Tiene residuos negros pegados", "Quieres que el metal brille"],
    notas: ["Metal brillante", "Sin residuos pegados", "Moto más presentable"],
  },
  "porcelanizado-moto": porcelain("tu moto"),
  "recubrimiento-ceramico-moto": ceramic("tu moto"),
};

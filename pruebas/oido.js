/**
 * pruebas/oido.js — lo que entiende el entrenador que escucha.
 *
 * Cada orden se prueba con varias formas de decirla, como la dice la gente
 * de verdad, y con el momento de la sesión en que se dice. Lo más
 * importante: que «me duele» se entienda siempre, aunque venga mezclado
 * con otra cosa, y que una frase cualquiera no dispare una orden.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const entorno = { window: {}, navigator: { language: "es-CR" }, console, setTimeout };
vm.createContext(entorno);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../public/oido.js"), "utf8"), entorno);
const O = entorno.window.Oido;

let ok = 0, mal = 0;
const prueba = (n, f) => {
    try { f(); console.log("  ok   " + n); ok++; }
    catch (e) { console.log("  MAL  " + n + "\n       " + e.message); mal++; }
};
const accion = (t, ctx = {}) => { const r = O.interpretar(t, ctx); return r ? r.accion : null; };
const todas = (frases, esperada, ctx = {}) => {
    for (const f of frases) {
        const a = accion(f, ctx);
        if (a !== esperada) throw new Error(`«${f}» dio ${a}, esperaba ${esperada}`);
    }
};

const TRABAJANDO = { fase: "trabajando" };
const DESCANSANDO = { fase: "descansando" };
const LISTO = { fase: "listo" };

console.log("\nSEGURIDAD");

prueba("«me duele» se entiende de muchas formas", () => {
    todas(["me duele", "Me duele el hombro", "siento dolor en la rodilla", "me jalé un músculo",
           "tengo un calambre", "me lastimé", "ay me duele"], "dolor", TRABAJANDO);
});

prueba("el dolor gana aunque venga con otra orden", () => {
    todas(["me duele, ya no puedo más", "ya terminé pero me duele", "mae me duele, saltalo"], "dolor", TRABAJANDO);
});

console.log("\nDURANTE LA SERIE");

prueba("terminar la serie", () => {
    todas(["ya terminé", "terminé", "ya estuvo", "listo ya", "hecho", "ya lo hice", "Mae, ya terminé"], "terminar_serie", TRABAJANDO);
});

prueba("«listo» con la serie en curso es terminar, no empezar", () => {
    todas(["listo", "lista"], "terminar_serie", TRABAJANDO);
    todas(["listo"], "empezar", LISTO);
});

prueba("no puedo más", () => {
    todas(["no puedo más", "ya no puedo", "ya no aguanto", "estoy reventado", "estoy muerto",
           "me rindo", "no pude", "llegué al fallo"], "no_puedo", TRABAJANDO);
});

prueba("detenerse", () => {
    todas(["detente", "para", "pare", "alto", "stop", "pausa", "para ya"], "detener", TRABAJANDO);
});

prueba("«espera» con la serie en curso es detenerse", () => {
    todas(["espera", "espérese", "un momento"], "detener", TRABAJANDO);
});

console.log("\nEN EL DESCANSO");

prueba("pedir más tiempo, como se dice acá", () => {
    todas(["deme un chance", "dame chance", "un toque más", "deme un toquecito", "un momentito más",
           "dame un minuto", "más tiempo", "todavía no", "espérese"], "mas_tiempo", DESCANSANDO);
});

prueba("arrancar", () => {
    todas(["vamos", "dale", "dele", "listo", "estoy listo", "empecemos", "arranco", "a darle", "de una"], "empezar", DESCANSANDO);
});

prueba("cuánto falta", () => {
    todas(["cuánto falta", "cuánto me queda", "cuántas series me faltan"], "cuanto_falta", DESCANSANDO);
});

console.log("\nPESO, EJERCICIO Y SESIÓN");

prueba("bajar el peso", () => {
    todas(["menos peso", "bájale el peso", "bájele el peso", "está muy pesado", "muy duro"], "menos_peso", LISTO);
});

prueba("subir el peso", () => {
    todas(["más peso", "súbele el peso", "súbale el peso", "está muy liviano", "muy fácil"], "mas_peso", LISTO);
});

prueba("saltar el ejercicio", () => {
    todas(["saltalo", "saltar", "siguiente ejercicio", "otro ejercicio", "no quiero hacer este"], "saltar", LISTO);
});

prueba("terminar la sesión", () => {
    todas(["terminé por hoy", "ya no más por hoy", "terminemos la sesión", "hasta aquí llego", "ya me voy"], "terminar_sesion", LISTO);
});

prueba("repetir y callar", () => {
    todas(["repetime", "qué sigue", "qué toca", "otra vez"], "repetir", LISTO);
    todas(["silencio", "cállate"], "silencio", LISTO);
    todas(["deja de escuchar", "apaga el micrófono"], "dejar_escuchar", LISTO);
});

console.log("\nPREGUNTAS DEL ENTRENADOR");

prueba("cuando pregunta, entiende sí y no", () => {
    todas(["sí", "claro", "dale", "sí por favor", "de una"], "si", { esperando: "confirmar_fin" });
    todas(["no", "mejor no", "todavía no", "nel"], "no", { esperando: "confirmar_saltar" });
});

prueba("cuando pregunta las repeticiones, entiende el número", () => {
    const r1 = O.interpretar("ocho", { esperando: "reps", fase: "trabajando" });
    if (!r1 || r1.accion !== "reps" || r1.valor !== 8) throw new Error(JSON.stringify(r1));
    const r2 = O.interpretar("hice 12", { esperando: "reps" });
    if (r2.valor !== 12) throw new Error(JSON.stringify(r2));
    const r3 = O.interpretar("fueron diez", {});
    if (!r3 || r3.valor !== 10) throw new Error("sin pregunta también: " + JSON.stringify(r3));
});

prueba("los números en palabras hasta treinta", () => {
    const casos = { "cinco": 5, "quince": 15, "veinte": 20, "veinticinco": 25, "treinta": 30, "8": 8 };
    for (const [t, n] of Object.entries(casos)) if (O.numeroEn(t) !== n) throw new Error(`${t} dio ${O.numeroEn(t)}`);
});

console.log("\nLO QUE NO ES UNA ORDEN");

prueba("una conversación cualquiera no dispara nada", () => {
    for (const f of ["qué calor hace hoy", "mañana tengo que trabajar", "pásame la toalla", "", "hola"]) {
        const a = accion(f, TRABAJANDO);
        if (a !== null) throw new Error(`«${f}» disparó ${a}`);
    }
});

prueba("«para» dentro de una frase no es detenerse", () => {
    const a = accion("esto es para mañana", TRABAJANDO);
    if (a === "detener") throw new Error("se detuvo con una preposición");
});

console.log("\nPESO");

prueba("el paso del peso depende del equipo", () => {
    if (O.pasoDePeso("barra", 60) !== 2.5) throw new Error("barra");
    if (O.pasoDePeso("mancuernas", 10) !== 1) throw new Error("mancuerna liviana");
    if (O.pasoDePeso("mancuernas", 20) !== 2) throw new Error("mancuerna pesada");
});

console.log(`\n  ${ok} bien · ${mal} mal\n`);
process.exit(mal > 0 ? 1 : 0);

/**
 * pruebas/limitador.js — el tope de intentos.
 *
 * Con un reloj de mentira, para comprobar en milisegundos lo que en la
 * realidad tarda quince minutos: que bloquee al pasarse, que libere al
 * vencer la ventana y que una clave no afecte a otra.
 */
const { Limitador, esperaLegible } = require("../lib/limitador");

let ok = 0, mal = 0;
const prueba = (n, f) => {
    try { f(); console.log("  ok   " + n); ok++; }
    catch (e) { console.log("  MAL  " + n + "\n       " + e.message); mal++; }
};
const igual = (a, b, m) => { if (a !== b) throw new Error(`${m || ""} esperaba ${b}, llegó ${a}`); };
const cierto = (c, m) => { if (!c) throw new Error(m || "debería ser cierto"); };

let t = 0;
const reloj = () => t;
const MIN = 60000;

console.log("\nLÍMITE DE INTENTOS");

prueba("deja intentar hasta el máximo", () => {
    t = 0;
    const l = new Limitador({ maximo: 3, ventanaMs: 15 * MIN, ahora: reloj });
    for (let i = 0; i < 3; i++) { cierto(l.consultar("ana").permitido, `intento ${i + 1}`); l.anotar("ana"); }
});

prueba("al pasarse, bloquea y dice cuánto falta", () => {
    t = 0;
    const l = new Limitador({ maximo: 3, ventanaMs: 15 * MIN, ahora: reloj });
    for (let i = 0; i < 3; i++) l.anotar("ana");
    t = 2 * MIN;
    const r = l.consultar("ana");
    igual(r.permitido, false);
    cierto(r.esperaMs > 12 * MIN && r.esperaMs <= 13 * MIN, `espera ${r.esperaMs}`);
});

prueba("al vencer la ventana vuelve a dejar", () => {
    t = 0;
    const l = new Limitador({ maximo: 2, ventanaMs: 15 * MIN, ahora: reloj });
    l.anotar("ana"); l.anotar("ana");
    t = 15 * MIN + 1;
    igual(l.consultar("ana").permitido, true);
});

prueba("una cuenta bloqueada no bloquea a otra", () => {
    t = 0;
    const l = new Limitador({ maximo: 1, ventanaMs: MIN, ahora: reloj });
    l.anotar("ana");
    igual(l.consultar("ana").permitido, false);
    igual(l.consultar("beto").permitido, true);
});

prueba("olvidar libera la cuenta (al entrar bien)", () => {
    t = 0;
    const l = new Limitador({ maximo: 2, ventanaMs: MIN, ahora: reloj });
    l.anotar("ana"); l.anotar("ana");
    l.olvidar("ana");
    igual(l.consultar("ana").permitido, true);
});

prueba("la limpieza borra lo vencido", () => {
    t = 0;
    const l = new Limitador({ maximo: 5, ventanaMs: MIN, ahora: reloj });
    l.anotar("a"); l.anotar("b");
    t = 2 * MIN;
    l.limpiar();
    igual(l.marcas.size, 0);
});

prueba("la espera se dice en palabras", () => {
    igual(esperaLegible(30000), "en unos segundos");
    igual(esperaLegible(60000), "en un minuto");
    igual(esperaLegible(13 * MIN), "en 13 minutos");
    igual(esperaLegible(60 * MIN), "en una hora");
    igual(esperaLegible(125 * MIN), "en 2 horas");
});

console.log(`\n  ${ok} bien · ${mal} mal\n`);
process.exit(mal > 0 ? 1 : 0);

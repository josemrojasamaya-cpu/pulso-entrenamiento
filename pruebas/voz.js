/**
 * pruebas/voz.js — lo que dice el entrenador por voz.
 *
 * Se carga public/voz.js en un entorno simulado, sin navegador. Lo que se
 * prueba es el texto: que el peso se diga como lo diría una persona
 * ("52 y medio", no "52 punto 5"), que los rangos se entiendan y que una
 * serie por tiempo no hable de repeticiones.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const dichas = [];
const entorno = {
    window: {},
    localStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); } },
    console
};
entorno.window.speechSynthesis = {
    getVoices: () => [{ lang: "es-ES" }, { lang: "es-MX" }],
    addEventListener() {}, cancel() {}, speak(u) { dichas.push(u.text); entorno.ultimaLengua = u.lang; }
};
entorno.window.SpeechSynthesisUtterance = function (t) { this.text = t; };
entorno.speechSynthesis = entorno.window.speechSynthesis;
entorno.SpeechSynthesisUtterance = entorno.window.SpeechSynthesisUtterance;
vm.createContext(entorno);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../public/voz.js"), "utf8"), entorno);
const Voz = entorno.window.Voz;

let ok = 0, mal = 0;
const prueba = (n, f) => {
    try { f(); console.log("  ok   " + n); ok++; }
    catch (e) { console.log("  MAL  " + n + "\n       " + e.message); mal++; }
};
const igual = (a, b, m) => { if (a !== b) throw new Error(`${m || ""} esperaba «${b}», llegó «${a}»`); };
const cierto = (c, m) => { if (!c) throw new Error(m || "debería ser cierto"); };

console.log("\nENTRENADOR POR VOZ");

prueba("el medio kilo se dice como lo diría una persona", () => {
    igual(Voz.kilos(52.5), "52 y medio");
    igual(Voz.kilos(20), "20");
    igual(Voz.kilos(0), "");
});

prueba("un rango de repeticiones se entiende dicho", () => {
    igual(Voz.repeticiones("8-12"), "de 8 a 12");
    igual(Voz.repeticiones(10), "10");
});

prueba("la serie dice cuántas repeticiones y con cuánto peso", () => {
    const f = Voz.fraseSerie({ nombre: "Press de banca", series: 4, repeticiones: "8", peso_sugerido: 52.5 }, 2);
    igual(f, "Serie 2 de 4. 8 repeticiones con 52 y medio kilos.");
});

prueba("un ejercicio nuevo se presenta con su nombre y su lugar", () => {
    const f = Voz.fraseSerie({ nombre: "Sentadilla", series: 3, repeticiones: "10", peso_sugerido: 60 }, 1,
                             { conNombre: true, posicion: { actual: 3, total: 6 } });
    cierto(f.startsWith("Ejercicio 3 de 6: Sentadilla."), f);
});

prueba("sin peso no habla de kilos", () => {
    const f = Voz.fraseSerie({ nombre: "Flexiones", series: 3, repeticiones: "12", peso_sugerido: 0 }, 1);
    cierto(!/kilos/.test(f), f);
});

prueba("una serie por tiempo no habla de repeticiones", () => {
    const f = Voz.fraseSerie({ nombre: "Plancha", series: 3, repeticiones: "30", medida: "segundos" }, 1);
    igual(f, "Serie 1 de 3. 30 segundos.");
});

prueba("prefiere una voz latinoamericana antes que la de España", () => {
    Voz.decir("Hola");
    igual(dichas[dichas.length - 1], "Hola");
    igual(entorno.ultimaLengua, "es-MX", "voz elegida:");
});

prueba("apagada, no dice nada", () => {
    Voz.alternar();                 // queda apagada
    const antes = dichas.length;
    Voz.decir("No tendría que sonar");
    igual(dichas.length, antes);
    Voz.alternar();                 // se vuelve a encender
});

console.log(`\n  ${ok} bien · ${mal} mal\n`);
process.exit(mal > 0 ? 1 : 0);

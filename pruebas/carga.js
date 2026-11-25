/**
 * pruebas/carga.js — semáforo de lesión y «¿Cómo amaneciste?».
 *
 * Lo que importa: que el semáforo no invente colores sin historia, que
 * detecte una subida brusca, y que ante el chequeo y el semáforo juntos
 * mande el más severo.
 */
const C = require("../lib/carga");

let ok = 0, mal = 0;
const prueba = (n, f) => {
    try { f(); console.log("  ok   " + n); ok++; }
    catch (e) { console.log("  MAL  " + n + "\n       " + e.message); mal++; }
};
const igual = (a, b, m) => { if (a !== b) throw new Error(`${m || ""} esperaba ${b}, llegó ${a}`); };
const cierto = (c, m) => { if (!c) throw new Error(m || "debería ser cierto"); };

const HOY = "2026-11-21";
const dia = (n) => { const d = new Date(HOY + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

/** Cuatro semanas entrenando lunes, miércoles y viernes con la misma carga. */
function historiaEstable(minutos = 60, rpe = 7) {
    const s = [];
    for (let i = 0; i < 28; i++) if (i % 7 === 0 || i % 7 === 2 || i % 7 === 4) s.push({ fecha: dia(i), minutos, rpe_medio: rpe });
    return s;
}

console.log("\nCARGA");

prueba("la carga de una sesión es minutos por esfuerzo", () => {
    igual(C.cargaSesion(60, 7), 420);
});

prueba("sin esfuerzo registrado se supone un 6", () => {
    igual(C.cargaSesion(50, null), 300);
});

prueba("una sesión absurda de 20 horas se acota", () => {
    cierto(C.cargaSesion(1200, 10) <= 3000);
});

prueba("pesas y actividades se suman en el mismo día", () => {
    const m = C.cargasPorDia([{ fecha: HOY, minutos: 60, rpe_medio: 7 }],
                             [{ fecha: HOY, minutos: 30, intensidad: "fuerte" }]);
    igual(m.get(HOY), 420 + 240);
});

console.log("\nSEMÁFORO");

prueba("sin tres semanas de historia no inventa un color", () => {
    const m = C.cargasPorDia([{ fecha: dia(1), minutos: 60, rpe_medio: 7 }, { fecha: dia(3), minutos: 60, rpe_medio: 7 }]);
    igual(C.semaforo(m, HOY).color, "gris");
});

prueba("entrenar parejo cuatro semanas da verde", () => {
    const s = C.semaforo(C.cargasPorDia(historiaEstable()), HOY);
    igual(s.color, "verde", `ratio ${s.ratio}:`);
});

prueba("duplicar la carga de golpe esta semana da rojo", () => {
    const s = historiaEstable();
    for (let i = 0; i < 7; i++) s.push({ fecha: dia(i), minutos: 60, rpe_medio: 8 });
    const r = C.semaforo(C.cargasPorDia(s), HOY);
    igual(r.color, "rojo", `ratio ${r.ratio}:`);
});

prueba("una semana casi sin entrenar da azul", () => {
    const s = historiaEstable().filter(x => x.fecha < dia(6));
    s.push({ fecha: dia(2), minutos: 20, rpe_medio: 4 });
    igual(C.semaforo(C.cargasPorDia(s), HOY).color, "azul");
});

console.log("\n¿CÓMO AMANECISTE?");

prueba("respuestas fuera de 1 a 5 se rechazan", () => {
    igual(C.disponibilidad({ sueno: 9, energia: 3, dolor: 2, estres: 2 }), null);
    igual(C.disponibilidad({ sueno: 3, energia: 3, dolor: 2 }), null);
});

prueba("el mejor día posible da 100 y el peor da 0", () => {
    igual(C.disponibilidad({ sueno: 5, energia: 5, dolor: 1, estres: 1 }), 100);
    igual(C.disponibilidad({ sueno: 1, energia: 1, dolor: 5, estres: 5 }), 0);
});

prueba("un día bueno no cambia la rutina", () => {
    const a = C.ajusteDelDia({ chequeo: { sueno: 4, energia: 4, dolor: 2, estres: 2 } });
    igual(a.volumen, 1); igual(a.intensidad, 1);
});

prueba("un día muy malo baja bastante la rutina", () => {
    const a = C.ajusteDelDia({ chequeo: { sueno: 1, energia: 2, dolor: 4, estres: 4 } });
    cierto(a.volumen <= 0.6 && a.intensidad <= 0.8, `volumen ${a.volumen}, intensidad ${a.intensidad}`);
});

prueba("ante el chequeo y el semáforo juntos manda el más severo", () => {
    const a = C.ajusteDelDia({ chequeo: { sueno: 4, energia: 4, dolor: 2, estres: 2 },
                               semaforo: { color: "rojo" } });
    cierto(a.volumen <= 0.7 && a.intensidad <= 0.85, "el semáforo rojo tenía que mandar");
    igual(a.textos.length, 2);
});

prueba("con mucho dolor se avisa que puede ser una lesión", () => {
    const a = C.ajusteDelDia({ chequeo: { sueno: 4, energia: 4, dolor: 5, estres: 2 } });
    cierto(a.avisos.some(t => /profesional/.test(t)));
});

console.log("\nAPLICAR EL AJUSTE");

prueba("las series bajan pero nunca de una", () => {
    const r = C.aplicarAjuste([{ series: 4, peso_sugerido: 50 }, { series: 1, peso_sugerido: null }],
                              { volumen: 0.6, intensidad: 0.8 });
    igual(r[0].series, 2); igual(r[1].series, 1);
    igual(r[0].peso_sugerido, 40); igual(r[1].peso_sugerido, null);
});

prueba("baja también el peso con el nombre que usa el servidor", () => {
    const r = C.aplicarAjuste([{ series: 3, peso_sugerido_kg: 60 }], { volumen: 1, intensidad: 0.8 });
    igual(r[0].peso_sugerido_kg, 48);
});

prueba("no altera la rutina original", () => {
    const orig = [{ series: 4, peso_sugerido: 50 }];
    C.aplicarAjuste(orig, { volumen: 0.5, intensidad: 0.5 });
    igual(orig[0].series, 4);
});

prueba("sin ajuste devuelve la rutina tal cual", () => {
    const orig = [{ series: 3 }];
    igual(C.aplicarAjuste(orig, { volumen: 1, intensidad: 1 }), orig);
});

console.log(`\n  ${ok} bien · ${mal} mal\n`);
process.exit(mal > 0 ? 1 : 0);

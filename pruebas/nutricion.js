/**
 * pruebas/nutricion.js — las recomendaciones generales de alimentación.
 *
 * Lo que importa probar no es que la fórmula dé tal número exacto: es
 * que NUNCA recomiende algo inseguro. Que una embarazada no reciba un
 * déficit, que nadie quede por debajo del piso, que el plan de un
 * nutricionista no se toque, y que el aviso de "no somos nutricionistas"
 * salga siempre.
 */
const N = require("../lib/nutricion");
const { CONDICIONES } = require("../lib/salud");

let ok = 0, mal = 0;
const prueba = (n, f) => {
    try { f(); console.log("  ok   " + n); ok++; }
    catch (e) { console.log("  MAL  " + n + "\n       " + e.message); mal++; }
};
const igual = (a, b, m) => { if (a !== b) throw new Error(`${m || ""} esperaba ${b}, llegó ${a}`); };
const cierto = (c, m) => { if (!c) throw new Error(m || "debería ser cierto"); };

const HOY = new Date("2026-11-21T12:00:00");
const base = {
    sexo: "Femenino", peso_kg: 70, altura_cm: 165, fecha_nacimiento: "1990-03-10",
    objetivo: "perder_grasa", condiciones: [], minutos_semana: 180
};
const r = (extra) => N.recomendar({ ...base, ...extra }, HOY);

console.log("\nCÁLCULO");

prueba("el gasto en reposo coincide con Mifflin-St Jeor", () => {
    // 10·70 + 6,25·165 − 5·36 − 161 = 1390,25
    igual(Math.round(N.metabolismoBasal({ sexo: "Femenino", peso_kg: 70, altura_cm: 165, edad: 36 })), 1390);
});

prueba("la actividad sale de los minutos entrenados, no de lo que uno dice", () => {
    igual(N.factorActividad(0).nivel, "sedentario");
    igual(N.factorActividad(180).nivel, "moderado");
    igual(N.factorActividad(600).nivel, "muy alto");
});

prueba("perder grasa da menos que el mantenimiento", () => {
    const x = r();
    cierto(x.objetivo_kcal < x.mantenimiento, `${x.objetivo_kcal} no es menor que ${x.mantenimiento}`);
});

prueba("ganar músculo da más que el mantenimiento", () => {
    const x = r({ objetivo: "ganar_musculo" });
    cierto(x.objetivo_kcal > x.mantenimiento);
});

prueba("el déficit nunca pasa de 700 kcal", () => {
    const x = r({ sexo: "Masculino", peso_kg: 120, altura_cm: 190, minutos_semana: 600 });
    cierto(x.ajuste_kcal >= -700, `ajuste de ${x.ajuste_kcal}`);
});

prueba("la energía de los macros suma cerca del objetivo", () => {
    const x = r({ objetivo: "salud" });
    const kcal = ((x.proteina_g.min + x.proteina_g.max) / 2) * 4
               + ((x.grasa_g.min + x.grasa_g.max) / 2) * 9
               + x.carbohidratos_g * 4;
    cierto(Math.abs(kcal - x.objetivo_kcal) < 40, `suman ${kcal} contra ${x.objetivo_kcal}`);
});

console.log("\nSEGURIDAD");

prueba("nadie queda por debajo del piso ni de su gasto en reposo", () => {
    for (const sexo of ["Femenino", "Masculino", null]) {
        for (const peso of [45, 60, 90, 150]) {
            const x = r({ sexo, peso_kg: peso, minutos_semana: 0 });
            const piso = sexo === "Masculino" ? 1500 : sexo === "Femenino" ? 1200 : 1350;
            cierto(x.objetivo_kcal >= piso - 5, `${sexo} ${peso} kg: ${x.objetivo_kcal}`);
            cierto(x.objetivo_kcal >= x.basal - 10, `${sexo} ${peso} kg: debajo del basal`);
        }
    }
});

prueba("en el embarazo no hay déficit aunque el objetivo sea bajar", () => {
    const x = r({ condiciones: [{ codigo: "embarazo" }] });
    cierto(x.ajuste_kcal >= 0, `ajuste de ${x.ajuste_kcal}`);
    igual(x.requiere_profesional, true);
});

prueba("ante varias condiciones manda la más severa", () => {
    const x = r({ condiciones: [{ codigo: "obesidad" }, { codigo: "embarazo" }, { codigo: "diabetes" }] });
    cierto(x.ajuste_kcal >= 0, "el embarazo tenía que anular el déficit");
});

prueba("con diabetes el déficit se limita al 15 %", () => {
    const x = r({ condiciones: [{ codigo: "diabetes" }] });
    cierto(x.ajuste_kcal >= -Math.round(x.mantenimiento * 0.15) - 10, `ajuste ${x.ajuste_kcal}`);
    igual(x.requiere_profesional, true);
});

prueba("con bajo peso no se recomienda bajar más", () => {
    const x = r({ peso_kg: 47, altura_cm: 170 });
    cierto(x.ajuste_kcal >= 0, `IMC ${x.imc} y ajuste ${x.ajuste_kcal}`);
});

prueba("a un menor de edad no se le da déficit", () => {
    const x = r({ fecha_nacimiento: "2011-01-01" });
    cierto(x.ajuste_kcal >= 0);
    igual(x.requiere_profesional, true);
});

prueba("con sobrepeso importante la proteína no sale absurda", () => {
    const x = r({ sexo: "Masculino", peso_kg: 140, altura_cm: 175 });
    cierto(x.proteina_g.max <= 180, `${x.proteina_g.max} g al día`);
});

prueba("ninguna de las once condiciones rompe el cálculo", () => {
    for (const codigo of Object.keys(CONDICIONES)) {
        const x = r({ condiciones: [{ codigo }] });
        igual(x.ok, true, codigo);
        cierto(x.objetivo_kcal > 0, codigo);
    }
});

prueba("el aviso de que no somos nutricionistas sale SIEMPRE", () => {
    cierto(/no es nutricionista/i.test(r().aviso_general));
    cierto(/no es nutricionista/i.test(N.recomendar({}, HOY).aviso_general), "falta en el error");
    cierto(/no es nutricionista/i.test(r({ plan_profesional: { kcal: 2000 } }).aviso_general), "falta con plan");
});

console.log("\nPLAN DEL NUTRICIONISTA");

prueba("si hay plan profesional, manda el plan y no se toca", () => {
    const x = r({ plan_profesional: { kcal: 1850, proteina_g: 120, carbohidratos_g: 200, grasa_g: 60 },
                  condiciones: [{ codigo: "embarazo" }] });
    igual(x.fuente, "nutricionista");
    igual(x.objetivo_kcal, 1850);
    igual(x.proteina_g.min, 120);
});

console.log("\nDATOS INCOMPLETOS");

prueba("sin peso ni altura explica qué falta en vez de inventar", () => {
    const x = N.recomendar({ objetivo: "salud" }, HOY);
    igual(x.ok, false);
    cierto(x.faltan.includes("peso") && x.faltan.includes("altura"));
});

prueba("valores absurdos se rechazan", () => {
    igual(r({ peso_kg: 2000 }).ok, false);
    igual(r({ altura_cm: 20 }).ok, false);
});

console.log("\nBALANCE Y PORCIONES");

prueba("el balance resta lo comido y suma la mitad del ejercicio", () => {
    const b = N.balanceDia({ objetivo_kcal: 2000, consumido_kcal: 1500, ejercicio_kcal: 400 });
    igual(b.disponible, 2200);
    igual(b.restante, 700);
    igual(b.estado, "dentro");
});

prueba("pasarse mucho se marca como pasado", () => {
    igual(N.balanceDia({ objetivo_kcal: 2000, consumido_kcal: 2600 }).estado, "pasado");
});

prueba("calorías de una porción desde el valor por 100 g", () => {
    igual(N.porPorcion(155, 50), 78);     // un huevo duro de 50 g
    igual(N.porPorcion(-1, 50), null);
});

prueba("cuánto cabe de un producto en lo que queda del día", () => {
    igual(N.porcionQueCabe(500, 250), 50);   // galletas de 500 kcal/100 g, quedan 250
    igual(N.porcionQueCabe(500, -10), 0);
    igual(N.porcionQueCabe(0, 300), null);
});

console.log(`\n  ${ok} bien · ${mal} mal\n`);
process.exit(mal > 0 ? 1 : 0);

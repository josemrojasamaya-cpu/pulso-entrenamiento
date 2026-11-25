/**
 * pruebas/escaner.js — leer calorías de etiquetas y de Open Food Facts.
 *
 * El texto de un reconocimiento óptico llega sucio. Lo que se prueba es
 * que encuentre las kcal en las formas en que aparecen en las etiquetas
 * de verdad, que no confunda kilojulios con kilocalorías, y que un
 * producto de la base quede con los números por 100 g.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const entorno = { window: {}, navigator: {}, document: {}, console };
vm.createContext(entorno);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../public/escaner.js"), "utf8"), entorno);
const E = entorno.window.Escaner;

let ok = 0, mal = 0;
const prueba = (n, f) => {
    try { f(); console.log("  ok   " + n); ok++; }
    catch (e) { console.log("  MAL  " + n + "\n       " + e.message); mal++; }
};
const igual = (a, b, m) => { if (a !== b) throw new Error(`${m || ""} esperaba ${b}, llegó ${a}`); };
const cierto = (c, m) => { if (!c) throw new Error(m || "debería ser cierto"); };
const kcal = (t) => E.extraerCalorias(t).map(c => c.kcal);

console.log("\nETIQUETAS");

prueba("«450 kcal» se lee", () => {
    cierto(kcal("Información nutricional por 100 g Energía 1883 kJ / 450 kcal").includes(450));
});

prueba("los kilojulios no se toman como calorías", () => {
    cierto(!kcal("Energía 1883 kJ / 450 kcal").includes(1883));
});

prueba("«Calorías 120» con tilde o sin ella", () => {
    cierto(kcal("Calorías 120").includes(120));
    cierto(kcal("CALORIAS 98").includes(98));
});

prueba("la O que el lector confunde con un cero", () => {
    cierto(kcal("Energia 2O5 kcal").includes(205), JSON.stringify(kcal("Energia 2O5 kcal")));
});

prueba("con «100 g» en la etiqueta se marca que puede ser por 100 g", () => {
    igual(E.extraerCalorias("Por 100 g: 380 kcal")[0].posible100g, true);
    igual(E.extraerCalorias("Por porción: 140 kcal")[0].posible100g, false);
});

prueba("una etiqueta con dos columnas da los dos valores, sin repetir", () => {
    const v = kcal("Por porción 30 g 140 kcal  Por 100 g 467 kcal  Calorías 140");
    cierto(v.includes(140) && v.includes(467), JSON.stringify(v));
    igual(v.filter(x => x === 140).length, 1);
});

prueba("el «100» de «por 100 g» no se toma como calorías", () => {
    const v = kcal("Por porción 30 g 140 kcal  Por 100 g 467 kcal");
    cierto(!v.includes(100), JSON.stringify(v));
});

prueba("«Energía (kcal) 98 (kJ) 410» da 98, entero", () => {
    const v = kcal("Energía (kcal) 98 (kJ) 410");
    cierto(v.includes(98) && !v.includes(9), JSON.stringify(v));
});

prueba("los miligramos de sodio no se toman como calorías", () => {
    const v = kcal("Grasa total 5 g Calorías 250 Sodio 120 mg");
    igual(v.join(","), "250");
});

prueba("un texto sin calorías no inventa números", () => {
    igual(kcal("Ingredientes: harina de trigo, azúcar, sal").length, 0);
});

console.log("\nOPEN FOOD FACTS");

prueba("un producto queda con nombre, marca y valores por 100 g", () => {
    const p = E.normalizarProducto("7441000000001", {
        product_name_es: "Galletas María", brands: "Pozuelo, Otra",
        nutriments: { "energy-kcal_100g": 430, proteins_100g: 7, carbohydrates_100g: 72, fat_100g: 13 },
        serving_quantity: 30
    });
    igual(p.nombre, "Galletas María");
    igual(p.marca, "Pozuelo");
    igual(p.kcal100, 430);
    igual(p.porcionG, 30);
});

prueba("si sólo trae kilojulios, se convierten a kcal", () => {
    const p = E.normalizarProducto("1", { product_name: "Jugo", nutriments: { energy_100g: 184 } });
    igual(p.kcal100, 44);
});

prueba("un producto vacío se toma como no encontrado", () => {
    igual(E.normalizarProducto("1", { nutriments: {} }), null);
    igual(E.normalizarProducto("1", null), null);
});

console.log("\nCUÁNTO CABE");

prueba("cuántos gramos caben en lo que queda del día", () => {
    igual(E.porcionQueCabe(430, 640), 145);
    igual(E.porcionQueCabe(430, -20), 0);
    igual(E.porcionQueCabe(0, 500), null);
});

console.log(`\n  ${ok} bien · ${mal} mal\n`);
process.exit(mal > 0 ? 1 : 0);

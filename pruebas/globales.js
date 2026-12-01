/**
 * pruebas/globales.js — que ninguna pantalla declare dos veces el mismo nombre.
 *
 * Los scripts comunes de una página (comun.js, almacen.js, temas.js…) y su
 * script propio comparten el mismo espacio de nombres. Si dos declaran
 * `const DIAS`, el navegador tira un SyntaxError y el script de la
 * pantalla NO CORRE: queda en «Cargando…» para siempre, sin ningún otro
 * aviso. Lo mismo con `const top`, que choca con window.top.
 *
 * Pasó dos veces: el panel del entrenador estuvo roto desde agosto de 2026
 * por `const top`, y la bienvenida nació rota por `const DIAS`. Ninguna
 * otra prueba lo veía, porque el servidor responde bien y el error está
 * sólo en el navegador. Esta prueba lee cada página como la leería él.
 */
const fs = require("fs");
const path = require("path");

const PUBLICO = path.join(__dirname, "../public");
// Propiedades del navegador que no se pueden redeclarar con const/let.
const RESERVADOS = new Set(["top", "window", "document", "location"]);

let ok = 0, mal = 0;

/** Declaraciones del nivel superior de un script: las que empiezan en la
 *  columna cero. Las de adentro de funciones van con sangría. */
function declaraciones(codigo) {
    const lexicas = [], otras = [];
    for (const m of codigo.matchAll(/^(const|let|class|var|function|async function)\s+([A-Za-z_$][\w$]*)/gm)) {
        (m[1] === "const" || m[1] === "let" || m[1] === "class" ? lexicas : otras).push(m[2]);
    }
    return { lexicas, otras };
}

console.log("\nNOMBRES GLOBALES POR PANTALLA");

for (const pagina of fs.readdirSync(PUBLICO).filter(f => f.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(PUBLICO, pagina), "utf8");
    const scripts = [];
    for (const m of html.matchAll(/<script(?:\s+src="([^"]+)")?[^>]*>([\s\S]*?)<\/script>/g)) {
        if (/ld\+json/.test(m[0])) continue;
        if (m[1]) {
            const archivo = path.join(PUBLICO, m[1].replace(/^\//, ""));
            if (fs.existsSync(archivo)) scripts.push({ nombre: m[1], codigo: fs.readFileSync(archivo, "utf8") });
        } else {
            scripts.push({ nombre: `${pagina} (en línea)`, codigo: m[2] });
        }
    }

    const vistos = new Map();       // nombre → script donde se declaró
    const problemas = [];
    for (const s of scripts) {
        const { lexicas, otras } = declaraciones(s.codigo);
        for (const n of lexicas) {
            if (RESERVADOS.has(n)) problemas.push(`«${n}» en ${s.nombre} choca con una propiedad del navegador`);
            if (vistos.has(n)) problemas.push(`«${n}» está en ${vistos.get(n)} y otra vez en ${s.nombre}`);
            vistos.set(n, s.nombre);
        }
        for (const n of otras) {
            const previo = vistos.get(n);
            if (previo && previo !== s.nombre) problemas.push(`«${n}» está en ${previo} y otra vez en ${s.nombre}`);
            if (!previo) vistos.set(n, s.nombre);
        }
    }

    if (problemas.length) { console.log(`  MAL  ${pagina}\n       ${problemas.join("\n       ")}`); mal++; }
    else { console.log(`  ok   ${pagina}`); ok++; }
}

console.log(`\n  ${ok} bien · ${mal} mal\n`);
process.exit(mal > 0 ? 1 : 0);

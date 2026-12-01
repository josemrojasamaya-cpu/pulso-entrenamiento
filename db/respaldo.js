/**
 * db/respaldo.js — copia de seguridad de la base.
 *
 * Uso:   npm run respaldo                 (deja el archivo en ../respaldos)
 *        npm run respaldo -- C:\otra\carpeta
 *
 * Existe por lo que pasó en 2026: la base gratuita de Render venció y se
 * borró con todo adentro. Neon guarda historia por unas horas, pero una
 * copia propia, fuera de cualquier servicio, es lo único que sobrevive a
 * que el servicio mismo desaparezca o cambie sus condiciones.
 *
 * Guarda TODAS las tablas del esquema en un JSON. Va fuera de la carpeta
 * del código a propósito: tiene datos de personas reales, contraseñas
 * cifradas incluidas, y no puede terminar nunca en GitHub.
 */
const fs = require("fs");
const path = require("path");
const pool = require("../config/db");

async function respaldar(carpeta) {
    const esquema = pool.ESQUEMA;
    const tablas = await pool.query(
        `SELECT table_name FROM information_schema.tables
          WHERE table_schema = $1 AND table_type = 'BASE TABLE' ORDER BY table_name`,
        [esquema]
    );
    if (!tablas.rowCount) throw new Error(`El esquema «${esquema}» no tiene tablas: no hay nada que respaldar.`);

    const copia = { aplicacion: "Pulso", esquema, creado_en: new Date().toISOString(), tablas: {} };
    const resumen = [];
    for (const { table_name: nombre } of tablas.rows) {
        // Los nombres salen de la propia base, pero igual se validan antes
        // de ponerlos en la consulta: nunca se concatena algo sin revisar.
        if (!/^[a-z_][a-z0-9_]*$/.test(nombre)) throw new Error(`Nombre de tabla inesperado: ${nombre}`);
        const r = await pool.query(`SELECT * FROM "${esquema}"."${nombre}"`);
        copia.tablas[nombre] = r.rows;
        resumen.push(`${nombre}: ${r.rowCount}`);
    }

    fs.mkdirSync(carpeta, { recursive: true });
    const sello = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const archivo = path.join(carpeta, `pulso-${esquema}-${sello}.json`);
    fs.writeFileSync(archivo, JSON.stringify(copia));
    const kb = Math.round(fs.statSync(archivo).size / 1024);
    return { archivo, kb, resumen };
}

if (require.main === module) {
    const carpeta = process.argv[2] || path.join(__dirname, "..", "..", "respaldos");
    respaldar(carpeta)
        .then(({ archivo, kb, resumen }) => {
            console.log(`Respaldo listo: ${archivo} (${kb} KB)`);
            console.log("  " + resumen.join(" · "));
        })
        .catch(err => { console.error("No se pudo respaldar:", err.message || err.code || String(err)); process.exitCode = 1; })
        .finally(() => pool.end());
}

module.exports = { respaldar };

/**
 * Pulso — entrenador adaptativo.
 *
 * Sirve la interfaz (una PWA instalable) y expone la API.
 */

const express = require("express");
const path = require("path");
const pool = require("./config/db");

const crypto = require("crypto");
const { cabecerasSeguras, ipCliente, esLocal } = require("./lib/seguridad");

const app = express();

app.set("trust proxy", true);
// Que el servidor no anuncie con qué está hecho: es darle a quien ataca
// la lista de qué vulnerabilidades probar primero.
app.disable("x-powered-by");
app.use(cabecerasSeguras);
app.use(express.json({ limit: "2mb" }));   // la sincronización manda lotes

/**
 * El service worker se sirve sin caché.
 *
 * Es el archivo que decide qué se guarda para usar sin conexión: si el
 * navegador se queda con una copia vieja, la aplicación puede quedar
 * congelada en una versión anterior sin forma de actualizarse.
 */
app.get("/sw.js", (req, res) => {
    res.set("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(__dirname, "public", "sw.js"));
});

// `dotfiles: "allow"` es necesario para /.well-known/assetlinks.json.
//
// Por defecto Express ignora todo lo que empiece con punto, y ese
// archivo tiene que servirse en esa ruta exacta: es donde Android lo
// busca para comprobar que el dominio y la aplicación son de la misma
// persona. Sin él, la aplicación instalada abre con una franja de
// Chrome arriba, como si fuera una página cualquiera.
//
// No expone nada: en public/ no hay otros archivos ocultos, y los que
// llevan secretos (.env) viven fuera de esa carpeta.
app.use(express.static(path.join(__dirname, "public"), { dotfiles: "allow" }));

/** Latido: responde sin tocar la base.
 *
 *  Lo consulta una tarea programada de GitHub cada diez minutos para que
 *  Render no duerma el servidor (en el plan gratuito lo duerme a los
 *  quince minutos y tarda casi uno en despertar, que es lo que ve quien
 *  abre la aplicación en el teléfono).
 *
 *  No consulta la base a propósito: Neon cobra por las horas que la base
 *  pasa despierta, y si el latido la despertara cada diez minutos se
 *  comería el plan gratuito sin que nadie esté usando la aplicación. */
app.get("/api/vivo", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ vivo: true, hora: new Date().toISOString() });
});

/** Estado del sistema. Declarado antes que los routers para que ningún
 *  middleware de sesión lo tape justo cuando hace falta diagnosticar. */
/**
 *  Hacia afuera sólo dice si el servidor y la base responden: es lo que
 *  necesitan la pantalla de entrada y la alarma de caída. Antes devolvía
 *  también el mensaje de error, con el nombre interno de la base, y
 *  cuántas cuentas había: datos que no le sirven a nadie de afuera y sí a
 *  quien busca por dónde entrar. El detalle completo se ve desde la
 *  propia computadora, o mandando la clave de diagnóstico (variable
 *  CLAVE_DIAGNOSTICO) en la cabecera x-clave-diagnostico. */
function verDetalle(req) {
    if (esLocal(ipCliente(req))) return true;
    const clave = process.env.CLAVE_DIAGNOSTICO;
    const dada = req.get("x-clave-diagnostico");
    if (!clave || !dada || clave.length !== dada.length) return false;
    return crypto.timingSafeEqual(Buffer.from(clave), Buffer.from(dada));
}

app.get("/api/salud", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const detalle = verDetalle(req);
    const estado = { servidor: "ok", base_de_datos: "sin verificar", tablas: null, contenido: null };
    const publico = (e) => detalle ? e : {
        servidor: e.servidor,
        base_de_datos: e.base_de_datos,
        esquema: e.tablas === null ? null : (e.tablas > 0 ? "listo" : "sin tablas")
    };
    try {
        await pool.query("SELECT 1");
        estado.base_de_datos = "conectada";

        const t = await pool.query(
            "SELECT COUNT(*)::int n FROM information_schema.tables WHERE table_schema = $1",
            [pool.ESQUEMA]
        );
        estado.tablas = t.rows[0].n;

        if (estado.tablas === 0) {
            estado.contenido = "sin tablas — falta aplicar el esquema (npm run setup)";
        } else {
            const c = await pool.query(`
                SELECT (SELECT COUNT(*) FROM usuarios)::int   usuarios,
                       (SELECT COUNT(*) FROM ejercicios)::int ejercicios,
                       (SELECT COUNT(*) FROM rutinas)::int    rutinas,
                       (SELECT COUNT(*) FROM series)::int     series,
                       (SELECT COUNT(*) FROM mediciones)::int mediciones
            `);
            estado.contenido = c.rows[0];
        }
        res.json(publico(estado));
    } catch (err) {
        estado.base_de_datos = "sin conexión";
        // Cuando la base rechaza la conexión, Node junta los intentos en
        // un AggregateError con el mensaje vacío: el código es lo único
        // que explica qué pasó.
        estado.detalle = err.message || err.code || String(err);
        console.error("[SALUD] la base no responde:", estado.detalle);
        res.status(503).json(publico(estado));
    }
});

app.use("/api", require("./routes/auth.routes"));
app.use("/api/atleta", require("./routes/perfil.routes"));
app.use("/api/entrenamiento", require("./routes/entrenamiento.routes"));
app.use("/api/progreso", require("./routes/progreso.routes"));
app.use("/api/grupos", require("./routes/grupos.routes"));
app.use("/api/retos", require("./routes/retos.routes"));
app.use("/api/salud", require("./routes/salud.routes"));
app.use("/api/actividades", require("./routes/actividades.routes"));
app.use("/api/cupones", require("./routes/cupones.routes"));
app.use("/api/nutricion", require("./routes/nutricion.routes"));
app.use("/api/dia", require("./routes/dia.routes"));
app.use("/api/exportar", require("./routes/exportar.routes"));

/** Catálogo de planes. Público: se muestra antes de tener cuenta. */
app.get("/api/planes", (req, res) => res.json(require("./lib/planes").catalogo()));

app.use("/api", (req, res) => res.status(404).json({ message: "Recurso no encontrado." }));

/** Último recurso para los errores que ninguna ruta atrapó.
 *
 *  Express 5 manda acá las promesas rechazadas de las rutas —por ejemplo
 *  un `pool.connect()` fuera del try cuando la base no existe—. Sin esto
 *  respondía una página HTML de error, el teléfono no podía leerla como
 *  JSON y la persona no veía ningún mensaje. */
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const { esFallaDeBase, MENSAJE_SIN_BASE } = require("./lib/errores");
    if (esFallaDeBase(err)) {
        console.error(`[SIN BASE] ${req.method} ${req.originalUrl}:`, err.code || err.message);
        return res.status(503).json({ message: MENSAJE_SIN_BASE, codigo: "sin_base" });
    }
    // Errores del propio pedido (JSON mal formado, cuerpo demasiado grande).
    if (err.status && err.status < 500) {
        return res.status(err.status).json({ message: "La solicitud no es válida." });
    }
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err.stack || err.message);
    res.status(500).json({ message: "Algo falló en el servidor. Probá de nuevo." });
});

/** Instala la base al arrancar si está vacía. En planes sin consola es
 *  la única forma de aplicar el esquema. */
async function prepararBase() {
    try {
        const r = await pool.query(
            "SELECT COUNT(*)::int n FROM information_schema.tables WHERE table_schema = $1",
            [pool.ESQUEMA]
        );
        if (r.rows[0].n > 0) {
            const u = await pool.query("SELECT COUNT(*)::int n FROM usuarios").catch(e => { console.warn("[SETUP] no se pudieron contar las cuentas:", e.message); return null; });
            if (u && u.rows[0].n > 0) {
                console.log(`[SETUP] base con ${r.rows[0].n} tablas y ${u.rows[0].n} cuentas: no se toca`);
                return;
            }
        }
        console.log("[SETUP] preparando la base…");
        await require("./db/setup").main({ cerrarPool: false });
        console.log("[SETUP] listo");
    } catch (err) {
        console.error("[SETUP] no se pudo preparar la base:", err.message);
    }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Pulso escuchando en el puerto ${PORT}`);
    prepararBase();
});

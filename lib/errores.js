/**
 * lib/errores.js — distinguir "la base no responde" de "algo falló".
 *
 * Existe por lo que pasó en noviembre de 2026: la base gratuita de Render
 * venció, el servidor siguió vivo, y la aplicación del teléfono quedó
 * mostrando "usuario o contraseña incorrectos" o nada en absoluto. Nadie
 * podía saber que el problema no era su contraseña.
 *
 * Cuando la causa es que el servidor no llega a la base, la respuesta es
 * 503 con un mensaje que lo dice. Cualquier otro error sigue siendo un 500
 * con el mensaje de cada ruta.
 */

// Códigos de red de Node y códigos de PostgreSQL que significan "no hay
// con quién hablar", no "la consulta estaba mal".
const SIN_BASE = new Set([
    "ENOTFOUND",     // el nombre del servidor de la base ya no existe
    "EAI_AGAIN",     // el DNS no respondió
    "ECONNREFUSED",  // nadie escucha en ese puerto
    "ECONNRESET",
    "ETIMEDOUT",
    "57P01",         // la base se está apagando
    "57P03",         // la base todavía no acepta conexiones
    "53300"          // demasiadas conexiones
]);

const MENSAJE_SIN_BASE =
    "Pulso está en mantenimiento: el servidor no logra conectarse con la base de datos. " +
    "Tus datos guardados en el teléfono no se pierden. Probá de nuevo en unos minutos.";

function esFallaDeBase(err) {
    if (!err) return false;
    if (SIN_BASE.has(err.code)) return true;
    // Al rechazarse la conexión, Node junta los intentos (IPv4 e IPv6) en
    // un AggregateError sin código propio: hay que mirar adentro.
    if (Array.isArray(err.errors) && err.errors.some(esFallaDeBase)) return true;
    return /timeout exceeded when trying to connect|Connection terminated unexpectedly/i
        .test(err.message || "");
}

/**
 * Responde un error de ruta. `contexto` va al registro del servidor;
 * `mensaje` es lo que ve la persona cuando el error no es de conexión.
 */
function responderError(res, err, contexto, mensaje) {
    if (esFallaDeBase(err)) {
        console.error(`[${contexto}] sin base de datos:`, err.code || err.message);
        return res.status(503).json({ message: MENSAJE_SIN_BASE, codigo: "sin_base" });
    }
    console.error(`[${contexto}]`, err.message);
    return res.status(500).json({ message: mensaje });
}

module.exports = { esFallaDeBase, responderError, MENSAJE_SIN_BASE };

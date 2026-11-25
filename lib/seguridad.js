/**
 * lib/seguridad.js — de dónde viene cada pedido y qué protecciones lleva
 * cada respuesta.
 */

/**
 * La dirección real de quien pide.
 *
 * En Render el pedido pasa por Cloudflare, que pone la dirección del
 * cliente en `cf-connecting-ip` y pisa la que mande el cliente. En
 * cambio, el primer valor de `x-forwarded-for` lo puede escribir
 * cualquiera, y con `trust proxy` en true eso es lo que devuelve req.ip:
 * un límite de intentos basado en él se esquivaba cambiando una cabecera.
 */
function ipCliente(req) {
    const cf = req.get("cf-connecting-ip");
    if (cf && /^[0-9a-fA-F:.]{3,45}$/.test(cf)) return cf;
    return req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : req.ip;
}

/** Los pedidos desde la propia computadora (las pruebas) no se limitan. */
function esLocal(ip) {
    return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

/**
 * Protecciones en cada respuesta, sin depender de ninguna librería.
 *
 * Cada una cierra una puerta concreta:
 *   - nosniff: el navegador no adivina el tipo de un archivo; un texto
 *     subido no se ejecuta como si fuera un programa.
 *   - frame-ancestors 'none': nadie puede meter Pulso dentro de su página
 *     para engañar a alguien a tocar botones (clickjacking).
 *   - Referrer-Policy: las direcciones internas no viajan a otros sitios.
 *   - Permissions-Policy: cámara, micrófono y ubicación sólo para Pulso,
 *     nunca para algo incrustado.
 *   - HSTS: una vez que se entró por HTTPS, el navegador no vuelve a usar
 *     la versión sin cifrar.
 *
 * La política de contenido (CSP) completa va en modo de sólo aviso: la
 * aplicación usa scripts en línea, el mapa, el lector de etiquetas y Open
 * Food Facts, y una política estricta mal calibrada rompería pantallas en
 * el teléfono de la gente. Primero se observa qué avisa; después se
 * endurece.
 */
const CSP_OBLIGATORIA = [
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
].join("; ");

const CSP_OBSERVADA = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://images.openfoodfacts.org https://static.openfoodfacts.org",
    "connect-src 'self' https://world.openfoodfacts.org https://cdn.jsdelivr.net https://tessdata.projectnaptha.com",
    "worker-src 'self' blob: https://cdn.jsdelivr.net",
    "media-src 'self' blob:",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'"
].join("; ");

function cabecerasSeguras(req, res, next) {
    res.set({
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Content-Security-Policy": CSP_OBLIGATORIA,
        "Content-Security-Policy-Report-Only": CSP_OBSERVADA
    });
    const https = req.secure || req.get("x-forwarded-proto") === "https";
    if (https) res.set("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
    next();
}

module.exports = { ipCliente, esLocal, cabecerasSeguras };

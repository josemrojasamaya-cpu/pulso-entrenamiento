/**
 * lib/fecha.js — qué día es para la persona, no para el servidor.
 *
 * El servidor de Render y la base de Neon viven en hora universal (UTC).
 * Costa Rica está seis horas atrás, así que desde las seis de la tarde el
 * servidor ya estaba en el día siguiente: el modo sesión cargaba la rutina
 * de mañana, y un vaso de agua tomado a las siete de la noche contaba
 * para el otro día. Pasó desde agosto de 2026, justo en el horario en que
 * más gente entrena.
 *
 * La zona se configura con ZONA_HORARIA (por defecto la de Costa Rica).
 * Cuando el teléfono manda su propia fecha, manda esa: es la única que
 * sabe de verdad qué día es para quien entrena.
 */
const ZONA = (() => {
    const z = process.env.ZONA_HORARIA || "America/Costa_Rica";
    // Sólo nombres de zona del tipo Region/Ciudad: el valor termina en el
    // saludo de cada conexión a la base, y no puede llevar otra cosa.
    return /^[A-Za-z_]+(\/[A-Za-z_]+){1,2}$/.test(z) ? z : "America/Costa_Rica";
})();

const formato = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit"
});

/** "YYYY-MM-DD" de hoy en la zona de la aplicación, más n días. */
function hoyEnZona(desplazamientoDias = 0, ahora = new Date()) {
    return sumarDias(formato.format(ahora), desplazamientoDias);
}

function sumarDias(fechaISO, n) {
    const d = new Date(fechaISO + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

/**
 * La fecha que manda el teléfono, si es creíble: con formato válido y a
 * no más de un día de la de la zona (cubre a quien vive en otro huso).
 */
function fechaDelCliente(valor, ahora = new Date()) {
    if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
    const d = new Date(valor + "T12:00:00Z");
    if (isNaN(d)) return null;
    const hoy = new Date(hoyEnZona(0, ahora) + "T12:00:00Z");
    return Math.abs(d - hoy) <= 86400000 ? valor : null;
}

module.exports = { ZONA, hoyEnZona, sumarDias, fechaDelCliente };

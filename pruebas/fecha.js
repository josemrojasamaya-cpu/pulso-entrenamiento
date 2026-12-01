/**
 * pruebas/fecha.js — qué día es para la persona.
 *
 * El error que esto previene: desde las seis de la tarde de Costa Rica el
 * servidor (en UTC) ya estaba en mañana, y el modo sesión cargaba la
 * rutina del día siguiente.
 */
const F = require("../lib/fecha");

let ok = 0, mal = 0;
const prueba = (n, f) => {
    try { f(); console.log("  ok   " + n); ok++; }
    catch (e) { console.log("  MAL  " + n + "\n       " + e.message); mal++; }
};
const igual = (a, b, m) => { if (a !== b) throw new Error(`${m || ""} esperaba ${b}, llegó ${a}`); };

console.log("\nFECHAS");

prueba("a las 9:30 de la noche en Costa Rica sigue siendo el mismo día", () => {
    // 2026-12-01 03:30 UTC = 2026-11-30 21:30 en Costa Rica
    igual(F.hoyEnZona(0, new Date("2026-12-01T03:30:00Z")), "2026-11-30");
});

prueba("a las 6 de la mañana en Costa Rica ya es el día nuevo", () => {
    igual(F.hoyEnZona(0, new Date("2026-12-01T12:00:00Z")), "2026-12-01");
});

prueba("sumar días cruza meses y años", () => {
    igual(F.sumarDias("2026-11-30", 1), "2026-12-01");
    igual(F.sumarDias("2026-12-31", 1), "2027-01-01");
    igual(F.sumarDias("2026-03-01", -1), "2026-02-28");
});

prueba("la fecha del teléfono se acepta si está a un día o menos", () => {
    const ahora = new Date("2026-12-01T03:30:00Z");          // 30/11 en Costa Rica
    igual(F.fechaDelCliente("2026-11-30", ahora), "2026-11-30");
    igual(F.fechaDelCliente("2026-12-01", ahora), "2026-12-01");   // alguien en Europa
    igual(F.fechaDelCliente("2026-11-29", ahora), "2026-11-29");
});

prueba("una fecha absurda o mal escrita se rechaza", () => {
    const ahora = new Date("2026-12-01T03:30:00Z");
    igual(F.fechaDelCliente("2026-11-20", ahora), null);
    igual(F.fechaDelCliente("30/11/2026", ahora), null);
    igual(F.fechaDelCliente("2026-11-30'; DROP TABLE", ahora), null);
    igual(F.fechaDelCliente(undefined, ahora), null);
});

prueba("la zona es la de Costa Rica si no se configura otra", () => {
    igual(F.ZONA, process.env.ZONA_HORARIA || "America/Costa_Rica");
});

console.log(`\n  ${ok} bien · ${mal} mal\n`);
process.exit(mal > 0 ? 1 : 0);

/**
 * lib/carga.js — cuánto le está pidiendo la persona a su cuerpo.
 *
 * Dos herramientas que suelen venir sólo con relojes caros o con un
 * preparador físico al lado:
 *
 *   1. **Semáforo de riesgo de lesión (ACWR).** Compara la carga de la
 *      última semana con el promedio semanal del último mes. Subir de
 *      golpe —no entrenar mucho, sino aumentar demasiado rápido— es lo
 *      que más se asocia a lesiones en la literatura de ciencias del
 *      deporte (Gabbett, 2016).
 *
 *   2. **«¿Cómo amaneciste?».** Cuatro preguntas de diez segundos que
 *      ajustan la rutina de hoy. Un reloj estima lo mismo midiendo el
 *      pulso de noche; acá se le pregunta a la persona, que lo sabe mejor.
 *
 * Las dos son deterministas y, cuando se combinan, manda la más severa,
 * igual que las reglas de salud. Son orientativas y así se presentan: el
 * ACWR tiene críticas serias como predictor individual, y por eso nunca
 * se usa para prohibir, sólo para bajar la carga y avisar.
 */

/** Esfuerzo típico por intensidad de actividad, en la escala de 1 a 10. */
const ESFUERZO_ACTIVIDAD = { suave: 3, medio: 5, fuerte: 8 };

/** Esfuerzo que se supone en una sesión de pesas sin series con RPE. */
const ESFUERZO_PESAS_SIN_DATO = 6;

/**
 * Carga de una sesión, método de Foster (sRPE): esfuerzo percibido de la
 * sesión por sus minutos. Es el estándar más usado porque sirve igual
 * para pesas, para correr o para nadar.
 */
function cargaSesion(minutos, esfuerzo) {
    const m = Math.max(0, Math.min(Number(minutos) || 0, 300));
    const e = Math.max(1, Math.min(Number(esfuerzo) || ESFUERZO_PESAS_SIN_DATO, 10));
    return Math.round(m * e);
}

/**
 * Carga por día a partir de sesiones de gimnasio y actividades.
 *
 * @param {Array} sesiones    [{ fecha:'YYYY-MM-DD', minutos, rpe_medio }]
 * @param {Array} actividades [{ fecha:'YYYY-MM-DD', minutos, intensidad }]
 * @returns {Map<string, number>} fecha → carga
 */
function cargasPorDia(sesiones = [], actividades = []) {
    const dias = new Map();
    const sumar = (f, c) => dias.set(f, (dias.get(f) || 0) + c);
    for (const s of sesiones) sumar(s.fecha, cargaSesion(s.minutos, s.rpe_medio));
    for (const a of actividades) {
        sumar(a.fecha, cargaSesion(a.minutos, ESFUERZO_ACTIVIDAD[a.intensidad] || ESFUERZO_ACTIVIDAD.medio));
    }
    return dias;
}

function restarDias(fechaISO, n) {
    const d = new Date(fechaISO + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
}

/**
 * Semáforo de carga para una fecha.
 *
 * Aguda = suma de los últimos 7 días. Crónica = promedio semanal de los
 * últimos 28. Con menos de tres semanas de historia no hay con qué
 * comparar, y se dice eso en vez de inventar un color.
 */
function semaforo(cargas, hoy) {
    let aguda = 0, cronica28 = 0, diasConCarga = 0, primerDia = null;
    for (let i = 0; i < 28; i++) {
        const f = restarDias(hoy, i);
        const c = cargas.get(f) || 0;
        if (i < 7) aguda += c;
        cronica28 += c;
        if (c > 0) { diasConCarga++; primerDia = i; }
    }
    const cronica = cronica28 / 4;

    if (primerDia === null || primerDia < 20 || diasConCarga < 4 || cronica === 0) {
        return {
            color: "gris", ratio: null, aguda, cronica: Math.round(cronica),
            titulo: "Todavía sin datos suficientes",
            texto: "El semáforo necesita unas tres semanas de entrenamientos registrados para comparar."
        };
    }

    const ratio = Math.round((aguda / cronica) * 100) / 100;
    let r;
    if (ratio > 1.5) {
        r = { color: "rojo", titulo: "Subiste la carga demasiado rápido",
              texto: "Esta semana entrenaste mucho más que tu promedio. Es el momento con más riesgo de lesión: hoy conviene bajar la intensidad o descansar." };
    } else if (ratio > 1.3) {
        r = { color: "amarillo", titulo: "Cuidado, la carga está subiendo",
              texto: "Vas por encima de tu promedio. Está bien si es planificado, pero no conviene subir más esta semana." };
    } else if (ratio >= 0.8) {
        r = { color: "verde", titulo: "Carga en zona segura",
              texto: "Tu carga de esta semana está en línea con tu último mes. Es la zona donde se progresa con menos riesgo." };
    } else {
        r = { color: "azul", titulo: "Carga más baja que tu promedio",
              texto: "Esta semana entrenaste menos que de costumbre. Si no es una descarga planificada, al volver subí de a poco." };
    }
    return { ...r, ratio, aguda, cronica: Math.round(cronica) };
}

/* ── «¿Cómo amaneciste?» ──────────────────────────────────────────── */

/**
 * Las cuatro respuestas van de 1 a 5:
 *   sueno:   1 dormí pésimo … 5 dormí excelente
 *   energia: 1 sin energía  … 5 con mucha energía
 *   dolor:   1 nada         … 5 mucho dolor muscular
 *   estres:  1 tranquilo    … 5 muy estresado
 */
function validarChequeo(c = {}) {
    const campos = ["sueno", "energia", "dolor", "estres"];
    const r = {};
    for (const k of campos) {
        const v = Number(c[k]);
        if (!Number.isInteger(v) || v < 1 || v > 5) return null;
        r[k] = v;
    }
    return r;
}

/** Disponibilidad de 0 a 100: lo bueno suma, lo malo resta. */
function disponibilidad(c) {
    const v = validarChequeo(c);
    if (!v) return null;
    const positivo = (x) => (x - 1) / 4;      // 1→0, 5→1
    const negativo = (x) => (5 - x) / 4;      // 1→1, 5→0
    // El sueño y el dolor pesan más: son los que mejor predicen cómo va
    // a salir la sesión.
    const puntaje = 0.30 * positivo(v.sueno) + 0.25 * positivo(v.energia)
                  + 0.30 * negativo(v.dolor) + 0.15 * negativo(v.estres);
    return Math.round(puntaje * 100);
}

/**
 * Ajuste de la rutina de hoy.
 *
 * `volumen` multiplica las series y `intensidad` es el tope sobre el peso
 * sugerido. Ante el chequeo y el semáforo a la vez, manda el más severo.
 */
function ajusteDelDia({ chequeo = null, semaforo: sem = null } = {}) {
    const ajustes = [];

    const p = chequeo ? disponibilidad(chequeo) : null;
    if (p !== null) {
        if (p < 40) ajustes.push({ origen: "chequeo", volumen: 0.6, intensidad: 0.8, nivel: "muy cansado",
            texto: "Hoy tu cuerpo pide recuperación: la rutina baja bastante. Moverte suave también cuenta." });
        else if (p < 55) ajustes.push({ origen: "chequeo", volumen: 0.8, intensidad: 0.9, nivel: "cansado",
            texto: "Amaneciste con poca batería: la rutina tiene menos series y pesos un poco más bajos." });
        else ajustes.push({ origen: "chequeo", volumen: 1, intensidad: 1, nivel: p >= 75 ? "listo" : "normal",
            texto: p >= 75 ? "Estás listo para entrenar en serio. A darle." : "Día normal: la rutina va como estaba planeada." });
    }

    if (sem && sem.color === "rojo") {
        ajustes.push({ origen: "semaforo", volumen: 0.7, intensidad: 0.85, nivel: "carga alta",
            texto: "Tu carga subió demasiado rápido esta semana: hoy se entrena más liviano para cuidarte." });
    } else if (sem && sem.color === "amarillo") {
        ajustes.push({ origen: "semaforo", volumen: 0.9, intensidad: 1, nivel: "carga en aumento",
            texto: "Tu carga viene subiendo: hoy hay una serie menos en algunos ejercicios." });
    }

    if (!ajustes.length) return { volumen: 1, intensidad: 1, puntaje: p, textos: [], avisos: [] };

    const volumen = Math.min(...ajustes.map(a => a.volumen));
    const intensidad = Math.min(...ajustes.map(a => a.intensidad));
    const avisos = [];
    if (chequeo && Number(chequeo.dolor) === 5) {
        avisos.push("Si lo que sentís es un dolor agudo o en una articulación, y no las agujetas de siempre, no entrenes esa zona y consultá a un profesional.");
    }
    return { volumen, intensidad, puntaje: p, textos: ajustes.map(a => a.texto), avisos };
}

/**
 * Aplica el ajuste a una rutina ya armada, sin tocar el original. Las
 * series nunca bajan de una, y el peso baja pero no se redondea acá: lo
 * redondea quien conoce el equipo (lib/progresion.js).
 */
function aplicarAjuste(ejercicios, ajuste) {
    if (!ajuste || (ajuste.volumen >= 1 && ajuste.intensidad >= 1)) return ejercicios;
    // El servidor guarda el peso como peso_sugerido_kg; se ajustan los dos
    // nombres para que sirva con cualquiera de las dos formas de la rutina.
    const bajar = (v) => v != null ? Math.round(Number(v) * ajuste.intensidad * 10) / 10 : v;
    return ejercicios.map(e => ({
        ...e,
        series: Math.max(1, Math.round(Number(e.series) * ajuste.volumen)),
        peso_sugerido: bajar(e.peso_sugerido),
        peso_sugerido_kg: bajar(e.peso_sugerido_kg)
    }));
}

module.exports = {
    cargaSesion, cargasPorDia, semaforo,
    validarChequeo, disponibilidad, ajusteDelDia, aplicarAjuste,
    ESFUERZO_ACTIVIDAD
};

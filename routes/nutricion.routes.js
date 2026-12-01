const express = require("express");
const pool = require("../config/db");
const { hoyEnZona } = require("../lib/fecha");
const { requiereSesion } = require("../middleware/auth");
const { responderError } = require("../lib/errores");
const { recomendar, balanceDia } = require("../lib/nutricion");

/**
 * Alimentación: referencia del día, diario de comidas y plan del
 * nutricionista.
 *
 * Pulso no es nutricionista. Las referencias salen de reglas fijas
 * (lib/nutricion.js) y cada respuesta lleva el aviso. Si la persona cargó
 * el plan de su profesional, ese plan manda.
 */
const router = express.Router();
router.use(requiereSesion);

const MOMENTOS = ["desayuno", "almuerzo", "cena", "merienda"];
const ORIGENES = ["manual", "tabla", "codigo", "etiqueta", "plato"];

/** La fecha la manda el teléfono: es la fecha de la persona, no la del
 *  servidor. En Costa Rica, a las siete de la noche el servidor ya está
 *  en el día siguiente, y la cena terminaba anotada para mañana. */
function fechaValida(v) {
    if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
    const d = new Date(v + "T12:00:00Z");
    if (isNaN(d)) return null;
    const dias = (d - Date.now()) / 86400000;
    return dias > 2 || dias < -400 ? null : v;
}

function numeroOpcional(v, max) {
    if (v === undefined || v === null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 10) / 10 : NaN;
}

/** Todo lo que el cálculo necesita saber de la persona en una fecha. */
async function datosDePersona(id, fecha) {
    const [perfil, peso, condiciones, plan, act] = await Promise.all([
        pool.query(
            `SELECT fecha_nacimiento, sexo, altura_cm, objetivo, dias_por_semana, minutos_sesion
               FROM perfiles WHERE usuario_id = $1`, [id]),
        pool.query(
            `SELECT peso_kg FROM mediciones
              WHERE usuario_id = $1 AND peso_kg IS NOT NULL AND fecha <= $2::date
              ORDER BY fecha DESC LIMIT 1`, [id, fecha]),
        pool.query("SELECT codigo FROM condiciones WHERE usuario_id = $1 AND activa", [id]),
        pool.query("SELECT * FROM planes_nutricion WHERE usuario_id = $1", [id]),
        // Minutos entrenados DE VERDAD en las últimas cuatro semanas:
        // actividades registradas más sesiones de gimnasio terminadas.
        pool.query(
            `SELECT
               (SELECT COALESCE(SUM(segundos), 0) FROM actividades
                 WHERE usuario_id = $1 AND inicio >= $2::date - 27 AND inicio < $2::date + 1)::int AS seg_act,
               (SELECT COALESCE(SUM(LEAST(EXTRACT(EPOCH FROM (terminada_en - iniciada_en)), 10800)), 0)
                  FROM rutinas
                 WHERE usuario_id = $1 AND estado = 'completada'
                   AND fecha > $2::date - 28 AND fecha <= $2::date
                   AND iniciada_en IS NOT NULL AND terminada_en > iniciada_en)::int AS seg_rut,
               (SELECT COALESCE(SUM(minutos_estimados), 0) FROM rutinas
                 WHERE usuario_id = $1 AND estado = 'completada'
                   AND fecha > $2::date - 28 AND fecha <= $2::date
                   AND (iniciada_en IS NULL OR terminada_en IS NULL OR terminada_en <= iniciada_en))::int AS min_rut,
               (SELECT COALESCE(SUM(calorias), 0) FROM actividades
                 WHERE usuario_id = $1 AND inicio::date = $2::date)::int AS kcal_act_hoy,
               (SELECT COALESCE(SUM(COALESCE(
                         LEAST(EXTRACT(EPOCH FROM (terminada_en - iniciada_en)) / 60, 180),
                         minutos_estimados)), 0)
                  FROM rutinas
                 WHERE usuario_id = $1 AND estado = 'completada' AND fecha = $2::date)::int AS min_rut_hoy`,
            [id, fecha])
    ]);

    const p = perfil.rows[0] || {};
    const a = act.rows[0];
    let minutosSemana = Math.round((a.seg_act / 60 + a.seg_rut / 60 + a.min_rut) / 4);
    let fuenteActividad = "registrada";
    // Sin historial todavía, se usa lo que la persona dijo que va a
    // entrenar, y se dice que es eso: una estimación, no un registro.
    if (minutosSemana === 0 && p.dias_por_semana) {
        minutosSemana = Number(p.dias_por_semana) * Number(p.minutos_sesion || 45);
        fuenteActividad = "declarada";
    }

    const pesoKg = peso.rowCount ? Number(peso.rows[0].peso_kg) : null;
    // Pesas: alrededor de 5 MET. kcal = MET × kg × horas.
    const kcalPesas = pesoKg ? Math.round(5 * pesoKg * (a.min_rut_hoy / 60)) : 0;

    const planRow = plan.rows[0] || null;
    return {
        entrada: {
            sexo: p.sexo, peso_kg: pesoKg, altura_cm: p.altura_cm != null ? Number(p.altura_cm) : null,
            fecha_nacimiento: p.fecha_nacimiento, objetivo: p.objetivo,
            condiciones: condiciones.rows, minutos_semana: minutosSemana,
            plan_profesional: planRow
        },
        plan: planRow,
        fuenteActividad,
        ejercicioKcal: a.kcal_act_hoy + kcalPesas
    };
}

/* ── Referencia y balance del día ─────────────────────────────────── */

/**
 * Todo lo de la comida de un día. Lo usan esta pantalla y la de Hoy, para
 * que las calorías que quedan sean el mismo número en las dos.
 */
async function diaNutricion(usuarioId, fecha) {
    const [persona, comidas] = await Promise.all([
        datosDePersona(usuarioId, fecha),
        pool.query(
            `SELECT id, id_local, momento, nombre, gramos, kcal, proteina_g, carbohidratos_g,
                    grasa_g, origen, codigo_barras, creada_en
               FROM comidas WHERE usuario_id = $1 AND fecha = $2::date
              ORDER BY creada_en`, [usuarioId, fecha])
    ]);

    const recomendacion = recomendar(persona.entrada, new Date(fecha + "T12:00:00"));
    const suma = (k) => Math.round(comidas.rows.reduce((t, c) => t + Number(c[k] || 0), 0) * 10) / 10;
    const consumido = {
        kcal: suma("kcal"), proteina_g: suma("proteina_g"),
        carbohidratos_g: suma("carbohidratos_g"), grasa_g: suma("grasa_g")
    };

    return {
        fecha,
        recomendacion,
        actividad_fuente: persona.fuenteActividad,
        ejercicio_kcal: persona.ejercicioKcal,
        consumido,
        balance: recomendacion.ok
            ? balanceDia({ objetivo_kcal: recomendacion.objetivo_kcal,
                           consumido_kcal: consumido.kcal,
                           ejercicio_kcal: persona.ejercicioKcal })
            : null,
        comidas: comidas.rows
    };
}

router.get("/dia", async (req, res) => {
    const fecha = fechaValida(req.query.fecha) || hoyEnZona();
    try {
        res.json(await diaNutricion(req.usuario.id, fecha));
    } catch (err) {
        responderError(res, err, "NUTRICION dia", "No se pudo armar la referencia del día.");
    }
});

/* ── Diario de comidas ────────────────────────────────────────────── */

router.post("/comidas", async (req, res) => {
    const b = req.body || {};
    const nombre = String(b.nombre || "").trim().slice(0, 120);
    const fecha = fechaValida(b.fecha);
    const momento = MOMENTOS.includes(b.momento) ? b.momento : null;
    const kcal = Number(b.kcal);
    const origen = ORIGENES.includes(b.origen) ? b.origen : "manual";
    const idLocal = b.id_local ? String(b.id_local).slice(0, 60) : null;

    if (!nombre) return res.status(400).json({ message: "Escribí qué comiste." });
    if (!fecha) return res.status(400).json({ message: "La fecha no es válida." });
    if (!momento) return res.status(400).json({ message: "Elegí si fue desayuno, almuerzo, cena o merienda." });
    if (!Number.isInteger(kcal) || kcal < 0 || kcal > 5000) {
        return res.status(400).json({ message: "Las calorías tienen que ser un número entre 0 y 5000." });
    }
    const gramos = numeroOpcional(b.gramos, 5000);
    const prot = numeroOpcional(b.proteina_g, 500);
    const carb = numeroOpcional(b.carbohidratos_g, 1000);
    const grasa = numeroOpcional(b.grasa_g, 500);
    if ([gramos, prot, carb, grasa].some(Number.isNaN)) {
        return res.status(400).json({ message: "Algún número no es válido." });
    }
    const codigo = b.codigo_barras && /^\d{6,20}$/.test(String(b.codigo_barras)) ? String(b.codigo_barras) : null;

    try {
        const r = await pool.query(
            `INSERT INTO comidas (id_local, usuario_id, fecha, momento, nombre, gramos, kcal,
                                  proteina_g, carbohidratos_g, grasa_g, origen, codigo_barras)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
             ON CONFLICT (usuario_id, id_local) DO NOTHING
             RETURNING *`,
            [idLocal, req.usuario.id, fecha, momento, nombre, gramos, kcal, prot, carb, grasa, origen, codigo]
        );
        if (r.rowCount) return res.status(201).json({ comida: r.rows[0] });

        // Ya estaba: es un reenvío del teléfono, no una comida nueva.
        const ya = await pool.query("SELECT * FROM comidas WHERE usuario_id = $1 AND id_local = $2",
                                    [req.usuario.id, idLocal]);
        res.json({ comida: ya.rows[0], duplicada: true });
    } catch (err) {
        responderError(res, err, "NUTRICION guardar", "No se pudo guardar la comida.");
    }
});

router.delete("/comidas/:id", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Comida no válida." });
    try {
        const r = await pool.query("DELETE FROM comidas WHERE id = $1 AND usuario_id = $2 RETURNING id",
                                   [id, req.usuario.id]);
        if (!r.rowCount) return res.status(404).json({ message: "No se encontró esa comida." });
        res.json({ ok: true });
    } catch (err) {
        responderError(res, err, "NUTRICION borrar", "No se pudo borrar la comida.");
    }
});

/* ── Plan del nutricionista ───────────────────────────────────────── */

router.get("/plan", async (req, res) => {
    try {
        const r = await pool.query("SELECT * FROM planes_nutricion WHERE usuario_id = $1", [req.usuario.id]);
        res.json({ plan: r.rows[0] || null });
    } catch (err) {
        responderError(res, err, "NUTRICION plan", "No se pudo leer el plan.");
    }
});

router.put("/plan", async (req, res) => {
    const b = req.body || {};
    const entero = (v, min, max) => {
        if (v === undefined || v === null || v === "") return null;
        const n = Number(v);
        return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
    };
    const kcal = entero(b.kcal, 800, 6000);
    if (kcal === null || Number.isNaN(kcal)) {
        return res.status(400).json({ message: "Las calorías del plan tienen que estar entre 800 y 6000." });
    }
    const prot = entero(b.proteina_g, 0, 500);
    const carb = entero(b.carbohidratos_g, 0, 1000);
    const grasa = entero(b.grasa_g, 0, 400);
    const agua = entero(b.agua_ml, 0, 10000);
    if ([prot, carb, grasa, agua].some(Number.isNaN)) {
        return res.status(400).json({ message: "Algún número del plan no es válido." });
    }
    const profesional = b.profesional ? String(b.profesional).trim().slice(0, 120) : null;
    const notas = b.notas ? String(b.notas).trim().slice(0, 1000) : null;

    try {
        const r = await pool.query(
            `INSERT INTO planes_nutricion (usuario_id, kcal, proteina_g, carbohidratos_g, grasa_g,
                                           agua_ml, profesional, notas, actualizado_en)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
             ON CONFLICT (usuario_id) DO UPDATE SET
               kcal = EXCLUDED.kcal, proteina_g = EXCLUDED.proteina_g,
               carbohidratos_g = EXCLUDED.carbohidratos_g, grasa_g = EXCLUDED.grasa_g,
               agua_ml = EXCLUDED.agua_ml, profesional = EXCLUDED.profesional,
               notas = EXCLUDED.notas, actualizado_en = NOW()
             RETURNING *`,
            [req.usuario.id, kcal, prot, carb, grasa, agua, profesional, notas]
        );
        res.json({ plan: r.rows[0] });
    } catch (err) {
        responderError(res, err, "NUTRICION guardar plan", "No se pudo guardar el plan.");
    }
});

router.delete("/plan", async (req, res) => {
    try {
        await pool.query("DELETE FROM planes_nutricion WHERE usuario_id = $1", [req.usuario.id]);
        res.json({ ok: true });
    } catch (err) {
        responderError(res, err, "NUTRICION borrar plan", "No se pudo quitar el plan.");
    }
});

module.exports = router;
module.exports.diaNutricion = diaNutricion;
module.exports.fechaValida = fechaValida;

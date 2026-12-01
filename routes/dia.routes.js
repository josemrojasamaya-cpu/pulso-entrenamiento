const express = require("express");
const pool = require("../config/db");
const { hoyEnZona } = require("../lib/fecha");
const { requiereSesion } = require("../middleware/auth");
const { responderError } = require("../lib/errores");
const { cargasPorDia, semaforo, validarChequeo, disponibilidad, ajusteDelDia } = require("../lib/carga");
const { diaNutricion, fechaValida } = require("./nutricion.routes");

/**
 * El día de un vistazo: lo que alimenta la pantalla Hoy.
 *
 * Cuatro anillos (actividad, calorías, agua y sueño), el semáforo de
 * carga y «¿Cómo amaneciste?». Juntarlos en una sola consulta evita que la
 * pantalla haga cinco pedidos al abrir, que en un gimnasio con mala señal
 * es la diferencia entre ver el día o ver un spinner.
 */
const router = express.Router();
router.use(requiereSesion);

const hoyDe = (q) => fechaValida(q) || hoyEnZona();

/** Carga de las últimas cuatro semanas, para el semáforo.
 *
 *  La carga de pesas sale de las series registradas, no de las sesiones
 *  cerradas con «Terminar sesión»: mucha gente anota las series y nunca
 *  toca ese botón, y con eso el semáforo decía «sin datos» a alguien con
 *  meses de entrenamiento. Cada serie cuenta como tres minutos (trabajo
 *  más descanso), con un tope de tres horas por día. */
async function semaforoDe(usuarioId, fecha) {
    const [sesiones, actividades] = await Promise.all([
        pool.query(
            `SELECT (realizada_en::date)::text AS fecha,
                    LEAST(COUNT(*) * 3, 180)::int AS minutos,
                    AVG(rpe) AS rpe_medio
               FROM series
              WHERE usuario_id = $1
                AND realizada_en::date > $2::date - 28 AND realizada_en::date <= $2::date
              GROUP BY realizada_en::date`, [usuarioId, fecha]),
        pool.query(
            `SELECT (inicio::date)::text AS fecha, (segundos / 60)::int AS minutos, intensidad
               FROM actividades
              WHERE usuario_id = $1 AND inicio::date > $2::date - 28 AND inicio::date <= $2::date`,
            [usuarioId, fecha])
    ]);
    const s = sesiones.rows.map(x => ({ ...x, rpe_medio: x.rpe_medio != null ? Number(x.rpe_medio) : null }));
    return semaforo(cargasPorDia(s, actividades.rows), fecha);
}

router.get("/resumen", async (req, res) => {
    const fecha = hoyDe(req.query.fecha);
    const id = req.usuario.id;
    try {
        const [perfil, agua, sueno, act, rut, chequeo, sem, comida] = await Promise.all([
            pool.query("SELECT minutos_sesion, meta_agua_ml FROM perfiles WHERE usuario_id = $1", [id]),
            pool.query("SELECT COALESCE(SUM(ml), 0)::int AS total FROM hidratacion WHERE usuario_id = $1 AND fecha = $2::date",
                       [id, fecha]),
            // La noche que termina hoy: se registra con la fecha de ayer o de hoy.
            pool.query(
                `SELECT valor FROM biometria
                  WHERE usuario_id = $1 AND tipo = 'sueno_min'
                    AND medido_en::date BETWEEN $2::date - 1 AND $2::date
                  ORDER BY medido_en DESC LIMIT 1`, [id, fecha]),
            pool.query("SELECT COALESCE(SUM(segundos), 0)::int AS seg FROM actividades WHERE usuario_id = $1 AND inicio::date = $2::date",
                       [id, fecha]),
            pool.query(
                `SELECT COALESCE(SUM(LEAST(EXTRACT(EPOCH FROM (terminada_en - iniciada_en)) / 60, 180)), 0)::int AS min
                   FROM rutinas
                  WHERE usuario_id = $1 AND fecha = $2::date
                    AND iniciada_en IS NOT NULL AND terminada_en > iniciada_en`, [id, fecha]),
            pool.query("SELECT sueno, energia, dolor, estres, puntaje FROM chequeos WHERE usuario_id = $1 AND fecha = $2::date",
                       [id, fecha]),
            semaforoDe(id, fecha),
            diaNutricion(id, fecha)
        ]);

        const p = perfil.rows[0] || {};
        const ch = chequeo.rows[0] || null;
        const r = comida.recomendacion;

        res.json({
            fecha,
            anillos: {
                actividad: { minutos: Math.round(act.rows[0].seg / 60) + rut.rows[0].min,
                             meta: Number(p.minutos_sesion) || 30 },
                calorias: r.ok
                    ? { restantes: comida.balance.restante, objetivo: r.objetivo_kcal, consumidas: comida.consumido.kcal }
                    : { restantes: null, falta: r.faltan },
                agua: { ml: agua.rows[0].total, meta: Number(p.meta_agua_ml) || 2500 },
                sueno: { horas: sueno.rowCount ? Math.round(Number(sueno.rows[0].valor) / 6) / 10 : null, meta: 7 }
            },
            semaforo: sem,
            chequeo: ch,
            ajuste: ch ? ajusteDelDia({ chequeo: ch, semaforo: sem }) : ajusteDelDia({ semaforo: sem })
        });
    } catch (err) {
        responderError(res, err, "DIA resumen", "No se pudo armar el resumen del día.");
    }
});

router.post("/chequeo", async (req, res) => {
    const b = req.body || {};
    const fecha = fechaValida(b.fecha);
    if (!fecha) return res.status(400).json({ message: "La fecha no es válida." });
    const c = validarChequeo(b);
    if (!c) return res.status(400).json({ message: "Cada respuesta tiene que ir de 1 a 5." });
    const puntaje = disponibilidad(c);

    try {
        await pool.query(
            `INSERT INTO chequeos (usuario_id, fecha, sueno, energia, dolor, estres, puntaje)
             VALUES ($1,$2,$3,$4,$5,$6,$7)
             ON CONFLICT (usuario_id, fecha) DO UPDATE SET
               sueno = EXCLUDED.sueno, energia = EXCLUDED.energia, dolor = EXCLUDED.dolor,
               estres = EXCLUDED.estres, puntaje = EXCLUDED.puntaje, creado_en = NOW()`,
            [req.usuario.id, fecha, c.sueno, c.energia, c.dolor, c.estres, puntaje]
        );
        const sem = await semaforoDe(req.usuario.id, fecha);
        res.json({ chequeo: { ...c, puntaje }, semaforo: sem, ajuste: ajusteDelDia({ chequeo: c, semaforo: sem }) });
    } catch (err) {
        responderError(res, err, "DIA chequeo", "No se pudo guardar cómo amaneciste.");
    }
});

module.exports = router;

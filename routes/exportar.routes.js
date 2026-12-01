const express = require("express");
const pool = require("../config/db");
const { hoyEnZona } = require("../lib/fecha");
const { requiereSesion } = require("../middleware/auth");
const { responderError } = require("../lib/errores");

/**
 * «Tus datos son tuyos y podés llevártelos.»
 *
 * La página de descarga lo prometía desde agosto de 2026 y la aplicación
 * no tenía cómo cumplirlo. Esta ruta devuelve en un solo archivo JSON todo
 * lo que Pulso guarda de la persona que lo pide, y nada de nadie más.
 *
 * Lo que NO va: la contraseña (ni siquiera cifrada) y datos de otras
 * personas (de un grupo sólo va la pertenencia, no los demás miembros).
 * Las fotos de progreso van completas: son de la persona.
 */
const router = express.Router();
router.use(requiereSesion);

// Cada sección con su consulta. Todas filtran por la persona que pide.
const SECCIONES = [
    ["cuenta", `SELECT id, username, nombre, email, telefono, rol, plan, plan_vence,
                       codigo_invitacion, activo, ultimo_acceso, creado_en
                  FROM usuarios WHERE id = $1`],
    ["consentimientos", "SELECT * FROM consentimientos WHERE usuario_id = $1 ORDER BY 1"],
    ["perfil", "SELECT * FROM perfiles WHERE usuario_id = $1"],
    ["condiciones_de_salud", "SELECT * FROM condiciones WHERE usuario_id = $1 ORDER BY 1"],
    ["medidas", "SELECT * FROM mediciones WHERE usuario_id = $1 ORDER BY fecha"],
    ["rutinas", `SELECT r.*, COALESCE(json_agg(re.* ORDER BY re.orden) FILTER (WHERE re.id IS NOT NULL), '[]') AS ejercicios
                   FROM rutinas r LEFT JOIN rutina_ejercicios re ON re.rutina_id = r.id
                  WHERE r.usuario_id = $1 GROUP BY r.id ORDER BY r.fecha`],
    ["series", "SELECT * FROM series WHERE usuario_id = $1 ORDER BY realizada_en"],
    ["actividades", `SELECT a.*, rec.puntos AS recorrido
                       FROM actividades a LEFT JOIN recorridos rec ON rec.actividad_id = a.id
                      WHERE a.usuario_id = $1 ORDER BY a.inicio`],
    ["biometria", "SELECT * FROM biometria WHERE usuario_id = $1 ORDER BY medido_en"],
    ["hidratacion", "SELECT * FROM hidratacion WHERE usuario_id = $1 ORDER BY registrado"],
    ["comidas", "SELECT * FROM comidas WHERE usuario_id = $1 ORDER BY fecha, creada_en"],
    ["plan_de_nutricionista", "SELECT * FROM planes_nutricion WHERE usuario_id = $1"],
    ["como_amaneciste", "SELECT * FROM chequeos WHERE usuario_id = $1 ORDER BY fecha"],
    ["mesociclos", "SELECT * FROM mesociclos WHERE usuario_id = $1 ORDER BY 1"],
    ["puntos", "SELECT * FROM puntos WHERE usuario_id = $1 ORDER BY fecha"],
    ["dispositivos", "SELECT * FROM dispositivos WHERE usuario_id = $1 ORDER BY 1"],
    ["grupos", `SELECT g.id, g.nombre, gm.* FROM grupo_miembros gm JOIN grupos g ON g.id = gm.grupo_id
                 WHERE gm.usuario_id = $1`],
    ["fotos_de_progreso", "SELECT * FROM fotos WHERE usuario_id = $1 ORDER BY fecha"]
];

router.get("/", async (req, res) => {
    const id = req.usuario.id;
    const datos = {
        aplicacion: "Pulso",
        exportado_en: new Date().toISOString(),
        nota: "Todo lo que Pulso guarda de tu cuenta. Es tuyo: podés guardarlo, llevarlo a otra aplicación o pedir que se borre."
    };
    try {
        for (const [nombre, sql] of SECCIONES) {
            try {
                const r = await pool.query(sql, [id]);
                datos[nombre] = nombre === "cuenta" || nombre === "perfil" || nombre === "plan_de_nutricionista"
                    ? (r.rows[0] || null) : r.rows;
            } catch (err) {
                // Una tabla que falta (una base vieja sin migrar) no tiene que
                // impedir descargar todo lo demás. Se dice cuál faltó.
                if (err.code === "42P01" || err.code === "42703") {
                    console.warn(`[EXPORTAR] sección ${nombre} no disponible:`, err.message);
                    datos[nombre] = { no_disponible: true };
                } else {
                    throw err;
                }
            }
        }
        const nombreArchivo = `pulso-mis-datos-${hoyEnZona()}.json`;
        res.set("Content-Disposition", `attachment; filename="${nombreArchivo}"`);
        res.set("Cache-Control", "no-store");
        res.json(datos);
    } catch (err) {
        responderError(res, err, "EXPORTAR", "No se pudieron reunir tus datos. Probá de nuevo.");
    }
});

module.exports = router;

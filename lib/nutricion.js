/**
 * lib/nutricion.js — recomendaciones generales de energía, proteína y agua.
 *
 * Pulso NO es un nutricionista y este módulo no arma dietas. Da rangos
 * generales, de los que publica cualquier guía de salud pública, para que
 * la persona tenga una referencia mientras entrena. Cada respuesta lleva
 * el aviso de que lo recomendable es ir donde un profesional.
 *
 * Las mismas tres decisiones que las reglas de salud (lib/salud.js):
 *
 *   1. **Deterministas.** Una persona embarazada o con diabetes no puede
 *      recibir un número que cambia entre dos ejecuciones. Nada de esto
 *      sale de un modelo de lenguaje.
 *   2. **Manda la restricción más severa.** Si una condición prohíbe el
 *      déficit y el objetivo es perder grasa, no hay déficit.
 *   3. **Si hay un plan de un nutricionista, manda el plan.** Pulso lo
 *      sigue tal cual y no lo corrige: contradecir a un profesional que
 *      conoce a la persona sería peor que no decir nada.
 */

/** Ajuste de energía por objetivo, como fracción del mantenimiento. */
const AJUSTE_OBJETIVO = {
    perder_grasa:  -0.20,
    ganar_musculo: +0.10,
    fuerza:        +0.05,
    resistencia:    0.00,
    salud:          0.00
};

/** Topes del ajuste en kcal: un déficit o superávit más grande que esto
 *  ya no es una recomendación general, es una dieta. */
const DEFICIT_MAXIMO = 700;
const SUPERAVIT_MAXIMO = 350;

/** Proteína en gramos por kilo, por objetivo. Rangos de la literatura de
 *  nutrición deportiva para adultos sanos. */
const PROTEINA_G_KG = {
    perder_grasa:  [1.8, 2.2],
    ganar_musculo: [1.6, 2.2],
    fuerza:        [1.6, 2.0],
    resistencia:   [1.4, 1.8],
    salud:         [1.2, 1.6]
};

/** Pisos absolutos de energía. Por debajo de esto ninguna recomendación
 *  general es segura sin supervisión. */
const PISO_KCAL = { Femenino: 1200, Masculino: 1500, otro: 1350 };

/** Qué hace cada condición con la recomendación. Las que no aparecen no
 *  cambian la energía, pero igual se avisa que la consulten. */
const REGLAS_CONDICION = {
    embarazo: {
        sinDeficit: true, profesional: true,
        aviso: "En el embarazo no se busca bajar de peso. Las necesidades las define tu médico o tu nutricionista."
    },
    diabetes: {
        deficitMaximo: 0.15, profesional: true,
        aviso: "Con diabetes, cuánto y cuándo comer carbohidratos depende de tu tratamiento. Coordinalo con tu médico o nutricionista."
    },
    cardiopatia: {
        deficitMaximo: 0.15, profesional: true,
        aviso: "Algunas condiciones del corazón limitan el sodio o los líquidos. Antes de cambiar lo que comés, consultalo con tu cardiólogo."
    },
    hipertension: {
        profesional: false,
        aviso: "Con hipertensión, la recomendación general es menos de 5 g de sal al día (una cucharadita), incluida la de los productos empacados."
    },
    obesidad: {
        profesional: true,
        aviso: "Con sobrepeso importante, un acompañamiento profesional hace mucho más que cualquier cálculo general."
    }
};

const AVISO_GENERAL =
    "Pulso no es nutricionista. Estos números son una referencia general para acompañar tu " +
    "entrenamiento, no una dieta. Lo recomendable es que un nutricionista arme tu plan; si ya " +
    "tenés uno, cargalo en Pulso y la aplicación lo va a seguir.";

function edadEn(fechaNacimiento, hoy = new Date()) {
    if (!fechaNacimiento) return null;
    const n = new Date(fechaNacimiento);
    if (isNaN(n)) return null;
    let e = hoy.getFullYear() - n.getFullYear();
    const m = hoy.getMonth() - n.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < n.getDate())) e--;
    return e;
}

/**
 * Gasto en reposo, fórmula de Mifflin-St Jeor: la que mejor estima en
 * adultos según las revisiones comparativas. Sin sexo declarado se usa
 * el punto medio, en vez de suponer uno.
 */
function metabolismoBasal({ sexo, peso_kg, altura_cm, edad }) {
    const base = 10 * peso_kg + 6.25 * altura_cm - 5 * edad;
    if (sexo === "Masculino") return base + 5;
    if (sexo === "Femenino") return base - 161;
    return base - 78;
}

/**
 * Factor de actividad a partir de lo que la persona entrena DE VERDAD
 * (minutos por semana), no de lo que dice que entrena. Es la diferencia
 * con las calculadoras de internet, que preguntan "¿sos muy activo?" y
 * todo el mundo contesta que sí.
 */
function factorActividad(minutosSemana) {
    const m = Number(minutosSemana) || 0;
    if (m < 60)  return { factor: 1.2,   nivel: "sedentario" };
    if (m < 150) return { factor: 1.375, nivel: "ligero" };
    if (m < 300) return { factor: 1.55,  nivel: "moderado" };
    if (m < 450) return { factor: 1.725, nivel: "alto" };
    return { factor: 1.9, nivel: "muy alto" };
}

const redondear = (n, a = 10) => Math.round(n / a) * a;

/**
 * Recomendación del día.
 *
 * @param {object} p
 *   sexo, peso_kg, altura_cm, fecha_nacimiento (o edad), objetivo,
 *   condiciones: [{ codigo }], minutos_semana (entrenamiento real),
 *   plan_profesional: { kcal, proteina_g, carbohidratos_g, grasa_g,
 *                       agua_ml, profesional } — opcional
 */
function recomendar(p = {}, hoy = new Date()) {
    const peso = Number(p.peso_kg);
    const altura = Number(p.altura_cm);
    const edad = p.edad != null ? Number(p.edad) : edadEn(p.fecha_nacimiento, hoy);

    const faltan = [];
    if (!(peso >= 25 && peso <= 400)) faltan.push("peso");
    if (!(altura >= 100 && altura <= 250)) faltan.push("altura");
    if (!(edad >= 10 && edad <= 110)) faltan.push("fecha de nacimiento");
    if (faltan.length) {
        return {
            ok: false,
            faltan,
            mensaje: `Para darte una referencia hace falta tu ${faltan.join(", ")}. Lo podés completar en tu perfil.`,
            aviso_general: AVISO_GENERAL
        };
    }

    const codigos = new Set((p.condiciones || []).map(c => c.codigo || c));
    const avisos = [];
    let requiereProfesional = false;

    // ── Con plan de un profesional, manda el plan ──────────────────────
    const plan = p.plan_profesional;
    if (plan && Number(plan.kcal) > 0) {
        return {
            ok: true,
            fuente: "nutricionista",
            profesional: plan.profesional || null,
            objetivo_kcal: Math.round(Number(plan.kcal)),
            proteina_g: plan.proteina_g != null ? { min: +plan.proteina_g, max: +plan.proteina_g } : null,
            carbohidratos_g: plan.carbohidratos_g != null ? +plan.carbohidratos_g : null,
            grasa_g: plan.grasa_g != null ? { min: +plan.grasa_g, max: +plan.grasa_g } : null,
            agua_ml: plan.agua_ml != null ? +plan.agua_ml : redondear(peso * 35, 50),
            avisos: ["Estos objetivos vienen del plan de tu nutricionista. Pulso los sigue tal cual."],
            requiere_profesional: false,
            aviso_general: AVISO_GENERAL
        };
    }

    const imc = peso / Math.pow(altura / 100, 2);
    const basal = metabolismoBasal({ sexo: p.sexo, peso_kg: peso, altura_cm: altura, edad });
    const actividad = factorActividad(p.minutos_semana);
    const mantenimiento = basal * actividad.factor;

    const objetivo = AJUSTE_OBJETIVO[p.objetivo] !== undefined ? p.objetivo : "salud";
    let ajuste = AJUSTE_OBJETIVO[objetivo];

    // ── Restricciones: manda la más severa ─────────────────────────────
    const motivosSinDeficit = [];
    if (edad < 18) motivosSinDeficit.push("Siendo menor de edad, no se recomienda buscar déficit sin un profesional.");
    if (imc < 18.5) motivosSinDeficit.push("Tu peso ya está por debajo del rango saludable para tu altura: no conviene bajar más.");
    for (const c of codigos) {
        const r = REGLAS_CONDICION[c];
        if (!r) continue;
        if (r.sinDeficit) motivosSinDeficit.push(r.aviso);
        else avisos.push(r.aviso);
        if (r.profesional) requiereProfesional = true;
        if (ajuste < 0 && r.deficitMaximo != null) ajuste = Math.max(ajuste, -r.deficitMaximo);
    }
    if (edad < 18) requiereProfesional = true;
    if (motivosSinDeficit.length) {
        if (ajuste < 0) ajuste = 0;
        avisos.unshift(...motivosSinDeficit);
        requiereProfesional = true;
    }

    let deltaKcal = mantenimiento * ajuste;
    deltaKcal = Math.max(-DEFICIT_MAXIMO, Math.min(SUPERAVIT_MAXIMO, deltaKcal));

    const piso = Math.max(PISO_KCAL[p.sexo] || PISO_KCAL.otro, basal);
    let objetivoKcal = mantenimiento + deltaKcal;
    if (objetivoKcal < piso) {
        objetivoKcal = piso;
        avisos.push("La referencia se dejó en el mínimo seguro: comer menos que esto no se recomienda sin supervisión.");
    }

    // ── Proteína ───────────────────────────────────────────────────────
    // Con sobrepeso importante se calcula sobre el peso que correspondería
    // a un IMC de 25: con el peso total, la cifra sale absurda (más de
    // 250 g al día para alguien de 130 kg).
    const pesoReferencia = imc > 30 ? 25 * Math.pow(altura / 100, 2) : peso;
    const [pMin, pMax] = PROTEINA_G_KG[objetivo];
    const proteina = { min: redondear(pesoReferencia * pMin, 5), max: redondear(pesoReferencia * pMax, 5) };

    // ── Grasa: 25–35 % de la energía; carbohidratos: lo que queda ──────
    const grasa = { min: redondear(objetivoKcal * 0.25 / 9, 5), max: redondear(objetivoKcal * 0.35 / 9, 5) };
    const protMedia = (proteina.min + proteina.max) / 2;
    const grasaMedia = (grasa.min + grasa.max) / 2;
    const carbohidratos = Math.max(0, redondear((objetivoKcal - protMedia * 4 - grasaMedia * 9) / 4, 5));

    // ── Agua: 35 ml por kilo, más medio litro por hora entrenada ───────
    const horasDia = (Number(p.minutos_semana) || 0) / 60 / 7;
    const agua = redondear(peso * 35 + horasDia * 500, 50);

    avisos.push("Si tenés enfermedad de los riñones, la proteína y el agua las define tu médico.");

    return {
        ok: true,
        fuente: "pulso",
        imc: Math.round(imc * 10) / 10,
        basal: Math.round(basal),
        actividad: actividad.nivel,
        mantenimiento: redondear(mantenimiento),
        objetivo: objetivo,
        ajuste_kcal: Math.round(objetivoKcal - mantenimiento),
        objetivo_kcal: redondear(objetivoKcal),
        proteina_g: proteina,
        grasa_g: grasa,
        carbohidratos_g: carbohidratos,
        agua_ml: agua,
        avisos,
        requiere_profesional: requiereProfesional,
        aviso_general: AVISO_GENERAL
    };
}

/**
 * Balance del día: lo comido contra el objetivo, sumando lo gastado
 * entrenando. Lo gastado se suma porque el objetivo ya supone un nivel
 * de actividad promedio; sólo cuenta como extra lo que pasa de ese
 * promedio, y por eso se suma la mitad. Sumarlo entero invita a "ganarse"
 * la comida con ejercicio, que es justo el hábito que no conviene.
 */
function balanceDia({ objetivo_kcal, consumido_kcal = 0, ejercicio_kcal = 0 }) {
    const disponible = Math.round(Number(objetivo_kcal) + Number(ejercicio_kcal) * 0.5);
    const consumido = Math.round(Number(consumido_kcal) || 0);
    const restante = disponible - consumido;
    return {
        disponible,
        consumido,
        restante,
        estado: restante >= 0 ? "dentro" : (restante > -200 ? "cerca" : "pasado"),
        porcentaje: disponible > 0 ? Math.min(150, Math.round(consumido / disponible * 100)) : 0
    };
}

/**
 * Calorías de una porción a partir del valor por 100 g (como lo traen
 * las etiquetas y Open Food Facts).
 */
function porPorcion(valorPor100, gramos) {
    const v = Number(valorPor100), g = Number(gramos);
    if (!(v >= 0) || !(g > 0)) return null;
    return Math.round(v * g / 100);
}

/**
 * Cuántos gramos se pueden comer de un producto sin pasarse de las kcal
 * que quedan en el día. Es la respuesta a "¿cuánto me puedo comer de
 * esto?" cuando se escanea un producto.
 */
function porcionQueCabe(kcalPor100, kcalRestantes) {
    const k = Number(kcalPor100), r = Number(kcalRestantes);
    if (!(k > 0)) return null;
    if (!(r > 0)) return 0;
    return Math.floor(r / k * 100 / 5) * 5;
}

module.exports = {
    recomendar, balanceDia, porPorcion, porcionQueCabe,
    metabolismoBasal, factorActividad, edadEn,
    AVISO_GENERAL, REGLAS_CONDICION
};

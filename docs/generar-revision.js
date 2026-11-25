/**
 * docs/generar-revision.js — arma el documento para la revisión profesional.
 *
 * Uso:  node docs/generar-revision.js
 *
 * El documento NO se escribe a mano: sale de las mismas reglas que usa la
 * aplicación (lib/salud.js y lib/nutricion.js). Así, lo que firma el
 * profesional es exactamente lo que el sistema hace, y si una regla
 * cambia, se vuelve a generar y se ve qué cambió. Un documento escrito a
 * mano se desactualiza el primer día que alguien toca el código.
 */
const fs = require("fs");
const path = require("path");
const { CONDICIONES } = require("../lib/salud");
const N = require("../lib/nutricion");

const PATRONES = {
    dominante_cadera: "dominantes de cadera (peso muerto, buenos días, hip thrust con carga)",
    empuje_vertical: "empujes por encima de la cabeza (press militar, fondos profundos)"
};
const pct = (x) => `${Math.round(x * 100)} %`;

let md = `# Pulso · Reglas de salud para revisión profesional

Documento generado automáticamente a partir del código de la aplicación el
${new Date().toISOString().slice(0, 10)}. Lo que se lee acá es exactamente lo que el
sistema aplica.

**Qué se le pide al profesional:** revisar cada regla y marcar si la
aprueba, la aprueba con cambios o no la aprueba. Las observaciones se
incorporan al código y el documento se vuelve a generar.

**Cómo funcionan:**

- Las reglas son **fijas**: no las decide un modelo de inteligencia artificial.
- Ante varias condiciones a la vez, **manda la restricción más severa** de
  cada dimensión (la intensidad más baja, el descanso más largo…).
- El filtro se aplica **antes** de elegir los ejercicios, no después.
- La severidad declarada ajusta los límites: leve los afloja un poco, alta los endurece.
- La aplicación dice en todo momento que **no sustituye a un profesional**.

**Cómo leer cada condición:**

- *Intensidad máxima*: tope del peso sugerido, como porcentaje de la carga máxima estimada.
- *Repeticiones*: rango al que se lleva cada serie.
- *Descanso mínimo*: segundos entre series.
- *Exigencia máxima*: tope de exigencia sistémica por ejercicio, de 1 a 5.

---

## Parte 1 · Entrenamiento: once condiciones

`;

for (const [codigo, c] of Object.entries(CONDICIONES)) {
    const excluye = [];
    if (c.evitarPatrones && c.evitarPatrones.length) excluye.push(...c.evitarPatrones.map(p => PATRONES[p] || p));
    if (c.sinImpacto) excluye.push("saltos y carrera");
    if (c.evitarSupino) excluye.push("ejercicios boca arriba");
    md += `### ${c.nombre}

| Dimensión | Regla |
|---|---|
| Intensidad máxima | ${pct(c.intensidadMax)} |
| Repeticiones | ${c.repMin} a ${c.repMax} |
| Descanso mínimo | ${c.descansoMin} s |
| Exigencia máxima | ${c.exigenciaMax} de 5 |
| Se excluyen | ${excluye.length ? excluye.join("; ") : "nada en particular"} |

Avisos que lee la persona antes de entrenar:

${c.avisos.map(a => `- ${a}`).join("\n")}

**Revisión:** ☐ Aprobada  ☐ Aprobada con cambios  ☐ No aprobada

Observaciones: ______________________________________________

`;
}

md += `---

## Parte 2 · Alimentación: referencias generales

Pulso **no es nutricionista** y no arma dietas. Da referencias generales y
recomienda siempre ir donde un profesional. Si la persona carga el plan de
su nutricionista, la aplicación sigue ese plan y no lo corrige.

| Regla | Valor |
|---|---|
| Gasto en reposo | Mifflin-St Jeor (sin sexo declarado, punto medio) |
| Actividad | Según los minutos entrenados de verdad en las últimas cuatro semanas |
| Déficit para perder grasa | 20 % del mantenimiento, máximo 700 kcal |
| Superávit para ganar músculo | 10 % del mantenimiento, máximo 350 kcal |
| Piso de energía | 1200 kcal (mujeres), 1500 kcal (hombres), nunca debajo del gasto en reposo |
| Proteína | 1,2 a 2,2 g por kilo según el objetivo; con IMC mayor a 30, sobre el peso de un IMC de 25 |
| Grasa | 25 a 35 % de la energía |
| Agua | 35 ml por kilo, más 500 ml por hora entrenada |

Situaciones en que **no se recomienda déficit** y se pide un profesional:
embarazo, menores de 18 años e IMC por debajo de 18,5.

Condiciones que cambian la referencia:

${Object.entries(N.REGLAS_CONDICION).map(([c, r]) =>
    `- **${CONDICIONES[c] ? CONDICIONES[c].nombre : c}**: ${r.sinDeficit ? "sin déficit. " : ""}${r.deficitMaximo ? `déficit máximo ${pct(r.deficitMaximo)}. ` : ""}${r.aviso}`).join("\n")}

Aviso que acompaña siempre a la referencia:

> ${N.AVISO_GENERAL}

**Revisión:** ☐ Aprobada  ☐ Aprobada con cambios  ☐ No aprobada

Observaciones: ______________________________________________

---

## Parte 3 · Carga y disponibilidad

- **Semáforo de riesgo de lesión (ACWR):** carga de la última semana contra el
  promedio semanal del último mes (método sRPE). Rojo por encima de 1,5,
  amarillo por encima de 1,3, verde entre 0,8 y 1,3. Se usa sólo para bajar la
  carga y avisar, nunca para prohibir.
- **«¿Cómo amaneciste?»:** sueño, energía, dolor muscular y estrés, de 1 a 5.
  Con disponibilidad baja se reducen las series (hasta 40 %) y el peso (hasta 20 %).
  Con dolor máximo se avisa que puede ser una lesión y que se consulte.

**Revisión:** ☐ Aprobada  ☐ Aprobada con cambios  ☐ No aprobada

Observaciones: ______________________________________________

---

## Datos del profesional

Nombre: ____________________________________________________

Profesión y número de colegiado: ____________________________

Fecha: ______________  Firma: _______________________________

Autorizo que la aplicación diga «reglas revisadas por» seguido de mi nombre
y profesión: ☐ Sí  ☐ No
`;

const destino = path.join(__dirname, "REVISION-PROFESIONAL.md");
fs.writeFileSync(destino, md);
console.log(`Documento generado: ${destino}`);

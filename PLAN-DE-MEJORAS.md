# Plan de correcciones y mejoras · noviembre 2026

Escrito el 21 de noviembre de 2026, al retomar Pulso en una computadora
nueva. Reemplaza en la práctica al plan de agosto (`PLAN.md`), que se
conserva como registro.

**Tres metas, en este orden:**

1. Que Pulso funcione **estable** en el teléfono, hoy y dentro de seis meses.
2. Que pueda **cobrar** cuando llegue el momento, sin rehacer nada.
3. Que quien la vea sepa que la **creó y fundó Jose Miguel Rojas Amaya**.

---

## Lo que se encontró al revisarla

- **La aplicación publicada no deja entrar a nadie.** El servidor de
  Render sigue vivo, pero su base de datos gratuita venció y Render la
  borró (`getaddrinfo ENOTFOUND`). Es lo primero que vería un reclutador.
- **El enlace «Ver funcionando» del README apuntaba a una dirección que
  no existe** (`pulso-entrenamiento.onrender.com`). La real es
  `pulso-82j1.onrender.com`.
- **Quedaban 50 `catch` que se tragaban el error**, pese a que el propio
  README cuenta que ahí morían los defectos. Algunos hacían perder puntos
  sin que nadie se enterara.
- **Tres avisos de seguridad** en piezas de Express (`body-parser`,
  `proxy-addr`, `qs`).
- Lo bueno: las **149 comprobaciones sin base de datos pasan** con Node 26,
  y el código en esta computadora es idéntico al de GitHub.

---

## Fase 0 · Que vuelva a funcionar

- [x] Base de datos nueva en **Neon** (proyecto «Pulso», PostgreSQL 18,
      AWS us-east-2). En vez de dos ramas se usan dos esquemas en la misma
      base: `pulso` para la aplicación publicada y `pulso_dev` para las
      pruebas, que cambian datos. El esquema principal ya tiene las tablas
      y las cuentas de ejemplo.
- [x] Código subido a GitHub y publicado en Render (30/11/2026): la
      aplicación del teléfono ya tiene la versión nueva y muestra «Pulso
      está en mantenimiento» mientras falte la base.
- [ ] **Render apunta a la base nueva** (variable `DATABASE_URL`). Es lo
      único que falta para que el teléfono vuelva a dejar entrar, y lo
      tiene que pegar el dueño: Claude no escribe contraseñas en páginas.
- [x] Copia de seguridad: `npm run respaldo` guarda todas las tablas en un
      JSON en `Desktop\Pulso\respaldos`, fuera del código.
- [x] Revisión de todas las pantallas con datos reales, en tamaño de
      teléfono. Errores encontrados y corregidos: fechas en UTC (desde las
      6 p. m. el modo sesión cargaba la rutina de mañana), el panel del
      entrenador roto desde agosto por `const top`, el modo sesión con
      «undefined», decimales con punto, y el semáforo que ignoraba las series.
- [x] Bienvenida guiada de tres pasos para cuentas nuevas.
- [x] `render.yaml` deja de depender de la base de Render, que vence a los
      treinta días.
- [x] Enlace del README corregido.
- [ ] Verificar en el teléfono: entrar, ver la rutina de hoy, registrar
      una serie sin señal y comprobar que sube al volver la conexión.
- [ ] Correr las 25 comprobaciones de la API contra la rama de desarrollo.

## Fase 1 · Estabilidad y errores

- [x] Actualizar las dependencias con avisos de seguridad.
- [x] Ningún `catch` vacío: cada error queda registrado con su contexto,
      aunque la pantalla siga funcionando.
- [x] **Servidor despierto.** El plan gratuito de Render duerme el
      servidor a los 15 minutos y tarda casi un minuto en despertar. Una
      tarea programada en GitHub (`.github/workflows/despierto.yml`)
      consulta `/api/vivo` cada 10 minutos. Esa ruta no toca la base, así
      Neon duerme cuando nadie usa la aplicación y no se gasta su plan.
- [x] `/api/salud` explica el motivo cuando la base rechaza la conexión
      (antes devolvía el detalle vacío).
- [x] README con el conteo real de pruebas: 174 en seis suites, no 87.
- [x] Límite de intentos (`lib/limitador.js`, 7 pruebas): ocho contraseñas
      mal por cuenta en quince minutos, treinta ingresos por conexión y
      cinco cuentas nuevas por hora. Se revisa antes de comparar la
      contraseña. La dirección se toma de Cloudflare, que no se puede
      falsificar, y no del primer valor de x-forwarded-for, que sí.
- [x] Protecciones en todas las respuestas (`lib/seguridad.js`): nosniff,
      no dejar que otra página meta a Pulso adentro, cámara y micrófono sólo
      para Pulso, HTTPS forzado, y el servidor ya no dice con qué está hecho.
      La política de contenido completa está en modo de sólo aviso, para
      calibrarla en producción antes de exigirla.
- [x] `/api/salud` ya no muestra hacia afuera el nombre interno de la base
      ni cuántas cuentas hay. El detalle se ve desde la propia computadora o
      con la clave `CLAVE_DIAGNOSTICO`.
- [x] **Alarma de caída** (`.github/workflows/vigilancia.yml`): cada seis
      horas revisa la base; si no responde abre un aviso en GitHub y manda
      un correo, y lo cierra sola cuando vuelve. *Empieza a funcionar al
      subirla a GitHub.*
- [ ] Copia de seguridad semanal propia de la base.
- [x] **Exportar todos mis datos** (`/api/exportar` y botón en Perfil): un
      archivo JSON con todo lo de la persona, sin la contraseña ni datos de
      otros. *Falta probarlo con la base.*
- [x] **Aviso de versión nueva y novedades**: cuando el service worker nuevo
      toma el control, la app avisa «Pulso se actualizó»; la ventana de
      novedades sale una vez por versión (no a cuentas nuevas), y en Perfil
      se ve la versión con un botón para buscar actualizaciones.
- [x] **Error de agosto encontrado**: el modo sesión leía `repeticiones`,
      `peso_sugerido` y `musculo`, que el servidor no manda (manda
      `rep_min`/`rep_max`, `peso_sugerido_kg` y `grupo`). Mostraba
      «undefined» y arrancaba el peso en cero. Ahora se traducen al llegar.
- [x] Cinco `catch` más que sólo tenían un comentario adentro.
- [ ] Recorrer cada pantalla en tamaño de teléfono buscando errores.
- [ ] **Auditoría con agentes** (detallada en `PLAN.md`): dinero y
      permisos, datos de otras personas, uso real durante semanas, y un
      juez aparte que no hereda el razonamiento de los tres.
- [ ] Prueba de carga: varias personas sincronizando a la vez.

## Fase 2 · Presentación y marca del fundador

- [x] Portada de la aplicación con una sección clara de **creador y
      fundador**, más visible y con enlace a su portafolio.
- [x] Página de descarga con una sección «Quién está detrás».
- [x] Metadatos para buscadores: autor, fundador y datos estructurados
      (schema.org), para que Google asocie el nombre con la aplicación.
- [x] Vista previa al compartir por WhatsApp con el nombre del creador.
- [ ] Fondos más vistosos y combinaciones de paleta y fondo ya armadas
      (pendiente de agosto).
- [ ] Capturas nuevas en el README.

## Fase 3 · Cobros, cuando llegue el momento

El modelo: **cobrar desde la página web, no dentro de la APK**, para no
pagarle 15% a Google.

- [ ] Confirmar **Lemon Squeezy** desde Costa Rica. Su lista oficial de
      países incluye a Costa Rica para depósito bancario; falta abrir la
      cuenta y ver qué pide para verificar identidad. Alternativas en
      orden: Polar.sh, Paddle, Gumroad.
- [ ] Ruta que recibe el aviso de pago (*webhook*) y **verifica la
      firma**. Sin esa verificación, cualquiera podría mandar un «pago
      confirmado» falso.
- [ ] El pago hace lo mismo que un cupón: la infraestructura ya existe.
- [ ] Probar todo en modo de prueba antes de cobrar un solo colón.
- [ ] Pantalla «Mi plan»: qué incluye, cuándo vence y cómo renovar.

## Fase 4 · Lo que la separa de las demás

- [ ] **Riesgo de lesión (ACWR)**: compara la carga de la última semana
      con la del último mes y avisa cuando sube demasiado rápido.
- [ ] **Cuestionario de disponibilidad**: cómo dormiste, cuánto te duele,
      cuánta energía tenés, y la rutina de hoy se ajusta.
- [ ] **Inglés**, porque ya hay una persona usándola en Estados Unidos.

## Fase 6 · Nutrición y balance (pedido el 21/11/2026)

**Principio:** Pulso no es nutricionista. Da referencias generales, nunca
una dieta, y en cada pantalla recomienda ir donde un profesional. Las
reglas son fijas, como las de salud, y manda la más severa.

- [x] Cálculo base (`lib/nutricion.js`, 22 pruebas): gasto en reposo
      (Mifflin-St Jeor), actividad según lo entrenado de verdad, energía
      por objetivo con topes, proteína, grasa, carbohidratos y agua.
- [x] Seguridad: sin déficit en el embarazo, con bajo peso ni en menores
      de edad; déficit limitado con diabetes o cardiopatía; nunca por
      debajo del mínimo seguro ni del gasto en reposo.
- [x] **Si hay un plan de nutricionista, manda el plan** y Pulso no lo toca.
- [x] Pantalla «Comida» (`comida.html`): referencia del día, diario por
      desayuno, almuerzo, merienda y cena, y balance contra el objetivo y
      el entrenamiento. *Falta probarla con la base conectada.*
- [x] Tabla propia de comidas comunes (`alimentos.js`), empezando por las
      costarricenses: gallo pinto, casado, chifrijo, olla de carne, tamal.
      La búsqueda no se fija en tildes.
- [x] Cargar el plan del nutricionista (calorías, macros, agua e
      indicaciones). *Falta probarlo con la base conectada.*
- [ ] Que el entrenamiento se adapte al plan: con déficit grande, menos
      volumen; con superávit, prioridad a ganar músculo.

## Fase 7 · Escáner de alimentos (todo gratuito)

Tres caminos, del más exacto al más aproximado:

- [ ] **Código de barras** de productos empacados: el teléfono lo lee
      sin internet (BarcodeDetector de Chrome) y los datos salen de
      **Open Food Facts**, una base abierta y gratuita con millones de
      productos. Responde «¿cuánto me puedo comer de esto?» según lo que
      queda del día.
- [ ] **Foto de la etiqueta**: se lee el número de calorías con
      reconocimiento de texto en el propio teléfono (Tesseract.js). La
      persona confirma antes de guardar.
- [ ] **Foto del plato** (un huevo duro, un casado): estimación en el
      teléfono con un modelo gratuito de reconocimiento de comida, más
      una tabla propia de comidas comunes, incluidas las costarricenses.
      Es aproximado y se dice así: la persona elige el alimento y la
      porción. Una versión más precisa con inteligencia artificial de
      pago queda para el plan premium.

## Fase 8 · Relojes y pulseras (todo gratuito)

Lo que hay que saber: una aplicación web no puede leer directamente
Samsung Health, Huawei Salud, Mi Fitness ni Apple Salud. Los caminos
gratuitos que sí existen:

- [ ] **Strava como puente.** Huawei, Amazfit/Zepp, Garmin, Polar,
      Suunto, Coros y Apple Watch (con apps) sincronizan con Strava. Pulso
      recibe cada actividad automáticamente y la cuenta como propia. La
      API de Strava es gratuita.
- [ ] **Health Connect (Android).** Es donde Samsung Health, Mi Fitness,
      Google Fit y Fitbit dejan pasos, pulso, sueño y entrenamientos.
      Exige pasar la APK de envoltorio web a una aplicación Android con
      Capacitor. Gratis, pero es el trabajo más grande de esta fase.
- [x] Archivos GPX, TCX y FIT (ya existe).
- [x] Bandas de pecho por Bluetooth (ya existe).
- [ ] Apple Salud exige una aplicación de iPhone y la cuenta de
      desarrollador de Apple (99 dólares al año): queda para cuando haya
      ingresos.

## Fase 9 · Rediseño profesional

- [x] Pantalla de entrada legible en los temas claros (el título de las
      cuentas de demostración no se veía) y avisos legibles en toda la
      aplicación.
- [x] Aviso claro de «Pulso está en mantenimiento» cuando el servidor no
      llega a la base, en vez de fallar callado.
- [ ] Sistema de diseño: tipografía, espaciado, íconos y componentes
      iguales en todas las pantallas.
- [ ] Pantalla «Hoy» estilo aplicación de salud: anillos de actividad,
      calorías, agua y sueño, con la rutina del día debajo.
- [x] Maquetas aprobadas por el dueño el 21/11/2026 (`Desktop\Pulso\maquetas`).
- [x] Barra inferior nueva: Hoy, Entrenar, Comida, Progreso y Perfil. Salud
      se abre desde Hoy y Grupos desde Progreso.
- [ ] Bienvenida guiada para cuentas nuevas.

## Fase 10 · Las 13 recomendaciones (aprobadas el 21/11/2026)

1. [x] **Entrenador por voz** (`public/voz.js`, 8 pruebas): dice cada serie,
       el peso y el descanso, avisa a los diez segundos y se silencia con un
       toque. Usa la voz del teléfono, gratis y sin internet.
   - [x] **El entrenador que escucha** (`public/oido.js`, 21 pruebas), pedido
         por el dueño el 21/11/2026. Con el micrófono encendido entiende
         «vamos», «ya terminé», «detente», «deme un chance», «un toque más»,
         «no puedo más», «me duele», «saltalo», «súbale/bájele el peso»,
         «cuánto falta» y «terminé por hoy». Ante el dolor para todo y
         ofrece saltar el ejercicio; ante «no puedo más» guarda la serie al
         límite y baja el peso de la siguiente. Las razones quedan anotadas
         en el teléfono y se muestran al final.
   - [ ] Enviar esas razones al servidor y usarlas en la rutina siguiente
         (por ejemplo, un ejercicio que dolió no se repite por unos días).
2. [x] **«¿Cómo amaneciste?»**: cálculo (`lib/carga.js`, 18 pruebas), tabla
       `chequeos`, `/api/dia/chequeo` y ventana en Hoy con cuatro preguntas.
       El ajuste baja series y peso en Hoy y en el modo sesión, una sola
       vez, redondeado a pesos que existen. *El servidor falta probarlo con
       la base; la pantalla se probó con datos de ejemplo.*
3. [x] **Semáforo de riesgo de lesión**: `/api/dia/resumen` y la tarjeta en
       Hoy, junto con los cuatro anillos de la maqueta (actividad, calorías,
       agua y sueño). *Mismo estado: falta la base.*
4. [x] **«¿Por qué esta rutina?»**: ya existía en Hoy.
5. [x] **Comida tica y escáner** (`public/escaner.js`, 14 pruebas): código
       de barras con Open Food Facts, foto de la etiqueta leída en el
       teléfono, y «cuánto podés comer sin pasarte».
6. [x] **Tarjetas para compartir** (`public/compartir.js`): al terminar una
       sesión y desde Progreso, en tamaño de historia, con la marca y la
       firma del creador.
7. [ ] **«Tu año en Pulso»**: necesita la base para juntar los datos.
8. [ ] **Invitá a un amigo**: sobre el sistema de cupones, con la base.
9. [ ] **Retos con premios de aliados**: sobre los retos que ya existen.
10. [ ] **Pulso para gimnasios**: logo y colores del gimnasio, ranking propio
        y QR en la entrada.
11. [ ] **Cobro por SINPE Móvil**: pedido de pago, código que activa el plan
        y aprobación del dueño.
12. [x] **Revisión profesional**: `docs/REVISION-PROFESIONAL.md`, generado
        desde el código con `node docs/generar-revision.js`, con casillas y
        espacio para la firma. Falta conseguir al profesional.
13. [x] **Revisar la marca**: guía en `docs/MARCA.md`. La búsqueda la tiene
        que hacer el dueño (el Registro pide resolver un captcha).

## Fase 5 · Cuentas protegidas

- [ ] Verificación en dos pasos en GitHub, Render, Netlify y Neon.
- [ ] Revisar que no haya secretos en el historial de commits.
- [ ] Segunda copia de la llave de firma de la APK fuera de esta
      computadora.

---

## Lo que sólo puede hacer el dueño

Hay pasos que exigen su cuenta, su contraseña o su identidad:

- Crear la cuenta de Neon y pegar la dirección de la base en Render.
- Abrir la cuenta de cobros y verificar su identidad.
- Activar la verificación en dos pasos.
- Autorizar cada subida a GitHub, Render o Netlify.

Una mejora a la vez, y cada una se prueba antes de pasar a la siguiente.

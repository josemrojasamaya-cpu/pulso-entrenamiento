/**
 * public/oido.js — el entrenador que escucha.
 *
 * En medio de una serie nadie suelta la barra para tocar una pantalla. La
 * persona dice «ya terminé», «deme un chance», «no puedo más» o «me
 * duele», y la sesión responde como respondería un entrenador al lado.
 *
 * Dos partes:
 *
 *   1. `interpretar()` convierte lo que se dijo en una orden. Es una
 *      función pura, con reglas fijas y sin inteligencia artificial: se
 *      puede probar frase por frase, y una orden de seguridad como
 *      «me duele» nunca depende de un modelo que a veces entiende otra
 *      cosa. Reconoce cómo se habla acá: «deme un chance», «un toque
 *      más», «estoy reventado», «dele», «diay».
 *
 *   2. `escuchar()` enciende el micrófono con el reconocimiento de voz del
 *      navegador (Web Speech API). En Chrome lo procesa el servicio de voz
 *      de Google, así que necesita internet; Pulso no guarda el audio ni el
 *      texto. Mientras la propia aplicación habla, lo que se oye se ignora,
 *      para que el entrenador no se responda a sí mismo.
 */
(function () {
  const Reconocedor = window.SpeechRecognition || window.webkitSpeechRecognition;

  function normalizar(t) {
    return String(t || "")
      .toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[¿?¡!.,;:"«»]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const NUMEROS = {
    un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
    nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
    dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20,
    veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
    veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30
  };

  /** El primer número de la frase, en cifras o en palabras. */
  function numeroEn(texto) {
    const t = normalizar(texto);
    const cifra = t.match(/\b(\d{1,3})\b/);
    if (cifra) return Number(cifra[1]);
    for (const palabra of t.split(" ")) if (NUMEROS[palabra] !== undefined) return NUMEROS[palabra];
    return null;
  }

  // Cada orden con sus formas de decirse. El orden de la lista importa:
  // lo de seguridad va primero, para que «me duele, ya no puedo más» se
  // entienda como dolor y no como cansancio.
  const ORDENES = [
    { accion: "dolor", re: /\b(me duele|duele|dolor|me lastime|me lesione|lesion|calambre|tiron|me jale (un|el)|me trone|me safe|me torci)\b/ },
    { accion: "terminar_sesion", re: /\b(por hoy|terminar la sesion|termine la sesion|terminemos la sesion|hasta aqui (llego|llegue|nada mas)?|ya me voy|me voy ya|fin de la sesion|no mas por hoy)\b/ },
    { accion: "no_puedo", re: /\b(no (puedo|aguanto) mas|ya no (puedo|aguanto|doy)|no pude|no pude mas|estoy (muerto|reventado|molido|agotado|frito|destruido)|me rindo|llegue al fallo|al fallo|no doy mas)\b/ },
    { accion: "saltar", re: /\b(salta(lo|r|te)?|saltemos|salte|saltese|pasemos al siguiente|siguiente ejercicio|otro ejercicio|cambia(r|mos)? (de )?ejercicio|no quiero (hacer )?este)\b/ },
    { accion: "menos_peso", re: /\b(menos peso|menos kilos|baja(le|me)? (el )?peso|bajele (el )?peso|muy pesado|esta (muy )?pesado|muy duro|esta (muy )?duro|muy dificil)\b/ },
    { accion: "mas_peso", re: /\b(mas peso|mas kilos|sube(le|me)? (el )?peso|subale (el )?peso|muy (liviano|facil|suave)|esta (muy )?(liviano|facil|suave))\b/ },
    { accion: "mas_tiempo", re: /\b(de(me|me un)? (un )?(chance|chancecito|toque|toquecito|momento|momentito|minuto|segundo)|dame (un )?(chance|chancecito|toque|momento|momentito|minuto|segundo)|un (chance|chancecito|toque|toquecito|momento|momentito|minuto) mas|mas tiempo|mas descanso|todavia no|aun no|esperese|esperate|espera)\b/ },
    { accion: "cuanto_falta", re: /\b(cuanto (me )?(falta|queda)|cuantas (series )?(me )?(faltan|quedan))\b/ },
    { accion: "repetir", re: /\b(repeti(me|r)?|repita|que (sigue|toca|hago)|como (era|es)|otra vez|no (te )?(escuche|entendi))\b/ },
    { accion: "silencio", re: /\b(silencio|callate|no hables|sin voz|apaga la voz)\b/ },
    { accion: "dejar_escuchar", re: /\b(deja de escuchar|no (me )?escuches|apaga el (micro|microfono))\b/ },
    { accion: "terminar_serie", re: /\b(ya termine|termine|ya (estuvo|esta)|listo ya|ya lo hice|acabe|ya acabe|hecho|serie (terminada|lista))\b/ },
    { accion: "detener", re: /^(detente|detenete|detengase|para|pare|alto|stop|pausa|pausar|un momento|ey para)( ya)?$/ },
    { accion: "empezar", re: /\b(empez(a|o|ar|amos)|empec(e|emos)|empiezo|empieza|arranc(a|o|ar|amos)|arranquemos|vamos|dale|dele|comenc(e|emos)|comienz(a|o)|a darle|de una|listo|lista|estoy listo|estoy lista)\b/ }
  ];

  const SI = /^(si|sii|claro|dale|dele|de una|correcto|afirmativo|eso|por favor|si por favor|ok|okay|va)$/;
  const NO = /^(no|nop|nel|mejor no|todavia no|no gracias|negativo)$/;

  /**
   * Lo que se dijo, convertido en una orden.
   *
   * @param {string} texto  lo que reconoció el micrófono
   * @param {object} ctx    { fase: "listo"|"trabajando"|"descansando",
   *                          esperando: null|"reps"|"confirmar_fin"|"confirmar_saltar" }
   * @returns {{accion:string, valor?:number}|null}
   */
  function interpretar(texto, ctx = {}) {
    const t = normalizar(texto).replace(/^(mae|diay|ey|oye|oiga|pulso|entrenador) /, "");
    if (!t) return null;

    // Si el entrenador hizo una pregunta, primero se busca la respuesta.
    if (ctx.esperando === "confirmar_fin" || ctx.esperando === "confirmar_saltar") {
      if (SI.test(t) || /^si\b/.test(t)) return { accion: "si" };
      if (NO.test(t) || /^no\b/.test(t)) return { accion: "no" };
    }
    if (ctx.esperando === "reps") {
      const n = numeroEn(t);
      if (n !== null && n >= 0 && n <= 100) return { accion: "reps", valor: n };
    }

    for (const o of ORDENES) {
      if (!o.re.test(t)) continue;
      // «Listo» significa cosas distintas según el momento: con la serie
      // en curso es «ya terminé»; antes de empezar, «vamos».
      if (o.accion === "empezar" && ctx.fase === "trabajando" && /\blist[oa]\b/.test(t)) return { accion: "terminar_serie" };
      // «Espera» con la serie en curso es pedir que pare, no más descanso.
      if (o.accion === "mas_tiempo" && ctx.fase === "trabajando" && /\b(espera|esperese|esperate|un momento)\b/.test(t)) return { accion: "detener" };
      return { accion: o.accion };
    }

    // «Hice ocho», «ocho repeticiones»: anota las repeticiones aunque no
    // se hayan pedido.
    if (/\b(hice|fueron|van|llevo|repeticiones|reps)\b/.test(t)) {
      const n = numeroEn(t);
      if (n !== null && n <= 100) return { accion: "reps", valor: n };
    }
    return null;
  }

  /** De a cuánto se sube o se baja según el equipo, como en lib/progresion.js. */
  function pasoDePeso(equipo, peso) {
    if (equipo === "barra" || equipo === "maquina" || equipo === "polea") return 2.5;
    if (equipo === "mancuernas" || equipo === "kettlebell") return peso < 12 ? 1 : 2;
    return 0.5;
  }

  /* ── El micrófono ─────────────────────────────────────────────────── */

  let rec = null, activo = false, alOir = null, alCambiar = null;
  let ignorarHasta = 0;

  function avisar(estado, detalle) { if (alCambiar) alCambiar(estado, detalle); }

  function crear() {
    const r = new Reconocedor();
    const idioma = (navigator.language || "").toLowerCase().startsWith("es") ? navigator.language : "es-419";
    r.lang = idioma;
    r.continuous = true;
    r.interimResults = false;
    r.maxAlternatives = 3;

    r.onresult = (e) => {
      // Lo que se oye mientras Pulso habla es la propia voz de Pulso.
      if (Date.now() < ignorarHasta || (window.Voz && window.Voz.hablando)) return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (!e.results[i].isFinal) continue;
        const alternativas = Array.from(e.results[i]).map(a => a.transcript);
        if (alOir) alOir(alternativas);
      }
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;   // silencio: se sigue escuchando
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        activo = false; avisar("sin_permiso", "No hay permiso para usar el micrófono. Podés darlo en los ajustes del navegador.");
      } else if (e.error === "network") {
        activo = false; avisar("sin_red", "Para entenderte hace falta internet. Sin señal, usá los botones.");
      } else {
        console.warn("[oido] error del reconocimiento:", e.error);
      }
    };
    // Chrome corta la escucha cada tanto aunque sea continua: se retoma sola.
    r.onend = () => {
      if (activo) setTimeout(() => { if (activo) { try { r.start(); } catch (err) { console.warn("[oido] no se pudo retomar:", err); } } }, 250);
      else avisar("apagado");
    };
    return r;
  }

  window.Oido = {
    soportado: !!Reconocedor,
    normalizar, numeroEn, interpretar, pasoDePeso,

    escuchando() { return activo; },

    encender({ oir, cambio } = {}) {
      if (!Reconocedor) return false;
      alOir = oir || alOir; alCambiar = cambio || alCambiar;
      if (!rec) rec = crear();
      activo = true;
      try { rec.start(); } catch (e) { console.warn("[oido] ya estaba escuchando:", e.message); }
      avisar("escuchando");
      return true;
    },

    apagar() {
      activo = false;
      if (rec) { try { rec.stop(); } catch (e) { console.warn("[oido] no se pudo detener:", e.message); } }
      avisar("apagado");
    },

    /** Ignora lo que se oiga durante un rato, por ejemplo mientras habla Pulso. */
    ignorar(ms) { ignorarHasta = Math.max(ignorarHasta, Date.now() + ms); }
  };
})();

/**
 * public/voz.js — el entrenador que habla.
 *
 * Entre serie y serie la persona tiene las manos sudadas, una mancuerna
 * en cada una o el teléfono en el bolso. Mirar la pantalla para saber
 * cuánto peso va, cuántas repeticiones o cuánto falta de descanso es lo
 * que hace que se deje de usar la aplicación a mitad de la sesión.
 *
 * Usa la síntesis de voz del propio teléfono (Web Speech API): gratis,
 * sin internet en Android y sin mandar nada a ningún servidor. También
 * sirve a quien ve poco.
 *
 * Los navegadores sólo dejan hablar después de que la persona tocó algo
 * en la página. Por eso nada se dice al cargar: la primera frase sale con
 * el primer toque, y desde ahí la voz queda habilitada toda la sesión.
 */
(function () {
  const CLAVE = "pulso_voz";
  const soportada = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  let vozElegida = null;

  /** La voz en español más cercana: primero la de Costa Rica, después
   *  las latinoamericanas, y la de España sólo si no hay otra. */
  function elegirVoz() {
    if (!soportada) return null;
    const voces = speechSynthesis.getVoices();
    const preferencia = ["es-CR", "es-MX", "es-US", "es-419", "es-CO", "es-AR", "es-ES"];
    for (const p of preferencia) {
      const v = voces.find(x => x.lang && x.lang.replace("_", "-").toLowerCase() === p.toLowerCase());
      if (v) return v;
    }
    return voces.find(x => x.lang && x.lang.toLowerCase().startsWith("es")) || null;
  }
  if (soportada) {
    vozElegida = elegirVoz();
    speechSynthesis.addEventListener("voiceschanged", () => { vozElegida = elegirVoz(); });
  }

  function activada() {
    try { return localStorage.getItem(CLAVE) !== "0"; }
    catch (e) { console.warn("[voz] no se pudo leer la preferencia:", e); return true; }
  }

  /** 52.5 → "52 y medio"; 20 → "20"; 2.25 → "2 coma 25". */
  function kilos(n) {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return "";
    const entero = Math.floor(v);
    const resto = Math.round((v - entero) * 100) / 100;
    if (resto === 0) return `${entero}`;
    if (resto === 0.5) return `${entero} y medio`;
    return String(v).replace(".", " coma ");
  }

  /** "8-12" → "de 8 a 12". */
  function repeticiones(r) {
    const s = String(r);
    const m = s.match(/^(\d+)\s*-\s*(\d+)$/);
    return m ? `de ${m[1]} a ${m[2]}` : s;
  }

  window.Voz = {
    soportada,
    activada,

    alternar() {
      const nueva = !activada();
      try { localStorage.setItem(CLAVE, nueva ? "1" : "0"); }
      catch (e) { console.warn("[voz] no se pudo guardar la preferencia:", e); }
      if (!nueva && soportada) speechSynthesis.cancel();
      return nueva;
    },

    /** Dice una frase. Si había otra a medias, la corta: una indicación
     *  vieja dicha tarde es peor que ninguna. */
    decir(texto, { urgente = true } = {}) {
      if (!soportada || !activada() || !texto) return;
      try {
        if (urgente) speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(texto);
        u.lang = vozElegida ? vozElegida.lang : "es-419";
        if (vozElegida) u.voice = vozElegida;
        u.rate = 1.02;
        u.pitch = 1;
        // Mientras habla, el micrófono (oido.js) ignora lo que oye: si no,
        // el entrenador se respondería a sí mismo. Un rato después de
        // callar también, por el eco del parlante.
        window.Voz.hablando = true;
        const callo = () => {
          window.Voz.hablando = false;
          if (window.Oido) window.Oido.ignorar(700);
        };
        u.onend = callo;
        u.onerror = callo;
        speechSynthesis.speak(u);
      } catch (e) {
        console.warn("[voz] no se pudo hablar:", e);
      }
    },

    callar() { if (soportada) speechSynthesis.cancel(); },

    /** La frase que presenta una serie. */
    fraseSerie(ej, numSerie, { conNombre = false, posicion = null } = {}) {
      const esTiempo = ej.medida === "segundos" || ej.medida === "minutos";
      const partes = [];
      if (conNombre) {
        partes.push(posicion ? `Ejercicio ${posicion.actual} de ${posicion.total}: ${ej.nombre}.` : `${ej.nombre}.`);
      }
      partes.push(`Serie ${numSerie} de ${ej.series}.`);
      const peso = kilos(ej.peso_sugerido);
      if (esTiempo) partes.push(`${repeticiones(ej.repeticiones)} ${ej.medida}.`);
      else partes.push(`${repeticiones(ej.repeticiones)} repeticiones${peso ? ` con ${peso} kilos` : ""}.`);
      return partes.join(" ");
    },

    kilos, repeticiones
  };
})();

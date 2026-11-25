/**
 * public/escaner.js — saber qué tiene lo que uno se va a comer.
 *
 * Dos caminos, los dos gratuitos y sin cuenta en ningún servicio:
 *
 *   1. **Código de barras.** El teléfono lo lee con la cámara
 *      (BarcodeDetector, que Chrome trae incorporado) y los datos salen de
 *      Open Food Facts: una base abierta, mantenida por voluntarios, con
 *      millones de productos y licencia libre (ODbL). Sólo viaja el número
 *      del código, nada de la persona.
 *
 *   2. **Foto de la etiqueta.** Si el producto no está en la base, se lee
 *      la tabla nutricional con reconocimiento de texto en el propio
 *      teléfono (Tesseract.js). Se carga recién la primera vez que se usa,
 *      porque pesa varios megas. El resultado nunca se guarda solo: la
 *      persona elige el número correcto, porque una etiqueta brillante o
 *      arrugada se lee mal.
 */
(function () {
  const OFF = "https://world.openfoodfacts.org/api/v2/product/";
  const CAMPOS = "product_name,product_name_es,generic_name_es,brands,nutriments,serving_quantity,serving_size,image_front_small_url";
  const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
  const FORMATOS = ["ean_13", "ean_8", "upc_a", "upc_e"];

  let flujo = null, detector = null, buscando = false;

  const num = (v) => {
    const n = Number(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };

  /**
   * Calorías que aparecen en el texto de una etiqueta.
   *
   * El texto de un reconocimiento óptico llega sucio: "Energía 1883 kJ /
   * 450 kcal", "Calorias 120", "kcal 98". Se buscan los números pegados a
   * "kcal" o a "calorías", se descartan los kJ (que son otra unidad, unas
   * cuatro veces más grandes) y se marca cuáles parecen ser por 100 g.
   * Ninguno se elige solo: se le muestran a la persona para que confirme.
   */
  function extraerCalorias(texto) {
    const t = String(texto || "")
      .replace(/[Oo](?=\d)|(?<=\d)[Oo]/g, "0")        // el OCR confunde 0 con O
      .replace(/\s+/g, " ");
    const hay100 = /100\s*(g|gr|ml)\b/i.test(t);
    const vistos = new Map();
    const agregar = (valor, pos) => {
      const v = Math.round(num(valor));
      if (!(v >= 1 && v <= 950) || vistos.has(v)) return;
      vistos.set(v, { kcal: v, pos });
    };
    let m;
    // "450 kcal". El número tiene que estar entero: sin el (?<!…), de
    // "12450 kcal" saldría "2450".
    const despues = /(?<![\d.,])(\d{1,4}(?:[.,]\d)?)\s*k\s*cal/gi;
    while ((m = despues.exec(t))) agregar(m[1], m.index);
    // "Calorías 120", "Energía (kcal) 98". Entre la palabra y el número
    // sólo puede haber espacios o signos: con texto en el medio se colaba
    // el "100" de "kcal  Por 100 g". Y el número va entero, para no
    // quedarse con el 9 de un 98.
    const antes = /(?:k\s*cal|calor[ií]as?)\)?[\s:.=\-]{0,4}(\d{1,4}(?:[.,]\d)?)(?![\d])/gi;
    while ((m = antes.exec(t))) agregar(m[1], m.index);
    return [...vistos.values()]
      .sort((a, b) => a.pos - b.pos)
      .map(c => ({ kcal: c.kcal, posible100g: hay100 }));
  }

  /** Lo que importa de un producto de Open Food Facts, por 100 g. */
  function normalizarProducto(codigo, p) {
    if (!p) return null;
    const n = p.nutriments || {};
    let kcal = num(n["energy-kcal_100g"]);
    if (kcal == null && num(n["energy_100g"]) != null) kcal = Math.round(num(n["energy_100g"]) / 4.184);
    const nombre = (p.product_name_es || p.product_name || p.generic_name_es || "").trim();
    if (!nombre && kcal == null) return null;
    return {
      codigo,
      nombre: nombre || "Producto sin nombre",
      marca: (p.brands || "").split(",")[0].trim(),
      kcal100: kcal,
      prot100: num(n.proteins_100g),
      carb100: num(n.carbohydrates_100g),
      grasa100: num(n.fat_100g),
      porcionG: num(p.serving_quantity),
      porcionTexto: p.serving_size || "",
      imagen: p.image_front_small_url || null
    };
  }

  window.Escaner = {
    extraerCalorias,
    normalizarProducto,

    soportaCodigo() { return "BarcodeDetector" in window; },
    soportaCamara() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); },

    async abrirCamara(video) {
      flujo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      video.srcObject = flujo;
      video.setAttribute("playsinline", "");
      await video.play();
    },

    cerrarCamara() {
      buscando = false;
      if (flujo) { flujo.getTracks().forEach(t => t.stop()); flujo = null; }
    },

    /** Mira el video cuatro veces por segundo hasta encontrar un código. */
    async detectar(video, alEncontrar) {
      if (!detector) {
        const disponibles = await BarcodeDetector.getSupportedFormats();
        detector = new BarcodeDetector({ formats: FORMATOS.filter(f => disponibles.includes(f)) });
      }
      buscando = true;
      const vuelta = async () => {
        if (!buscando) return;
        try {
          const r = await detector.detect(video);
          const valido = r.find(c => /^\d{6,14}$/.test(c.rawValue));
          if (valido) { buscando = false; alEncontrar(valido.rawValue); return; }
        } catch (e) {
          // Un cuadro que no se pudo analizar no es un error: el siguiente sí.
          if (e && e.name !== "InvalidStateError") console.warn("[escaner] cuadro sin analizar:", e);
        }
        setTimeout(vuelta, 250);
      };
      vuelta();
    },

    /** null si el producto no está en la base; lanza si no hay red. */
    async buscarProducto(codigo) {
      if (!/^\d{6,14}$/.test(String(codigo))) throw new Error("Ese código no es válido: tienen entre 8 y 13 números.");
      let r;
      try {
        r = await fetch(`${OFF}${encodeURIComponent(codigo)}.json?fields=${CAMPOS}`);
      } catch (e) {
        const err = new Error("No hay conexión para consultar el producto.");
        err.sinRed = true;
        throw err;
      }
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("La base de productos no respondió. Probá de nuevo en un momento.");
      const d = await r.json();
      return d.status === 1 ? normalizarProducto(String(codigo), d.product) : null;
    },

    /** Carga Tesseract la primera vez y lee el texto de una foto. */
    async leerEtiqueta(archivo, alAvanzar) {
      if (!window.Tesseract) {
        await new Promise((ok, mal) => {
          const s = document.createElement("script");
          s.src = TESSERACT;
          s.onload = ok;
          s.onerror = () => mal(new Error("No se pudo descargar el lector de etiquetas. Revisá la conexión."));
          document.head.appendChild(s);
        });
      }
      const trabajador = await Tesseract.createWorker("spa", 1, {
        logger: m => { if (alAvanzar && m.status === "recognizing text") alAvanzar(Math.round(m.progress * 100)); }
      });
      try {
        // Una foto de teléfono tiene doce megapíxeles: leerla entera tarda
        // un minuto y no mejora el resultado. Con 1600 px de lado alcanza.
        let imagen = archivo;
        if (window.createImageBitmap) {
          const bmp = await createImageBitmap(archivo);
          const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
          const lienzo = document.createElement("canvas");
          lienzo.width = Math.round(bmp.width * escala);
          lienzo.height = Math.round(bmp.height * escala);
          lienzo.getContext("2d").drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
          imagen = lienzo;
        }
        const { data } = await trabajador.recognize(imagen);
        return data.text || "";
      } finally {
        await trabajador.terminate();
      }
    },

    /** Gramos que caben en las kcal que quedan, de a 5 g. */
    porcionQueCabe(kcal100, restantes) {
      const k = Number(kcal100), r = Number(restantes);
      if (!(k > 0)) return null;
      if (!(r > 0)) return 0;
      return Math.floor(r / k * 100 / 5) * 5;
    }
  };
})();

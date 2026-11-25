/**
 * public/compartir.js — tarjetas para las historias y los estados.
 *
 * Cada logro que alguien comparte es una recomendación que vale más que
 * cualquier anuncio: la ven sus amigos, que entrenan como él. Por eso la
 * aplicación arma una imagen lista para Instagram o WhatsApp en vez de
 * esperar que la persona haga una captura de pantalla fea.
 *
 * Se dibuja en el teléfono con un <canvas>: no hay servidor de imágenes,
 * no se sube nada y funciona sin señal. Tamaño 1080 × 1920, el de las
 * historias y los estados. Lleva la marca y la firma del creador abajo,
 * chica, como en cualquier aplicación seria.
 */
(function () {
  const W = 1080, H = 1920;

  function color(variable, porDefecto) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
    return v || porDefecto;
  }

  function redondeado(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** Corta un texto largo en renglones que entren en el ancho. */
  function renglones(ctx, texto, ancho, max = 2) {
    const palabras = String(texto).split(/\s+/);
    const out = [];
    let linea = "";
    for (const p of palabras) {
      const prueba = linea ? linea + " " + p : p;
      if (ctx.measureText(prueba).width > ancho && linea) { out.push(linea); linea = p; }
      else linea = prueba;
    }
    if (linea) out.push(linea);
    if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/\s*\S*$/, "…"); }
    return out;
  }

  /**
   * Dibuja la tarjeta y devuelve un Blob JPEG.
   *
   * @param {object} t
   *   etiqueta  "SESIÓN COMPLETADA"
   *   titulo    "Empuje y core"
   *   subtitulo "Sábado 21 de noviembre"
   *   datos     [{ v: "45", t: "minutos" }, …]  (hasta 4)
   *   frase     una línea de cierre, opcional
   */
  async function tarjeta(t) {
    if (document.fonts && document.fonts.load) {
      try { await Promise.all([document.fonts.load("900 80px Inter"), document.fonts.load("600 40px Inter")]); }
      catch (e) { console.warn("[compartir] la fuente no cargó, se usa la del sistema:", e); }
    }
    const az = color("--az", "#3d7fd6");
    const az2 = color("--az-2", "#2b66b8");
    const lienzo = document.createElement("canvas");
    lienzo.width = W; lienzo.height = H;
    const ctx = lienzo.getContext("2d");
    const F = (peso, tam) => `${peso} ${tam}px Inter, system-ui, sans-serif`;

    // Fondo: oscuro, con un brillo del color del tema.
    ctx.fillStyle = "#0a0f15";
    ctx.fillRect(0, 0, W, H);
    let g = ctx.createRadialGradient(W * 0.85, H * 0.12, 40, W * 0.85, H * 0.12, W * 1.1);
    g.addColorStop(0, az + "66"); g.addColorStop(1, "transparent");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(0, H, 40, 0, H, W);
    g.addColorStop(0, az2 + "40"); g.addColorStop(1, "transparent");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // Línea de pulso de fondo.
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = az; ctx.lineWidth = 14; ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.beginPath();
    const y0 = 1180;
    ctx.moveTo(-20, y0); ctx.lineTo(300, y0); ctx.lineTo(370, y0 - 160); ctx.lineTo(470, y0 + 260);
    ctx.lineTo(560, y0 - 330); ctx.lineTo(650, y0 + 200); ctx.lineTo(720, y0); ctx.lineTo(W + 20, y0);
    ctx.stroke();
    ctx.restore();

    // Marca.
    const mx = 90, my = 130;
    g = ctx.createLinearGradient(mx, my, mx + 120, my + 120);
    g.addColorStop(0, az); g.addColorStop(1, az2);
    ctx.fillStyle = g; redondeado(ctx, mx, my, 120, 120, 32); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 9; ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(mx + 18, my + 62); ctx.lineTo(mx + 42, my + 62); ctx.lineTo(mx + 52, my + 38);
    ctx.lineTo(mx + 68, my + 88); ctx.lineTo(mx + 80, my + 50); ctx.lineTo(mx + 88, my + 62); ctx.lineTo(mx + 104, my + 62);
    ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = F(900, 64); ctx.textBaseline = "middle";
    ctx.fillText("P U L S O", mx + 150, my + 62);

    // Etiqueta, título y subtítulo.
    let y = 420;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = az; ctx.font = F(800, 38);
    ctx.fillText(String(t.etiqueta || "").toUpperCase().split("").join(String.fromCharCode(8202)), 90, y);
    y += 120;
    ctx.fillStyle = "#ffffff"; ctx.font = F(900, 104);
    for (const r of renglones(ctx, t.titulo || "", W - 180, 2)) { ctx.fillText(r, 90, y); y += 118; }
    if (t.subtitulo) {
      ctx.fillStyle = "#a3b1bf"; ctx.font = F(600, 42);
      ctx.fillText(t.subtitulo, 90, y + 4);
      y += 70;
    }

    // Datos en una grilla de dos por dos.
    const datos = (t.datos || []).slice(0, 4);
    const top = Math.max(y + 60, 860), cw = (W - 180 - 30) / 2, ch = 250;
    datos.forEach((d, i) => {
      const x = 90 + (i % 2) * (cw + 30), yy = top + Math.floor(i / 2) * (ch + 30);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      redondeado(ctx, x, yy, cw, ch, 36); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.10)"; ctx.lineWidth = 2;
      redondeado(ctx, x, yy, cw, ch, 36); ctx.stroke();
      ctx.fillStyle = "#ffffff"; ctx.font = F(900, 96);
      ctx.fillText(String(d.v), x + 44, yy + 130);
      ctx.fillStyle = "#a3b1bf"; ctx.font = F(600, 38);
      ctx.fillText(String(d.t), x + 46, yy + 196);
    });

    if (t.frase) {
      const yf = top + Math.ceil(datos.length / 2) * (ch + 30) + 70;
      ctx.fillStyle = "#e6edf4"; ctx.font = F(700, 46);
      renglones(ctx, t.frase, W - 180, 3).forEach((r, i) => ctx.fillText(r, 90, yf + i * 62));
    }

    // Pie: invitación y firma del creador.
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(90, H - 290, W - 180, 2);
    ctx.fillStyle = "#ffffff"; ctx.font = F(800, 44);
    ctx.fillText("Entrená con Pulso", 90, H - 200);
    ctx.fillStyle = az; ctx.font = F(700, 38);
    ctx.fillText("entrenapulso.netlify.app", 90, H - 145);
    ctx.fillStyle = "#7f8d9b"; ctx.font = F(600, 30);
    ctx.fillText("Creado por Jose Miguel Rojas Amaya", 90, H - 92);

    // JPEG y no PNG: la misma imagen pesa 300 KB en vez de casi 2 MB, y
    // por datos móviles esa diferencia es la que decide si se comparte.
    return await new Promise(ok => lienzo.toBlob(ok, "image/jpeg", 0.92));
  }

  /**
   * Arma la tarjeta y la comparte. En Android abre el menú de compartir
   * del sistema (WhatsApp, Instagram…); donde no se puede, la descarga.
   */
  async function compartir(t, nombreArchivo = "pulso.jpg") {
    const blob = await tarjeta(t);
    const archivo = new File([blob], nombreArchivo, { type: "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try {
        await navigator.share({ files: [archivo], text: "Entrenando con Pulso 💪 entrenapulso.netlify.app" });
        return "compartida";
      } catch (e) {
        if (e && e.name === "AbortError") return "cancelada";   // la persona cerró el menú
        console.warn("[compartir] el menú de compartir falló, se descarga:", e);
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = nombreArchivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "descargada";
  }

  window.Compartir = { tarjeta, compartir };
})();

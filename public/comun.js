/* =====================================================================
   comun.js — sesión, llamadas a la API y utilidades compartidas.
   ===================================================================== */

const Sesion = {
  guardar(token, usuario) {
    localStorage.setItem("pulso_token", token);
    localStorage.setItem("pulso_usuario", JSON.stringify(usuario));
    // Con sesión nueva se vuelve a habilitar el envío: si había series
    // esperando porque la anterior había vencido, salen ahora.
    if (window.Almacen) {
      Almacen.reanudar();
      Almacen.sincronizar().catch(e => console.warn("[comun]", e));
    }
  },
  token()   { return localStorage.getItem("pulso_token"); },
  usuario() {
    try { return JSON.parse(localStorage.getItem("pulso_usuario") || "null"); }
    catch { return null; }
  },
  /**
   * Cierra la sesión limpiando lo que es personal.
   *
   * Las series sin enviar NO se borran: son trabajo real que nadie puede
   * reconstruir. Quedan atadas a su dueño y salen cuando esa persona
   * vuelva a entrar. Si hay alguna, se avisa antes: en un teléfono
   * compartido, cerrar sesión sin señal es exactamente el momento en que
   * se perderían.
   */
  async cerrar() {
    if (window.Almacen) {
      const pendientes = await Almacen.cerrarSesion().catch(e => (console.warn("[comun]", e), 0));
      if (pendientes > 0) {
        const seguir = confirm(
          `Tenés ${pendientes} serie${pendientes === 1 ? "" : "s"} sin enviar al servidor.\n\n` +
          "Quedan guardadas en este teléfono y se envían solas cuando vuelvas a entrar " +
          "con tu cuenta. ¿Cerrar sesión igual?"
        );
        if (!seguir) return;
      }
    }
    localStorage.removeItem("pulso_token");
    localStorage.removeItem("pulso_usuario");
    location.href = "login.html";
  },
  exigir() {
    const u = this.usuario();
    if (!this.token() || !u) { location.href = "login.html"; return null; }
    return u;
  }
};

/**
 * Llamada a la API.
 *
 * Sin conexión no lanza un error críptico: devuelve una señal que la
 * pantalla puede usar para mostrar lo que tenga guardado en el teléfono,
 * que es justo lo que hace falta en un gimnasio sin señal.
 */
async function api(ruta, opciones = {}) {
  const cfg = {
    method: opciones.method || "GET",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + (Sesion.token() || "")
    }
  };
  if (opciones.body !== undefined) cfg.body = JSON.stringify(opciones.body);

  let res;
  try {
    res = await fetch("/api" + ruta, cfg);
  } catch {
    const e = new Error("Sin conexión.");
    e.sinRed = true;
    throw e;
  }

  if (res.status === 401) {
    await Sesion.cerrar();
    throw new Error("Sesión vencida.");
  }

  const datos = await res.json().catch(() => ({}));

  if (res.status === 503 && datos._sinRed) {
    const e = new Error(datos.message || "Sin conexión.");
    e.sinRed = true;
    throw e;
  }
  if (!res.ok) throw new Error(datos.message || `Error ${res.status}.`);

  return datos;
}

/* ── Formato ──────────────────────────────────────────────────────── */

const MESES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const DIAS  = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];

/** Convierte una fecha del servidor a Date sin corrimiento de zona. */
function aFecha(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  const s = String(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  // Una fecha pura interpretada como UTC se corre un día hacia atrás en
  // América. Se construye en hora local a propósito.
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  return new Date(s);
}

function fecha(v, conAnio = true) {
  const d = aFecha(v);
  if (!d || isNaN(d)) return "—";
  return `${d.getDate()} ${MESES[d.getMonth()]}${conAnio ? " " + d.getFullYear() : ""}`;
}

function diaSemana(v) {
  const d = aFecha(v);
  return d && !isNaN(d) ? DIAS[d.getDay()] : "";
}

function relativo(v) {
  const d = aFecha(v);
  if (!d || isNaN(d)) return "";
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const otra = new Date(d); otra.setHours(0,0,0,0);
  const dias = Math.round((otra - hoy) / 86400000);

  if (dias === 0)  return "hoy";
  if (dias === 1)  return "mañana";
  if (dias === -1) return "ayer";
  if (dias < 0) {
    const n = -dias;
    if (n < 30)  return `hace ${n} días`;
    if (n < 365) return `hace ${Math.round(n/30)} meses`;
    return `hace ${Math.floor(n/365)} año${n >= 730 ? "s" : ""}`;
  }
  if (dias < 30) return `en ${dias} días`;
  return `en ${Math.round(dias/30)} meses`;
}

function hoyISO(desplazamiento = 0) {
  const d = new Date();
  d.setDate(d.getDate() + desplazamiento);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

/**
 * Números como se escriben en Costa Rica: coma decimal. toFixed escribe
 * con punto («87.3 t», «0.0 L»), y en una aplicación en español eso se
 * nota como un descuido en cada pantalla.
 *   dec(2.5, 1) → "2,5"   ·   num(59.00) → "59"   ·   num(52.5) → "52,5"
 */
function dec(n, decimales = 1) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("es-CR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}
function num(n, maxDecimales = 2) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("es-CR", { maximumFractionDigits: maxDecimales });
}

function esc(s) {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}

function escLineas(s) { return esc(s).replace(/\n/g,"<br>"); }

/** "3 x 8-12 reps" o "2 x 20-35 seg". */
function formatoSerie(e) {
  const u = e.medida === "segundos" ? "seg"
          : e.medida === "minutos"  ? "min" : "reps";
  const rango = e.rep_min === e.rep_max ? `${e.rep_min}` : `${e.rep_min}-${e.rep_max}`;
  return e.medida === "minutos" ? `${rango} ${u}` : `${e.series} × ${rango} ${u}`;
}

const NOMBRE_EQUIPO = {
  peso_corporal:"Peso corporal", mancuernas:"Mancuernas", barra:"Barra",
  maquina:"Máquina", banda:"Banda elástica", kettlebell:"Kettlebell", polea:"Polea"
};
const NOMBRE_OBJETIVO = {
  perder_grasa:"Perder grasa", ganar_musculo:"Ganar masa muscular",
  fuerza:"Fuerza", resistencia:"Resistencia", salud:"Salud general"
};
const NOMBRE_GRUPO = {
  pecho:"Pecho", espalda:"Espalda", hombros:"Hombros", biceps:"Bíceps",
  triceps:"Tríceps", cuadriceps:"Cuádriceps", femoral:"Femoral",
  gluteos:"Glúteos", pantorrilla:"Pantorrilla", core:"Core",
  cardio:"Cardio", cuerpo_completo:"Cuerpo completo"
};

/* ── Estructura compartida ────────────────────────────────────────── */

const ICONOS = {
  hoy:      '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  entrenar: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>',
  comida:   '<path d="M7 3v8a3 3 0 0 0 6 0V3M10 3v18M17 3c-1.7 0-3 2.2-3 5s1.3 4 3 4v9"/>',
  medidas:  '<path d="M2 8h20v8H2zM6 8v3M10 8v5M14 8v3M18 8v5"/>',
  progreso: '<path d="M3 3v18h18M7 15l4-5 3 3 5-7"/>',
  ranking:  '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  grupos:   '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  perfil:   '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a7 7 0 0 1 14 0v1"/>',
  salud:    '<path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>'
};

/**
 * La foto de perfil, desde el teléfono.
 *
 * Se lee del almacenamiento local y no del servidor. Pedirla por red en
 * cada pantalla haría que la barra aparezca sin foto y la foto entre
 * medio segundo después, en cada navegación. Se refresca desde el
 * servidor una vez por sesión, en Perfil.
 */
function retratoGuardado() {
  try { return localStorage.getItem("pulso_foto") || null; }
  catch (e) { return null; }
}

function guardarRetrato(dataUrl) {
  try {
    if (dataUrl) localStorage.setItem("pulso_foto", dataUrl);
    else localStorage.removeItem("pulso_foto");
  } catch (e) { console.warn("[foto] sin espacio para guardarla, se sigue sin foto en la barra:", e); }
}

function pintarEstructura(activo) {
  const u = Sesion.usuario();
  if (!u) return;

  const top = document.getElementById("top");
  if (top) {
    top.innerHTML = `
      <div class="top-in">
        <a class="marca" href="hoy.html">
          <img class="marca-i" src="/icono.svg" alt=""><b>Pulso</b>
        </a>
        <div class="der">
          <div class="usuario-chip">
            ${retratoGuardado() ? `<img class="retrato-mini" src="${retratoGuardado()}" alt="">` : ""}
            <span class="nombre">${esc(String(u.nombre).split(" ")[0])}</span>
            <span class="nivel-pin" id="pin-nivel">—</span>
          </div>
          <button class="salir" onclick="Sesion.cerrar()">Salir</button>
        </div>
      </div>`;
  }

  const tabs = document.getElementById("tabs");
  if (tabs) {
    // Cinco pestañas es el techo en un teléfono: con seis, cada una
    // queda tan angosta que el texto no entra y se toca la de al lado.
    //
    // Rediseño de noviembre de 2026: las cinco son las de una aplicación
    // de salud completa —el día, el entrenamiento, la comida, el progreso
    // y la persona—. Salud (agua, sueño, dispositivos) se abre desde Hoy,
    // que es donde se mira el día; Grupos y el ranking, desde Progreso,
    // que es donde la comparación tiene sentido.
    const enlaces = [
      { id:"hoy",      txt:"Hoy",      href:"hoy.html" },
      { id:"entrenar", txt:"Entrenar", href:"actividad.html" },
      { id:"comida",   txt:"Comida",   href:"comida.html" },
      { id:"progreso", txt:"Progreso", href:"progreso.html" },
      { id:"perfil",   txt:"Perfil",   href:"perfil.html" }
    ];
    tabs.innerHTML = enlaces.map(e => `
      <a href="${e.href}" class="${e.id === activo ? "on" : ""}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-linecap="round" stroke-linejoin="round">${ICONOS[e.id]}</svg>
        ${e.txt}
      </a>`).join("");
  }

  mostrarNivel();
  vigilarConexion();
}

async function mostrarNivel() {
  const pin = document.getElementById("pin-nivel");
  if (!pin) return;
  const u = Sesion.usuario();
  try {
    const r = await api(`/progreso/${u.id}/resumen`);
    // El rango pesa mas que el nivel para quien mira: "Plata II" dice
    // donde estas frente a los demas; "Nv 7" no dice nada sin contexto.
    if (r.rango) {
      pin.textContent = r.rango.nombre;
      pin.style.color = r.rango.color;
      pin.style.borderColor = r.rango.color + "55";
      pin.title = `${r.rango.puntos} puntos` +
        (r.rango.siguiente ? ` · faltan ${r.rango.falta} para ${r.rango.siguiente}` : " · rango máximo");
    } else {
      pin.textContent = `Nv ${r.nivel.nivel}`;
    }
    pin.title = `${r.nivel.titulo} · ${r.nivel.puntos} puntos`;
  } catch {
    pin.style.display = "none";
  }
}

/* ── Conexión ─────────────────────────────────────────────────────── */

function vigilarConexion() {
  let barra = document.getElementById("sin-red");
  if (!barra) {
    barra = document.createElement("div");
    barra.id = "sin-red";
    barra.className = "sin-red";
    document.body.appendChild(barra);
  }

  async function refrescar() {
    if (!window.Almacen) { barra.classList.remove("visible"); return; }

    const pendientes = await Almacen.cuantasPendientes().catch(e => (console.warn("[comun]", e), 0));
    const rechazadas = await Almacen.rechazadas().catch(e => (console.warn("[comun]", e), []));

    // Lo rechazado va primero: es lo único que exige que la persona
    // haga algo. Antes se borraba en silencio y nadie se enteraba.
    if (rechazadas.length > 0) {
      barra.className = "sin-red visible problema";
      barra.innerHTML =
        `<span class="punto-alerta"></span> ${rechazadas.length} ` +
        `serie${rechazadas.length === 1 ? "" : "s"} sin guardar · tocá para revisar`;
      barra.onclick = () => mostrarRechazadas(rechazadas);
      return;
    }

    barra.onclick = null;
    barra.className = "sin-red";

    if (!navigator.onLine) {
      barra.innerHTML = `<span class="punto-alerta"></span> Sin conexión` +
        (pendientes ? ` · ${pendientes} serie${pendientes === 1 ? "" : "s"} en espera`
                    : " · podés seguir entrenando");
      barra.classList.add("visible");
    } else if (pendientes > 0) {
      barra.innerHTML = `<span class="punto-alerta"></span> Enviando ${pendientes}…`;
      barra.classList.add("visible");
    } else {
      barra.classList.remove("visible");
    }
  }

  /**
   * Reintento periódico.
   *
   * Los eventos `online` y `visibilitychange` no cubren el caso más
   * común: la wifi sigue asociada y lo que se cayó fue el enlace, así
   * que el navegador nunca dice que volvió la conexión. Sin este
   * intervalo, nada salía del teléfono mientras la persona siguiera
   * mirando la misma pantalla.
   */
  async function latido() {
    if (navigator.onLine && window.Almacen) {
      const r = await Almacen.sincronizar().catch(e => (console.warn("[comun]", e), null));
      if (r && (r.enviadas > 0 || r.rechazadas > 0)) await refrescar();
    }
    await refrescar();
  }

  window.addEventListener("online", latido);
  window.addEventListener("offline", refrescar);
  window.alSincronizar = refrescar;
  setInterval(latido, 15000);
  latido();
}

/** Lista las series que el servidor no aceptó, con su motivo. */
async function mostrarRechazadas(lista) {
  const detalle = lista.map(s =>
    `· ${s.repeticiones} repeticiones` + (s.peso_kg ? ` con ${s.peso_kg} kg` : "") +
    `\n  ${s.motivo_rechazo || "el servidor no la aceptó"}`
  ).join("\n\n");

  const borrar = confirm(
    `Estas series no se pudieron guardar:\n\n${detalle}\n\n` +
    "Anotalas de nuevo con los valores correctos.\n\n¿Descartarlas de la lista?"
  );
  if (borrar) {
    for (const s of lista) await Almacen.descartar(s.id_local).catch(e => console.warn("[comun]", e));
    if (typeof window.alSincronizar === "function") window.alSincronizar();
  }
}

/* ── Service worker ───────────────────────────────────────────────── */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(e => {
      // Sin service worker la aplicación sigue funcionando con red; sólo
      // se pierde el modo sin conexión. No es motivo para molestar a la
      // persona, pero sí para dejarlo registrado.
      console.warn("[sw] no se pudo registrar el service worker:", e);
    });
  });
}

/* ── Ajuste del día ───────────────────────────────────────────────────
   «¿Cómo amaneciste?» y el semáforo de carga devuelven un ajuste
   (lib/carga.js): cuánto bajar las series y el peso. Se aplica igual en
   Hoy y en el modo sesión, sobre la rutina que llegó del servidor, y una
   sola vez: la marca `ajuste_aplicado` evita bajar dos veces la misma
   rutina cuando sale de la copia guardada en el teléfono. */

/** Como redondearAbajo de lib/progresion.js: a pesos que existen en un
 *  gimnasio, y nunca hacia arriba de lo que se pidió bajar. */
function redondearPesoAbajo(peso, equipo) {
  if (!(peso > 0)) return 0;
  if (equipo === "barra" || equipo === "maquina" || equipo === "polea") return Math.floor(peso / 2.5) * 2.5;
  if (equipo === "mancuernas" || equipo === "kettlebell") return peso < 12 ? Math.floor(peso) : Math.floor(peso / 2) * 2;
  return Math.floor(peso * 2) / 2;
}

function aplicarAjusteLocal(rutina, ajuste) {
  if (!rutina || !ajuste || rutina.ajuste_aplicado) return false;
  if (!(ajuste.volumen < 1 || ajuste.intensidad < 1)) return false;
  for (const e of rutina.ejercicios || []) {
    // Nunca menos series que las que ya se hicieron.
    const hechas = (e.realizadas || []).length;
    e.series = Math.max(1, hechas, Math.round(Number(e.series) * ajuste.volumen));
    // El servidor lo llama peso_sugerido_kg; el modo sesión, peso_sugerido.
    for (const campo of ["peso_sugerido_kg", "peso_sugerido"]) {
      if (Number(e[campo]) > 0) e[campo] = redondearPesoAbajo(Number(e[campo]) * ajuste.intensidad, e.equipo);
    }
  }
  rutina.ajuste_aplicado = { volumen: ajuste.volumen, intensidad: ajuste.intensidad, textos: ajuste.textos || [] };
  return true;
}

/* ── Actualizaciones ──────────────────────────────────────────────────
   La aplicación instalada (la de la APK y la de la pantalla de inicio)
   no se vuelve a descargar para actualizarse: carga Pulso desde el
   servidor, y el service worker trae la versión nueva solo. Lo que
   faltaba era decírselo a la persona: antes la versión nueva aparecía
   recién al cambiar de pantalla, sin que nadie supiera qué había cambiado.

   VERSION_APP se cambia junto con la versión de sw.js en cada entrega que
   traiga algo que valga la pena contar, y NOVEDADES dice qué. */
const VERSION_APP = "2026.11";
const NOVEDADES = [
  { t: "Comida", d: "Tu referencia de calorías del día, un diario de comidas con la comida tica y un escáner de códigos de barras y etiquetas." },
  { t: "Un entrenador que habla y escucha", d: "Te dice cada serie y cada descanso. Con el micrófono, entiende «ya terminé», «deme un chance», «no puedo más» o «me duele»." },
  { t: "Compartí tus logros", d: "Al terminar una sesión, una imagen lista para tus historias y estados." },
  { t: "Una barra nueva", d: "Hoy, Entrenar, Comida, Progreso y Perfil, todo a un toque." },
  { t: "Más seguridad", d: "Tu cuenta se protege sola si alguien intenta adivinar tu contraseña." }
];

function leerLocal(clave) {
  try { return localStorage.getItem(clave); }
  catch (e) { console.warn("[novedades] no se pudo leer:", e); return null; }
}
function guardarLocal(clave, valor) {
  try { localStorage.setItem(clave, valor); }
  catch (e) { console.warn("[novedades] no se pudo guardar:", e); }
}

/** Una cuenta recién creada no necesita novedades: para ella todo es nuevo. */
function marcarNovedadesVistas() { guardarLocal("pulso_version_vista", VERSION_APP); }

function mostrarNovedades(forzar = false) {
  if (!forzar && (leerLocal("pulso_version_vista") === VERSION_APP || !Sesion.usuario())) return;
  if (document.getElementById("m-novedades")) return;
  const t = document.createElement("div");
  t.className = "telon abierto";
  t.id = "m-novedades";
  t.innerHTML = `
    <div class="modal" role="dialog" aria-labelledby="nov-tit">
      <div class="modal-cab"><h3 id="nov-tit">Novedades de Pulso</h3>
        <button aria-label="Cerrar" onclick="cerrarNovedades()">&times;</button></div>
      <div class="modal-cu">
        <p style="font-size:13px; color:var(--tx3); margin-bottom:14px">Versión ${VERSION_APP}</p>
        ${NOVEDADES.map(n => `
          <div style="display:flex; gap:12px; margin-bottom:14px">
            <span style="width:8px; height:8px; border-radius:50%; background:var(--az); margin-top:7px; flex:none"></span>
            <div><b style="font-size:14.5px">${esc(n.t)}</b>
              <div style="font-size:13.5px; color:var(--tx2); line-height:1.55; margin-top:2px">${esc(n.d)}</div></div>
          </div>`).join("")}
      </div>
      <div class="modal-pie"><button class="btn" onclick="cerrarNovedades()">Entendido</button></div>
    </div>`;
  document.body.appendChild(t);
}

function cerrarNovedades() {
  marcarNovedadesVistas();
  const t = document.getElementById("m-novedades");
  if (t) t.remove();
}

/** Aviso abajo cuando el service worker nuevo toma el control. */
function avisarActualizacion() {
  if (document.getElementById("aviso-version")) return;
  const a = document.createElement("div");
  a.id = "aviso-version";
  a.className = "aviso-version";
  a.innerHTML = `<span><b>Pulso se actualizó.</b> Recargá para ver lo nuevo.</span>
    <button class="btn chico" onclick="location.reload()">Recargar</button>`;
  document.body.appendChild(a);
}

if ("serviceWorker" in navigator) {
  // Si la página ya tenía un service worker y llega otro, es una versión
  // nueva. La primera instalación no cuenta: ahí no hay nada que avisar.
  const habiaControl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (habiaControl) avisarActualizacion();
  });
}

/** Busca una versión nueva en el momento (botón de Perfil). */
async function buscarActualizacion() {
  if (!("serviceWorker" in navigator)) return "sin_soporte";
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return "sin_soporte";
  await reg.update();
  return reg.installing || reg.waiting ? "hay" : "al_dia";
}

window.addEventListener("load", () => setTimeout(() => mostrarNovedades(), 900));

/* ── Modales ──────────────────────────────────────────────────────── */

function abrirModal(id)  { document.getElementById(id).classList.add("abierto"); }
function cerrarModal(id) { document.getElementById(id).classList.remove("abierto"); }

document.addEventListener("click", e => {
  if (e.target.classList && e.target.classList.contains("telon")) {
    e.target.classList.remove("abierto");
  }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    document.querySelectorAll(".telon.abierto").forEach(t => t.classList.remove("abierto"));
  }
});

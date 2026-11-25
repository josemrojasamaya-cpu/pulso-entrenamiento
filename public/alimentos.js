/**
 * public/alimentos.js — comidas comunes con sus valores aproximados.
 *
 * Las aplicaciones grandes de calorías no conocen un casado ni un gallo
 * pinto, y quien vive acá termina anotando "arroz" y "frijoles" por
 * separado o dejando de anotar. Esta tabla empieza por lo que se come en
 * Costa Rica.
 *
 * Los valores son APROXIMADOS y la pantalla lo dice: un casado cambia
 * mucho de una soda a otra. Los alimentos simples (huevo, arroz, frijoles,
 * frutas) siguen las tablas del USDA; los platos son estimaciones de una
 * porción típica. Se guardan por porción, no por 100 g, porque así es
 * como la gente piensa lo que come.
 *
 * Campos: n nombre · p porción · g gramos · k kcal · pr proteína ·
 *         c carbohidratos · gr grasa · t tipo
 */
const ALIMENTOS = [
  // ── Platos ticos ──
  { n:"Gallo pinto",                 p:"1 taza",        g:170, k:280, pr:10,  c:48, gr:6,   t:"tico" },
  { n:"Casado con pollo",            p:"1 plato",       g:550, k:750, pr:42,  c:95, gr:22,  t:"tico" },
  { n:"Casado con carne",            p:"1 plato",       g:550, k:830, pr:40,  c:95, gr:30,  t:"tico" },
  { n:"Casado con pescado",          p:"1 plato",       g:550, k:700, pr:38,  c:95, gr:18,  t:"tico" },
  { n:"Arroz con pollo",             p:"1 plato",       g:300, k:480, pr:24,  c:62, gr:14,  t:"tico" },
  { n:"Chifrijo",                    p:"1 porción",     g:350, k:650, pr:28,  c:55, gr:35,  t:"tico" },
  { n:"Olla de carne",               p:"1 plato",       g:450, k:400, pr:30,  c:40, gr:12,  t:"tico" },
  { n:"Sopa negra con huevo",        p:"1 plato",       g:350, k:250, pr:14,  c:35, gr:6,   t:"tico" },
  { n:"Tamal de cerdo",              p:"1 unidad",      g:250, k:400, pr:14,  c:45, gr:18,  t:"tico" },
  { n:"Empanada de carne frita",     p:"1 unidad",      g:100, k:300, pr:9,   c:28, gr:17,  t:"tico" },
  { n:"Picadillo de papa",           p:"1 taza",        g:150, k:150, pr:5,   c:22, gr:5,   t:"tico" },
  { n:"Plátano maduro frito",        p:"½ plátano",     g:80,  k:190, pr:1,   c:30, gr:8,   t:"tico" },
  { n:"Tortilla de maíz",            p:"1 unidad",      g:30,  k:65,  pr:1.7, c:13, gr:0.9, t:"tico" },
  { n:"Queso Turrialba",             p:"1 tajada",      g:30,  k:85,  pr:6,   c:1,  gr:6.5, t:"tico" },
  { n:"Natilla",                     p:"1 cucharada",   g:15,  k:30,  pr:0.4, c:0.6,gr:3,   t:"tico" },

  // ── Básicos ──
  { n:"Huevo duro",                  p:"1 unidad",      g:50,  k:78,  pr:6.3, c:0.6,gr:5.3, t:"basico" },
  { n:"Huevo frito",                 p:"1 unidad",      g:46,  k:90,  pr:6.3, c:0.4,gr:7,   t:"basico" },
  { n:"Arroz blanco cocido",         p:"1 taza",        g:158, k:205, pr:4.3, c:45, gr:0.4, t:"basico" },
  { n:"Frijoles negros cocidos",     p:"1 taza",        g:172, k:227, pr:15,  c:41, gr:0.9, t:"basico" },
  { n:"Pechuga de pollo a la plancha", p:"1 porción",   g:100, k:165, pr:31,  c:0,  gr:3.6, t:"basico" },
  { n:"Pollo frito",                 p:"1 pieza",       g:100, k:250, pr:20,  c:8,  gr:15,  t:"basico" },
  { n:"Bistec de res",               p:"1 porción",     g:100, k:250, pr:26,  c:0,  gr:16,  t:"basico" },
  { n:"Tilapia",                     p:"1 filete",      g:100, k:128, pr:26,  c:0,  gr:2.7, t:"basico" },
  { n:"Atún en agua",                p:"1 lata",        g:120, k:130, pr:29,  c:0,  gr:1,   t:"basico" },
  { n:"Pan blanco",                  p:"1 rebanada",    g:25,  k:67,  pr:2,   c:13, gr:0.8, t:"basico" },
  { n:"Avena cocida con leche",      p:"1 taza",        g:240, k:230, pr:9,   c:33, gr:7,   t:"basico" },
  { n:"Papa cocida",                 p:"1 mediana",     g:170, k:150, pr:4,   c:34, gr:0.2, t:"basico" },
  { n:"Ensalada verde",              p:"1 taza",        g:60,  k:15,  pr:1,   c:3,  gr:0.2, t:"basico" },

  // ── Frutas ──
  { n:"Banano",                      p:"1 mediano",     g:118, k:105, pr:1.3, c:27, gr:0.4, t:"fruta" },
  { n:"Manzana",                     p:"1 mediana",     g:182, k:95,  pr:0.5, c:25, gr:0.3, t:"fruta" },
  { n:"Papaya",                      p:"1 taza",        g:145, k:62,  pr:0.7, c:16, gr:0.4, t:"fruta" },
  { n:"Piña",                        p:"1 taza",        g:165, k:82,  pr:0.9, c:22, gr:0.2, t:"fruta" },
  { n:"Aguacate",                    p:"½ unidad",      g:100, k:160, pr:2,   c:9,  gr:15,  t:"fruta" },

  // ── Lácteos y bebidas ──
  { n:"Leche entera",                p:"1 vaso",        g:240, k:150, pr:8,   c:12, gr:8,   t:"bebida" },
  { n:"Yogur natural",               p:"1 taza",        g:245, k:150, pr:8.5, c:11, gr:8,   t:"bebida" },
  { n:"Café negro",                  p:"1 taza",        g:240, k:2,   pr:0.3, c:0,  gr:0,   t:"bebida" },
  { n:"Café con leche y azúcar",     p:"1 taza",        g:240, k:90,  pr:3,   c:14, gr:3,   t:"bebida" },
  { n:"Gaseosa",                     p:"1 lata",        g:355, k:140, pr:0,   c:39, gr:0,   t:"bebida" },
  { n:"Cerveza",                     p:"1 lata",        g:355, k:150, pr:1.6, c:13, gr:0,   t:"bebida" },
  { n:"Batido de proteína en agua",  p:"1 medida",      g:30,  k:120, pr:24,  c:3,  gr:1.5, t:"bebida" },

  // ── Antojos ──
  { n:"Papas fritas",                p:"1 porción",     g:115, k:365, pr:4,   c:48, gr:17,  t:"antojo" },
  { n:"Galletas dulces",             p:"4 unidades",    g:30,  k:140, pr:2,   c:21, gr:5,   t:"antojo" },
  { n:"Chocolate",                   p:"1 barra pequeña", g:40, k:210, pr:3,  c:24, gr:12,  t:"antojo" }
];

/** Búsqueda que no se fija en tildes ni mayúsculas: nadie escribe
 *  "plátano" con tilde desde el teléfono. */
function sinTildes(s) {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

window.Alimentos = {
  TODOS: ALIMENTOS,
  buscar(texto, max = 8) {
    const q = sinTildes(texto).trim();
    if (!q) return ALIMENTOS.filter(a => a.t === "tico").slice(0, max);
    const palabras = q.split(/\s+/);
    return ALIMENTOS
      .filter(a => palabras.every(p => sinTildes(a.n).includes(p)))
      .slice(0, max);
  },
  /** Valores para una cantidad de porciones. */
  escalar(a, porciones = 1) {
    const f = Number(porciones) || 1;
    const r1 = v => Math.round(v * f * 10) / 10;
    return { nombre: a.n, gramos: Math.round(a.g * f), kcal: Math.round(a.k * f),
             proteina_g: r1(a.pr), carbohidratos_g: r1(a.c), grasa_g: r1(a.gr) };
  }
};

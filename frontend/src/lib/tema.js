/**
 * Temas de color y modo claro/oscuro.
 *
 * Los componentes usan tres familias de color propias en lugar de colores fijos:
 *   - marca-*      color principal (botones, enlaces, menú activo…)
 *   - gris-*       textos, bordes y fondos neutros
 *   - superficie   fondo de tarjetas, menús y campos
 * Este módulo calcula el valor de cada variable CSS a partir de la apariencia que
 * eligió el administrador (/api/v1/apariencia/) y del modo de cada usuario, y las
 * escribe en <html>. En modo oscuro la escala de grises se invierte y los fondos
 * de color se vuelven transparentes, así las páginas no necesitan clases extra.
 */

export const APARIENCIA_ORIGINAL = {
  color_principal: "#059669",
  tono_neutro: "pizarra",
  esquinas: "normales",
  modo_predeterminado: "sistema",
};

export const PASOS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// Escalas de grises de Tailwind (oklch: luminosidad %, croma, tono).
const NEUTROS = {
  pizarra: [
    [98.4, 0.003, 247.9], [96.8, 0.007, 247.9], [92.9, 0.013, 255.5], [86.9, 0.022, 252.9], [70.4, 0.04, 256.8],
    [55.4, 0.046, 257.4], [44.6, 0.043, 257.3], [37.2, 0.044, 257.3], [27.9, 0.041, 260], [20.8, 0.042, 265.8],
    [12.9, 0.042, 264.7],
  ],
  gris: [
    [98.5, 0.002, 247.8], [96.7, 0.003, 264.5], [92.8, 0.006, 264.5], [87.2, 0.01, 258.3], [70.7, 0.022, 261.3],
    [55.1, 0.027, 264.4], [44.6, 0.03, 256.8], [37.3, 0.034, 259.7], [27.8, 0.033, 256.8], [21, 0.034, 264.7],
    [13, 0.028, 261.7],
  ],
  zinc: [
    [98.5, 0, 0], [96.7, 0.001, 286.4], [92, 0.004, 286.3], [87.1, 0.006, 286.3], [70.5, 0.015, 286.1],
    [55.2, 0.016, 285.9], [44.2, 0.017, 285.8], [37, 0.013, 285.8], [27.4, 0.006, 286], [21, 0.006, 285.9],
    [14.1, 0.005, 285.8],
  ],
  neutro: [
    [98.5, 0, 0], [97, 0, 0], [92.2, 0, 0], [87, 0, 0], [70.8, 0, 0], [55.6, 0, 0], [43.9, 0, 0], [37.1, 0, 0],
    [26.9, 0, 0], [20.5, 0, 0], [14.5, 0, 0],
  ],
  piedra: [
    [98.5, 0.001, 106.4], [97, 0.001, 106.4], [92.3, 0.003, 48.7], [86.9, 0.005, 56.4], [70.9, 0.01, 56.3],
    [55.3, 0.013, 58.1], [44.4, 0.011, 73.6], [37.4, 0.01, 67.6], [26.8, 0.007, 34.3], [21.6, 0.006, 56],
    [14.7, 0.004, 49.3],
  ],
};

export const TONOS_NEUTROS = [
  { valor: "pizarra", nombre: "Pizarra", detalle: "Gris azulado (original)" },
  { valor: "gris", nombre: "Gris", detalle: "Gris levemente frío" },
  { valor: "zinc", nombre: "Zinc", detalle: "Gris metálico" },
  { valor: "neutro", nombre: "Neutro", detalle: "Gris puro" },
  { valor: "piedra", nombre: "Piedra", detalle: "Gris cálido" },
];

export const ESQUINAS = [
  { valor: "rectas", nombre: "Rectas", escala: 0.35 },
  { valor: "normales", nombre: "Normales", escala: 1 },
  { valor: "redondeadas", nombre: "Redondeadas", escala: 1.75 },
];

/** Temas listos para elegir con un clic. */
export const TEMAS_LISTOS = [
  { nombre: "Esmeralda", color_principal: "#059669", tono_neutro: "pizarra" },
  { nombre: "Océano", color_principal: "#0284c7", tono_neutro: "pizarra" },
  { nombre: "Índigo", color_principal: "#4f46e5", tono_neutro: "gris" },
  { nombre: "Violeta", color_principal: "#7c3aed", tono_neutro: "zinc" },
  { nombre: "Frambuesa", color_principal: "#db2777", tono_neutro: "zinc" },
  { nombre: "Energía", color_principal: "#dc2626", tono_neutro: "neutro" },
  { nombre: "Atardecer", color_principal: "#ea580c", tono_neutro: "piedra" },
  { nombre: "Bosque", color_principal: "#15803d", tono_neutro: "piedra" },
  { nombre: "Turquesa", color_principal: "#0d9488", tono_neutro: "gris" },
  { nombre: "Grafito", color_principal: "#475569", tono_neutro: "neutro" },
];

// ---------------------------------------------------------------------------
// Conversión de color: hexadecimal (sRGB) <-> OKLCH
// ---------------------------------------------------------------------------
const aLineal = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const desdeLineal = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexAOklch(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => aLineal(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L * 100, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

function oklchARgbLineal(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L / 100 + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L / 100 - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L / 100 - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const dentroDeGama = (L, C, H) => oklchARgbLineal(L, C, H).every((v) => v >= -0.0001 && v <= 1.0001);

export function oklchAHex(L, C, H) {
  return `#${oklchARgbLineal(L, C, H)
    .map((v) => Math.round(Math.min(1, Math.max(0, desdeLineal(Math.min(1, Math.max(0, v))))) * 255))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Contraste WCAG entre dos colores hexadecimales (1 a 21). */
export function contraste(hex1, hex2) {
  const lum = (hex) => {
    const n = Number.parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => aLineal(v / 255));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [a, b] = [lum(hex1), lum(hex2)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

// Luminosidad fija por paso (así el texto blanco sobre el paso 600 siempre se lee)
// y proporción del croma del color elegido que conserva cada paso.
const LUMINOSIDAD = [97.5, 94.5, 89.5, 82, 72.5, 64, 54.5, 47.5, 41.5, 36.5, 26.5];
const CROMA = [0.12, 0.3, 0.55, 0.82, 1, 1.05, 1, 0.88, 0.75, 0.62, 0.45];

/** Escala de 11 tonos (50…950) generada desde un color: [L, C, H] por paso. */
export function escalaDesdeColor(hex) {
  const [, c, h] = hexAOklch(/^#[0-9a-f]{6}$/i.test(hex) ? hex : APARIENCIA_ORIGINAL.color_principal);
  const croma = Math.max(c, 0.0001);
  return LUMINOSIDAD.map((L, i) => {
    let C = croma * CROMA[i];
    // Recorta el croma hasta que el color exista en pantallas sRGB.
    let bajo = 0;
    if (!dentroDeGama(L, C, h)) {
      let alto = C;
      for (let k = 0; k < 18; k += 1) {
        const medio = (bajo + alto) / 2;
        if (dentroDeGama(L, medio, h)) bajo = medio;
        else alto = medio;
      }
      C = bajo;
    }
    return [L, C, h];
  });
}

const css = ([L, C, H]) => `oklch(${L.toFixed(1)}% ${C.toFixed(4)} ${H.toFixed(1)})`;
const transparente = (color, pct) => `color-mix(in oklab, ${color} ${pct}%, transparent)`;
const mezcla = (a, b) => `color-mix(in oklab, ${a}, ${b})`;

/** Variables CSS para una apariencia y un modo. */
export function variablesTema(apariencia, oscuro) {
  const a = { ...APARIENCIA_ORIGINAL, ...apariencia };
  const marca = escalaDesdeColor(a.color_principal).map(css);
  const gris = (NEUTROS[a.tono_neutro] || NEUTROS.pizarra).map(([L, C, H]) => css([L, C, H]));
  const g = Object.fromEntries(PASOS.map((p, i) => [p, gris[i]]));
  const m = Object.fromEntries(PASOS.map((p, i) => [p, marca[i]]));
  const vars = {};

  // "acento" no cambia con el modo: paneles de color sólido con texto blanco (inicio de sesión).
  PASOS.forEach((p) => {
    vars[`--color-acento-${p}`] = m[p];
  });

  if (!oscuro) {
    PASOS.forEach((p) => {
      vars[`--color-marca-${p}`] = m[p];
      vars[`--color-gris-${p}`] = g[p];
    });
    vars["--color-superficie"] = "#ffffff";
  } else {
    // Grises invertidos: lo que era fondo claro pasa a ser fondo oscuro y viceversa.
    const grisOscuro = {
      50: g[950], 100: mezcla(g[800], g[900]), 200: g[800], 300: g[700], 400: g[500], 500: g[400],
      600: g[300], 700: g[200], 800: g[100], 900: g[50], 950: g[50],
    };
    // Fondos suaves de color se vuelven transparentes; textos oscuros de color, claros.
    const marcaOscura = {
      50: transparente(m[500], 14), 100: transparente(m[500], 22), 200: transparente(m[500], 34), 300: m[600],
      400: m[400], 500: m[500], 600: m[600], 700: m[300], 800: m[200], 900: m[100], 950: m[50],
    };
    PASOS.forEach((p) => {
      vars[`--color-marca-${p}`] = marcaOscura[p];
      vars[`--color-gris-${p}`] = grisOscuro[p];
    });
    vars["--color-superficie"] = g[900];
  }

  const { escala } = ESQUINAS.find((e) => e.valor === a.esquinas) || ESQUINAS[1];
  [["sm", 0.25], ["md", 0.375], ["lg", 0.5], ["xl", 0.75], ["2xl", 1]].forEach(([k, rem]) => {
    vars[`--radius-${k}`] = `${+(rem * escala).toFixed(3)}rem`;
  });
  return vars;
}

// ---------------------------------------------------------------------------
// Aplicar en la página
// ---------------------------------------------------------------------------
const CLAVE_MODO = "fitlife.modo"; // preferencia del usuario: claro | oscuro | sistema
const CLAVE_CACHE = "fitlife.tema"; // última apariencia calculada (la usa /tema-inicial.js)
const consultaOscuro = () => window.matchMedia("(prefers-color-scheme: dark)");

export function leerModoUsuario() {
  const modo = localStorage.getItem(CLAVE_MODO);
  return ["claro", "oscuro", "sistema"].includes(modo) ? modo : null;
}

export function guardarModoUsuario(modo) {
  if (modo) localStorage.setItem(CLAVE_MODO, modo);
  else localStorage.removeItem(CLAVE_MODO);
}

export function resolverOscuro(modoUsuario, apariencia) {
  const modo = modoUsuario || apariencia?.modo_predeterminado || "sistema";
  return modo === "oscuro" || (modo === "sistema" && consultaOscuro().matches);
}

export function aplicarTema(apariencia, oscuro, { guardar = true } = {}) {
  const raiz = document.documentElement;
  const vars = variablesTema(apariencia, oscuro);
  Object.entries(vars).forEach(([k, v]) => raiz.style.setProperty(k, v));
  raiz.classList.toggle("dark", oscuro);
  raiz.style.colorScheme = oscuro ? "dark" : "light";
  if (guardar) {
    localStorage.setItem(
      CLAVE_CACHE,
      JSON.stringify({
        modo_predeterminado: apariencia?.modo_predeterminado || "sistema",
        claro: variablesTema(apariencia, false),
        oscuro: variablesTema(apariencia, true),
      }),
    );
  }
}

export { CLAVE_CACHE, CLAVE_MODO, consultaOscuro };

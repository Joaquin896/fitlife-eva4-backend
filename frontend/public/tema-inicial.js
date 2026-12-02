// Aplica el último tema conocido antes de que cargue React, para que la página no
// parpadee en blanco al abrirla en modo oscuro. Lo calcula y guarda src/lib/tema.js.
(function () {
  try {
    var cache = JSON.parse(localStorage.getItem("fitlife.tema") || "null");
    var modo = localStorage.getItem("fitlife.modo") || (cache && cache.modo_predeterminado) || "sistema";
    var oscuro = modo === "oscuro" || (modo === "sistema" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var raiz = document.documentElement;
    raiz.classList.toggle("dark", oscuro);
    raiz.style.colorScheme = oscuro ? "dark" : "light";
    var vars = cache && cache[oscuro ? "oscuro" : "claro"];
    if (vars) for (var k in vars) raiz.style.setProperty(k, vars[k]);
  } catch (e) {
    /* sin tema guardado: se usan los colores por defecto */
  }
})();

// Amigo Invisible: cada resultado está cifrado con AES-GCM usando una clave
// derivada del código personal (PBKDF2-SHA256). La página no guarda ningún
// resultado en claro: solo el código correcto descifra su propio resultado.
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

  function normalizar(codigo) {
    return codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  async function derivar(codigo) {
    const material = await crypto.subtle.importKey("raw", enc.encode(codigo), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: b64(SORTEO.sal), iterations: SORTEO.iteraciones },
      material, 512
    );
    const id = hex(bits.slice(0, 16));
    const clave = await crypto.subtle.importKey("raw", bits.slice(32, 64), "AES-GCM", false, ["decrypt"]);
    return { id, clave };
  }

  async function abrir(codigo) {
    const { id, clave } = await derivar(codigo);
    const entrada = SORTEO.regalos[id];
    if (!entrada) return null;
    const plano = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64(entrada.iv), additionalData: enc.encode(id) },
      clave, b64(entrada.datos)
    );
    return JSON.parse(dec.decode(plano));
  }

  // ---------- nieve ----------
  const lienzo = $("nieve");
  const ctx = lienzo.getContext("2d");
  let copos = [];
  function dimensionar() {
    lienzo.width = innerWidth * devicePixelRatio;
    lienzo.height = innerHeight * devicePixelRatio;
    const n = Math.min(160, Math.round(innerWidth / 8));
    copos = Array.from({ length: n }, () => ({
      x: Math.random() * lienzo.width, y: Math.random() * lienzo.height,
      r: (Math.random() * 2.2 + 0.8) * devicePixelRatio,
      v: (Math.random() * 0.6 + 0.3) * devicePixelRatio,
      d: Math.random() * Math.PI * 2,
    }));
  }
  let velocidadNieve = 1;
  function nevar() {
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (const c of copos) {
      c.d += 0.01;
      c.y += c.v * velocidadNieve;
      c.x += Math.sin(c.d) * 0.4 * devicePixelRatio;
      if (c.y > lienzo.height) { c.y = -5; c.x = Math.random() * lienzo.width; }
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill();
    }
    requestAnimationFrame(nevar);
  }
  addEventListener("resize", dimensionar);
  dimensionar(); nevar();

  // ---------- pasos ----------
  function mostrar(paso) {
    for (const s of document.querySelectorAll(".paso")) s.classList.toggle("visible", s.id === paso);
  }

  function confeti() {
    const colores = ["#f2c14e", "#c8102e", "#ffffff", "#6fe0a5", "#ff5a6e"];
    for (let i = 0; i < 120; i++) {
      const p = document.createElement("div");
      p.className = "confeti";
      p.style.left = Math.random() * 100 + "vw";
      p.style.background = colores[i % colores.length];
      p.style.animationDuration = 2.2 + Math.random() * 2.5 + "s";
      p.style.animationDelay = Math.random() * 0.6 + "s";
      p.style.opacity = 0.9;
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 6000);
    }
  }

  async function ruleta(el, nombreFinal, otros) {
    const pool = otros.length ? otros : ["…"];
    const pasos = 14; // ~1,3 s en total
    el.classList.add("girando");
    for (let i = 0; i < pasos; i++) {
      el.textContent = pool[Math.floor(Math.random() * pool.length)];
      await espera(55 + i * 6);
    }
    el.classList.remove("girando");
    el.textContent = nombreFinal;
    el.classList.add("listo");
  }

  const frases = [
    "Buscando tu nombre en el sorteo…",
    "Ya casi…",
  ];

  const form = $("form-codigo");
  const input = $("codigo");
  const error = $("error");

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    error.textContent = "";
    const codigo = normalizar(input.value);
    if (codigo.length < 8) {
      error.textContent = "Ese código está incompleto. Copialo tal cual llegó en el mail.";
      return;
    }
    $("btn-abrir").disabled = true;

    let resultado;
    try {
      resultado = await abrir(codigo);
    } catch {
      resultado = null;
    }
    $("btn-abrir").disabled = false;

    if (!resultado) {
      error.textContent = "Ese código no aparece en el sorteo. Revisalo y probá de nuevo.";
      form.classList.remove("sacudir"); void form.offsetWidth; form.classList.add("sacudir");
      return;
    }

    input.value = "";
    mostrar("paso-suspenso");
    const regalo = $("regalo");
    const msg = $("mensaje-suspenso");
    regalo.className = "regalo";
    regalo.classList.add("tiembla");
    velocidadNieve = 2.5;

    for (let i = 0; i < frases.length; i++) {
      msg.style.opacity = 0; await espera(200);
      msg.textContent = frases[i]; msg.style.opacity = 1;
      if (i === frases.length - 1) { regalo.classList.remove("tiembla"); regalo.classList.add("tiembla-fuerte"); }
      await espera(900);
    }
    msg.style.opacity = 0;
    regalo.classList.remove("tiembla-fuerte");
    regalo.classList.add("abierto");
    await espera(700);

    $("saludo").textContent = `Hola, ${resultado.para}:`;
    const nombre = $("nombre-amigo");
    nombre.textContent = ""; nombre.classList.remove("listo");
    const seccion = $("paso-revelacion");
    const frase = $("frase");
    seccion.classList.remove("revelado");
    frase.textContent = "Sorteando…";
    mostrar("paso-revelacion");
    velocidadNieve = 1;
    await espera(400);
    await ruleta(nombre, resultado.amigo, SORTEO.nombres.filter((n) => n !== resultado.para && n !== resultado.amigo));
    frase.textContent = "te toca regalarle a…";
    seccion.classList.add("revelado");
    confeti();
  });

  input.addEventListener("input", () => {
    const limpio = normalizar(input.value).slice(0, 12);
    input.value = limpio.match(/.{1,4}/g)?.join("-") ?? "";
  });

  $("btn-cerrar").addEventListener("click", () => {
    $("nombre-amigo").textContent = "";
    $("nombre-amigo").classList.remove("listo", "girando");
    $("saludo").textContent = "";
    $("paso-revelacion").classList.remove("revelado");
    mostrar("paso-codigo");
    $("regalo").className = "regalo";
  });
})();

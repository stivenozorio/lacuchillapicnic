/* La Cuchilla Picnic — interacción
   Hero: secuencia de imágenes dibujada en <canvas> sincronizada con el scroll.
   Se usa canvas en lugar de <video>.currentTime porque Safari (macOS e iOS)
   no busca fotogramas con fluidez al hacer scroll; con canvas el movimiento
   es suave en todos los navegadores. */
(function () {
  "use strict";

  var FRAME_COUNT = 120;
  var FRAME_PATH = function (i) { return "assets/frames/f_" + String(i + 1).padStart(3, "0") + ".webp"; };
  var VIDEO_END = 0.86;       // parte del scroll en la que el video termina (el resto deja leer el texto)
  var EASE = 0.14;            // suavizado del scroll (0-1, menor = más suave)

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  /* ================= HERO ================= */
  var hero = $(".hero");
  var stage = $("#heroStage");
  var fg = $("#heroVideo");
  var bg = $("#heroBg");
  var fgCtx = fg.getContext("2d", { alpha: false });
  var bgCtx = bg.getContext("2d", { alpha: false });
  var loaderEl = $("#heroLoader");
  var loaderBar = loaderEl.querySelector("span");
  var hint = $("#heroHint");
  var bar = $("#heroBar");
  var copyEls = $$(".hero [data-from]");

  var frames = new Array(FRAME_COUNT);
  var loadedCount = 0;
  var heroTop = 0, heroRange = 1;
  var target = 0, current = 0, lastDrawn = -1;
  var running = false, lastTime = 0;
  var mobile = false, bgVisible = true;

  function measure() {
    var rect = hero.getBoundingClientRect();
    heroTop = rect.top + window.pageYOffset;
    heroRange = Math.max(1, hero.offsetHeight - stage.offsetHeight);
    mobile = window.matchMedia("(max-width: 860px), (max-aspect-ratio: 4/5)").matches;
    bgVisible = getComputedStyle(bg).display !== "none";

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = fg.clientWidth, h = fg.clientHeight;
    fg.width = Math.max(1, Math.round(w * dpr));
    fg.height = Math.max(1, Math.round(h * dpr));
    if (bgVisible) {
      // lienzo pequeño que el navegador escala: da un fondo desenfocado sin coste de filtros
      bg.width = Math.max(1, Math.round(stage.clientWidth / 10));
      bg.height = Math.max(1, Math.round(stage.clientHeight / 10));
    }
    fgCtx.imageSmoothingEnabled = true;
    fgCtx.imageSmoothingQuality = "high";
    bgCtx.imageSmoothingEnabled = true;
    lastDrawn = -1;
  }

  function drawCover(ctx, img, cw, ch, alpha) {
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var s = Math.max(cw / iw, ch / ih);
    var dw = iw * s, dh = ih * s;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  }

  // busca el fotograma cargado más cercano mientras el resto termina de descargar
  function nearest(i) {
    if (frames[i]) return i;
    for (var d = 1; d < FRAME_COUNT; d++) {
      if (i - d >= 0 && frames[i - d]) return i - d;
      if (i + d < FRAME_COUNT && frames[i + d]) return i + d;
    }
    return -1;
  }

  function render(p) {
    var pos = clamp(p / VIDEO_END, 0, 1) * (FRAME_COUNT - 1);
    var key = Math.round(pos * 100);
    if (key === lastDrawn) return;
    lastDrawn = key;

    var a = Math.floor(pos), b = Math.min(a + 1, FRAME_COUNT - 1), t = pos - a;
    var ia = nearest(a);
    if (ia < 0) return;
    var cw = fg.width, ch = fg.height;
    drawCover(fgCtx, frames[ia], cw, ch, 1);
    // fundido entre fotogramas vecinos: movimiento continuo aunque la secuencia sea de 15 fps
    if (t > 0.02 && ia === a && frames[b]) drawCover(fgCtx, frames[b], cw, ch, t);
    fgCtx.globalAlpha = 1;

    if (bgVisible) {
      drawCover(bgCtx, frames[ia], bg.width, bg.height, 1);
      bgCtx.globalAlpha = 1;
    }
  }

  function updateUI(p) {
    bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
    hint.style.opacity = String(clamp(1 - p * 10, 0, 1));

    if (!mobile) {
      for (var i = 0; i < copyEls.length; i++) { copyEls[i].style.opacity = ""; copyEls[i].style.transform = ""; }
      return;
    }
    stage.style.setProperty("--shade", clamp((p - 0.45) / 0.3, 0, 1).toFixed(3));
    for (var j = 0; j < copyEls.length; j++) {
      var el = copyEls[j];
      var from = parseFloat(el.getAttribute("data-from"));
      var to = parseFloat(el.getAttribute("data-to"));
      // en móvil el texto aparece al final, encima del video
      var mFrom = 0.5 + from * 0.5, mTo = 0.5 + to * 0.5;
      var k = clamp((p - mFrom) / (mTo - mFrom), 0, 1);
      var e = 1 - Math.pow(1 - k, 3);
      el.style.opacity = e.toFixed(3);
      el.style.transform = "translate3d(0," + ((1 - e) * 24).toFixed(1) + "px,0)";
    }
  }

  function readScroll() {
    target = clamp((window.pageYOffset - heroTop) / heroRange, 0, 1);
  }

  function tick(now) {
    var dt = lastTime ? Math.min(now - lastTime, 64) : 16.7;
    lastTime = now;
    var k = 1 - Math.pow(1 - EASE, dt / 16.7);
    current += (target - current) * k;
    if (Math.abs(target - current) < 0.0004) current = target;

    render(current);
    updateUI(current);

    if (current !== target) {
      requestAnimationFrame(tick);
    } else {
      running = false; lastTime = 0;
    }
  }

  function kick() {
    if (!running) { running = true; requestAnimationFrame(tick); }
  }

  function onFrameReady() {
    loadedCount++;
    loaderBar.style.width = (loadedCount / FRAME_COUNT * 100).toFixed(1) + "%";
    if (loadedCount === FRAME_COUNT) loaderEl.classList.add("is-done");
    lastDrawn = -1;
    kick();
  }

  function loadFrame(i) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.decoding = "async";
      img.onload = function () {
        // decode() evita que Safari decodifique la imagen en pleno scroll
        var done = function () { frames[i] = img; onFrameReady(); resolve(); };
        if (img.decode) img.decode().then(done, done); else done();
      };
      img.onerror = function () { resolve(); };
      img.src = FRAME_PATH(i);
    });
  }

  function loadAll() {
    // orden de carga: primero y último, luego pasadas cada vez más finas
    var order = [0, FRAME_COUNT - 1], seen = { 0: 1 };
    seen[FRAME_COUNT - 1] = 1;
    [16, 8, 4, 2, 1].forEach(function (step) {
      for (var i = 0; i < FRAME_COUNT; i += step) if (!seen[i]) { seen[i] = 1; order.push(i); }
    });
    var idx = 0, CONCURRENCY = 6;
    function next() {
      if (idx >= order.length) return;
      loadFrame(order[idx++]).then(next);
    }
    loadFrame(order[idx++]).then(function () {
      for (var c = 0; c < CONCURRENCY; c++) next();
    });
  }

  function initHero() {
    measure();
    if (reduceMotion) {
      loadFrame(FRAME_COUNT - 1).then(function () { current = target = 1; lastDrawn = -1; render(1); loaderEl.classList.add("is-done"); });
      copyEls.forEach(function (el) { el.style.opacity = 1; el.style.transform = "none"; });
      stage.style.setProperty("--shade", 1);
      return;
    }
    readScroll(); current = target;
    updateUI(current);
    loadAll();

    window.addEventListener("scroll", function () { readScroll(); kick(); }, { passive: true });

    var onResize = function () { measure(); readScroll(); lastDrawn = -1; render(current); updateUI(current); };
    if ("ResizeObserver" in window) {
      var rTimer;
      new ResizeObserver(function () { clearTimeout(rTimer); rTimer = setTimeout(onResize, 60); }).observe(stage);
    } else {
      window.addEventListener("resize", onResize);
    }
    window.addEventListener("load", onResize);
  }

  initHero();

  /* ================= NAV ================= */
  var nav = $("#nav");
  var toggle = $("#navToggle");
  var waFloat = $(".wa-float");

  function onScrollUI() {
    var y = window.pageYOffset;
    var heroEnd = hero.offsetTop + hero.offsetHeight - window.innerHeight * 0.6;
    nav.classList.toggle("is-solid", y > heroEnd);
    waFloat.classList.toggle("is-on", y > heroEnd);
  }
  window.addEventListener("scroll", onScrollUI, { passive: true });
  onScrollUI();

  toggle.addEventListener("click", function () {
    var open = !nav.classList.contains("is-open");
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
  });
  $$("#navLinks a").forEach(function (a) {
    a.addEventListener("click", function () {
      nav.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      document.body.style.overflow = "";
    });
  });

  /* ================= REVEAL ================= */
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    $$(".reveal").forEach(function (el) { io.observe(el); });
  } else {
    $$(".reveal").forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ================= PARALLAX EVENTOS ================= */
  var evSec = $(".events"), evBg = $(".events__bg"), evTick = false;
  if (!reduceMotion) {
    window.addEventListener("scroll", function () {
      if (evTick) return;
      evTick = true;
      requestAnimationFrame(function () {
        evTick = false;
        var r = evSec.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
        var c = (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight;
        evBg.style.setProperty("--par", (c * -60).toFixed(1) + "px");
      });
    }, { passive: true });
  }

  /* ================= CARTA ================= */
  var CARTA = window.CARTA || [];
  var tabs = $("#menuTabs"), panel = $("#menuPanel");
  var fmt = function (n) { return "$" + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  function showCat(i, focus) {
    var cat = CARTA[i];
    $$(".menu__tab", tabs).forEach(function (t, j) {
      t.setAttribute("aria-selected", String(i === j));
      t.tabIndex = i === j ? 0 : -1;
    });
    var html = '<div class="menu__cat"><h3>' + esc(cat.nombre) + "</h3><p>" + esc(cat.sub) + '</p></div><ul class="menu__list">';
    cat.items.forEach(function (it, n) {
      html += '<li class="dish" style="animation-delay:' + Math.min(n * 30, 360) + 'ms">' +
        '<div class="dish__row"><span class="dish__name">' + esc(it[0]) + '</span><span class="dish__dots"></span><span class="dish__price">' + fmt(it[1]) + "</span></div>" +
        (it[2] ? '<p class="dish__desc">' + esc(it[2]) + "</p>" : "") +
        (it[3] ? '<span class="dish__tag">' + esc(it[3]) + "</span>" : "") +
        "</li>";
    });
    panel.innerHTML = html + "</ul>";
    panel.setAttribute("aria-labelledby", "tab-" + cat.id);
    if (focus) tabs.children[i].focus();
    var tab = tabs.children[i];
    if (tabs.scrollWidth > tabs.clientWidth) {
      tabs.scrollTo({ left: tab.offsetLeft - tabs.clientWidth / 2 + tab.offsetWidth / 2, behavior: "smooth" });
    }
    current_cat = i;
  }
  var current_cat = 0;

  CARTA.forEach(function (cat, i) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "menu__tab"; b.id = "tab-" + cat.id;
    b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "menuPanel");
    b.textContent = cat.nombre;
    b.addEventListener("click", function () { showCat(i); });
    tabs.appendChild(b);
  });
  tabs.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") { e.preventDefault(); showCat((current_cat + 1) % CARTA.length, true); }
    if (e.key === "ArrowLeft") { e.preventDefault(); showCat((current_cat - 1 + CARTA.length) % CARTA.length, true); }
  });
  if (CARTA.length) showCat(0);

  /* ================= VISOR CARTA ILUSTRADA ================= */
  var lb = $("#lightbox"), lbImg = $("#lbImg"), lbCap = $("#lbCap"), lbIdx = 0, lastFocus = null;
  function lbShow(i) {
    lbIdx = (i + CARTA.length) % CARTA.length;
    var c = CARTA[lbIdx];
    lbImg.src = "assets/carta/" + c.img + ".webp";
    lbImg.alt = "Carta ilustrada: " + c.nombre;
    lbCap.textContent = c.nombre + " · " + (lbIdx + 1) + " / " + CARTA.length;
    // precarga la siguiente
    new Image().src = "assets/carta/" + CARTA[(lbIdx + 1) % CARTA.length].img + ".webp";
  }
  function lbOpen() {
    lastFocus = document.activeElement;
    lbShow(current_cat);
    lb.hidden = false; document.body.style.overflow = "hidden";
    $("#lbClose").focus();
  }
  function lbClose() {
    lb.hidden = true; document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }
  $("#openCarta").addEventListener("click", lbOpen);
  $("#lbClose").addEventListener("click", lbClose);
  $("#lbPrev").addEventListener("click", function () { lbShow(lbIdx - 1); });
  $("#lbNext").addEventListener("click", function () { lbShow(lbIdx + 1); });
  lb.addEventListener("click", function (e) { if (e.target === lb) lbClose(); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") lbClose();
    if (e.key === "ArrowRight") lbShow(lbIdx + 1);
    if (e.key === "ArrowLeft") lbShow(lbIdx - 1);
  });
  var tx = 0;
  lb.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    var dx = e.changedTouches[0].clientX - tx;
    if (Math.abs(dx) > 50) lbShow(lbIdx + (dx < 0 ? 1 : -1));
  }, { passive: true });

  /* ================= AÑO ================= */
  $("#year").textContent = new Date().getFullYear();
})();

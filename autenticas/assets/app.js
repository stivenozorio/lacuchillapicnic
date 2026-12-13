/* Auténticas · Uñas · Belleza — interacción
   HERO: el video se convirtió en una secuencia de fotogramas WebP que se dibuja
   en <canvas> según el scroll. En Safari (macOS e iOS) mover <video>.currentTime
   con el scroll da saltos; con canvas + fotogramas ya decodificados va fluido.
   La primera imagen está en el HTML, así que el hero se ve en el instante uno. */
(function () {
  "use strict";
  document.documentElement.classList.add("js");

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var WA = "573114068588";

  /* ================= HERO ================= */
  (function hero() {
    var FRAMES = 120;
    var END = 0.92;     // fracción del recorrido en la que termina el video
    var EASE = 0.16;    // suavizado (menor = más suave)
    var section = $(".hero"), stage = $("#heroStage"), media = $("#heroMedia");
    var canvas = $("#heroCanvas"), bar = $("#heroBar"), hint = $("#heroHint");
    if (!section || !canvas) return;
    var ctx = canvas.getContext("2d", { alpha: false });
    var small = window.matchMedia("(max-width: 899px)").matches;
    var dir = small ? "m" : "d";
    var src = function (i) { return "assets/frames/" + dir + "/f_" + String(i + 1).padStart(3, "0") + ".webp"; };

    var frames = new Array(FRAMES);
    var top = 0, range = 1, target = 0, current = 0, lastKey = -1, running = false, lastT = 0;
    var cw = 0, ch = 0, focusY = 0.5;

    function measure() {
      top = section.getBoundingClientRect().top + window.pageYOffset;
      range = Math.max(1, section.offsetHeight - stage.offsetHeight);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      cw = Math.max(1, Math.round(media.clientWidth * dpr));
      ch = Math.max(1, Math.round(media.clientHeight * dpr));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      focusY = small ? 0.42 : 0.5;
      lastKey = -1;
    }

    function draw(img, alpha) {
      var iw = img.naturalWidth, ih = img.naturalHeight;
      var s = Math.max(cw / iw, ch / ih), dw = iw * s, dh = ih * s;
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, (cw - dw) / 2, (ch - dh) * focusY, dw, dh);
    }

    function nearest(i) {
      if (frames[i]) return i;
      for (var d = 1; d < FRAMES; d++) {
        if (i - d >= 0 && frames[i - d]) return i - d;
        if (i + d < FRAMES && frames[i + d]) return i + d;
      }
      return -1;
    }

    function render(p) {
      var pos = clamp(p / END, 0, 1) * (FRAMES - 1);
      var key = Math.round(pos * 60);
      if (key === lastKey) return;
      var a = Math.floor(pos), b = Math.min(a + 1, FRAMES - 1), t = pos - a;
      var ia = nearest(a);
      if (ia < 0) return;
      lastKey = key;
      draw(frames[ia], 1);
      // fundido entre fotogramas vecinos: el movimiento no salta aunque sean 15 por segundo
      if (t > 0.04 && ia === a && frames[b]) draw(frames[b], t);
      ctx.globalAlpha = 1;
      if (!canvas.classList.contains("is-ready")) canvas.classList.add("is-ready");
    }

    function ui(p) {
      bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
      if (hint) hint.style.opacity = String(clamp(1 - p * 8, 0, 1));
    }

    function read() { target = clamp((window.pageYOffset - top) / range, 0, 1); }

    function tick(now) {
      var dt = lastT ? Math.min(now - lastT, 64) : 16.7;
      lastT = now;
      current += (target - current) * (1 - Math.pow(1 - EASE, dt / 16.7));
      if (Math.abs(target - current) < 0.0003) current = target;
      render(current); ui(current);
      if (current !== target) requestAnimationFrame(tick);
      else { running = false; lastT = 0; }
    }
    function kick() { if (!running) { running = true; requestAnimationFrame(tick); } }

    // Carga por pasadas: primero 1 de cada 8, luego 1 de cada 4, 2 y el resto.
    // Así el scroll ya funciona con pocos fotogramas y se va afinando.
    var order = [], seen = {};
    [8, 4, 2, 1].forEach(function (step) {
      for (var i = 0; i < FRAMES; i += step) if (!seen[i]) { seen[i] = 1; order.push(i); }
    });
    if (order.indexOf(FRAMES - 1) < 8) { order.splice(order.indexOf(FRAMES - 1), 1); order.splice(8, 0, FRAMES - 1); }

    function load(i) {
      return new Promise(function (resolve) {
        var img = new Image();
        img.decoding = "async";
        img.src = src(i);
        var done = function () { frames[i] = img; lastKey = -1; kick(); resolve(); };
        if (img.decode) img.decode().then(done, function () { img.onload = done; img.onerror = resolve; if (img.complete) done(); });
        else { img.onload = done; img.onerror = resolve; }
      });
    }
    function pump() {
      var queue = order.slice(), active = 0, MAX = 6;
      (function next() {
        while (active < MAX && queue.length) {
          active++;
          load(queue.shift()).then(function () { active--; next(); });
        }
      })();
    }

    measure(); read(); current = target;
    if (reduceMotion) {
      // sin movimiento: se queda la imagen fija del inicio
      return;
    }
    var started = false;
    var start = function () { if (!started) { started = true; pump(); } };
    if (document.readyState === "complete") start();
    else { window.addEventListener("load", start, { once: true }); setTimeout(start, 1200); }

    window.addEventListener("scroll", function () { read(); kick(); }, { passive: true });
    var lastW = window.innerWidth, rT;
    window.addEventListener("resize", function () {
      clearTimeout(rT);
      rT = setTimeout(function () {
        // iOS cambia el alto al mostrar/ocultar la barra: solo re-medimos, no recargamos
        var nowSmall = window.matchMedia("(max-width: 899px)").matches;
        if (nowSmall !== small && window.innerWidth !== lastW) { small = nowSmall; }
        lastW = window.innerWidth;
        measure(); read(); kick();
      }, 120);
    });
  })();

  /* ================= Encabezado y botón flotante ================= */
  var topBar = $("#top"), fab = $("#fab"), citaSec = $("#cita"), heroSec = $(".hero");
  var citaVisible = false;
  function onScroll() {
    var y = window.pageYOffset;
    topBar.classList.toggle("is-scrolled", y > 10);
    var pastHero = heroSec ? y > heroSec.offsetHeight - window.innerHeight * 0.6 : y > 400;
    fab.classList.toggle("is-on", pastHero && !citaVisible);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (e) { citaVisible = e[0].isIntersecting; onScroll(); }, { threshold: 0.05 }).observe(citaSec);
  }
  onScroll();

  /* ================= Entrada suave de secciones ================= */
  var reveals = $$(".reveal");
  if (!reduceMotion && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, sibs = el.parentElement ? $$(".reveal", el.parentElement) : [];
        var idx = Math.max(0, sibs.indexOf(el));
        el.style.transitionDelay = Math.min(idx, 5) * 70 + "ms";
        el.classList.add("is-in");
        io.unobserve(el);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  }

  var y = $("#year"); if (y) y.textContent = new Date().getFullYear();

  /* ================= Pedir cita ================= */
  var form = $("#book");
  var steps = $$(".step", form);
  var stepLabels = $$(".book__steps li", form);
  var back = $("#bookBack"), next = $("#bookNext"), send = $("#bookSend"), done = $("#bookDone");
  var barB = $("#bookBar"), live = $("#bookLive");
  var cur = 0;
  var DAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  var DAYS_L = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  // próximos 14 días, domingos marcados
  var daysBox = $("#days");
  var today = new Date(); today.setHours(0, 0, 0, 0);
  for (var d = 0; d < 14; d++) {
    var dt = new Date(today); dt.setDate(today.getDate() + d);
    var sun = dt.getDay() === 0;
    var label = (d === 0 ? "Hoy, " : d === 1 ? "Mañana, " : "") + DAYS_L[dt.getDay()] + " " + dt.getDate() + " de " + MONTHS[dt.getMonth()];
    var lab = document.createElement("label");
    lab.className = "day" + (sun ? " is-sun" : "");
    lab.innerHTML = '<input type="radio" name="day" value="' + label + '" data-sun="' + (sun ? 1 : 0) + '">' +
      "<span><small>" + (d === 0 ? "hoy" : DAYS[dt.getDay()]) + "</small><strong>" + dt.getDate() + "</strong>" +
      (sun ? "<em>sí atendemos</em>" : "") + "</span>";
    lab.setAttribute("aria-label", label + (sun ? ", sí atendemos con cita" : ""));
    daysBox.appendChild(lab);
  }

  var val = function (n) { var el = form.querySelector('[name="' + n + '"]:checked') || form.querySelector('input[type="text"][name="' + n + '"], input[type="tel"][name="' + n + '"]'); return el ? el.value.trim() : ""; };

  function canGo(i) {
    if (i === 0) return !!val("service");
    if (i === 2) return !!val("day");
    if (i === 3) return !!val("slot");
    return true;
  }

  function cleanPhone(v) {
    var digits = v.replace(/\D/g, "");
    if (digits.length === 12 && digits.indexOf("57") === 0) digits = digits.slice(2);
    return digits;
  }
  function checkData(show) {
    var name = form.elements.name, phone = form.elements.phone;
    var okN = name.value.trim().length >= 2;
    var p = cleanPhone(phone.value);
    var okP = /^3\d{9}$/.test(p);
    if (show) {
      setErr(name, okN ? "" : "Escribe tu nombre para saber a quién atendemos.");
      setErr(phone, okP ? "" : (p.length ? "Revisa el número: un celular colombiano tiene 10 dígitos y empieza por 3." : "Escribe tu WhatsApp para confirmarte la cita."));
    }
    return okN && okP;
  }
  function setErr(input, msg) {
    var f = input.closest(".field");
    f.classList.toggle("has-err", !!msg);
    f.querySelector(".err").textContent = msg;
    input.setAttribute("aria-invalid", msg ? "true" : "false");
  }

  function message() {
    var lines = ["Hola, Auténticas. Quiero pedir una cita."];
    lines.push("Servicio: " + val("service"));
    lines.push("Diseño: " + (val("design") || "sin diseño escogido"));
    lines.push("Día preferido: " + val("day"));
    lines.push("Franja: " + val("slot").toLowerCase());
    if (form.elements.note.value.trim()) lines.push("Nota: " + form.elements.note.value.trim());
    lines.push("Nombre: " + form.elements.name.value.trim());
    lines.push("Mi WhatsApp: " + cleanPhone(form.elements.phone.value).replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3"));
    return lines.join("\n");
  }

  function summary() {
    var rows = [
      ["Servicio", val("service"), 0],
      ["Diseño", val("design") || "Sin diseño escogido", 1],
      ["Día", val("day"), 2],
      ["Franja", val("slot") + (form.elements.note.value.trim() ? " · " + form.elements.note.value.trim() : ""), 3],
      ["A nombre de", form.elements.name.value.trim() + " · " + cleanPhone(form.elements.phone.value), 4]
    ];
    var sum = $("#sum"); sum.innerHTML = "";
    rows.forEach(function (r) {
      var div = document.createElement("div");
      var dtEl = document.createElement("dt"); dtEl.textContent = r[0];
      var dd = document.createElement("dd"); dd.textContent = r[1];
      var b = document.createElement("button"); b.type = "button"; b.textContent = "Cambiar";
      b.setAttribute("aria-label", "Cambiar " + r[0].toLowerCase());
      b.addEventListener("click", function () { go(r[2]); });
      div.appendChild(dtEl); div.appendChild(dd); div.appendChild(b);
      sum.appendChild(div);
    });
    var msg = message();
    $("#msgPreview").textContent = msg;
    send.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent(msg);
  }

  function go(i, fromBack) {
    cur = clamp(i, 0, steps.length - 1);
    steps.forEach(function (s, k) {
      s.classList.toggle("is-on", k === cur);
      s.classList.toggle("from-back", k === cur && !!fromBack);
    });
    stepLabels.forEach(function (l, k) { l.classList.toggle("is-on", k === cur); l.classList.toggle("is-done", k < cur); });
    barB.style.transform = "scaleX(" + ((cur + 1) / steps.length).toFixed(4) + ")";
    back.hidden = cur === 0;
    var last = cur === steps.length - 1;
    next.hidden = last; send.hidden = !last; done.hidden = true;
    if (last) summary();
    updateNext();
    live.textContent = "Paso " + (cur + 1) + " de " + steps.length + ": " + steps[cur].querySelector("legend").textContent;
  }

  function updateNext() {
    var ok = canGo(cur);
    next.setAttribute("aria-disabled", ok ? "false" : "true");
    next.textContent = cur === 1 && !val("design") ? "Saltar este paso" : cur === 4 ? "Ver resumen" : "Siguiente";
    var h = steps[cur].querySelector("[data-hint]");
    if (h && ok) h.classList.remove("is-on");
  }

  next.addEventListener("click", function () {
    if (!canGo(cur)) {
      var h = steps[cur].querySelector("[data-hint]");
      if (h) h.classList.add("is-on");
      return;
    }
    if (cur === 4 && !checkData(true)) {
      var bad = form.querySelector('[aria-invalid="true"]'); if (bad) bad.focus();
      return;
    }
    go(cur + 1);
    scrollToForm();
  });
  back.addEventListener("click", function () { go(cur - 1, true); scrollToForm(); });
  send.addEventListener("click", function () {
    summary();
    setTimeout(function () { done.hidden = false; }, 400);
  });

  form.addEventListener("change", function (e) {
    updateNext();
    if (e.target.name === "design") syncDesign(e.target.value);
    // escoger avanza solo en pasos de una opción, con una pausa para ver lo escogido
    if (e.target.type === "radio" && (cur === 0 || cur === 2) && canGo(cur)) {
      setTimeout(function () { if (canGo(cur)) { go(cur + 1); } }, 260);
    }
    $$(".mini", form).forEach(function (m) { m.classList.toggle("is-checked", m.querySelector("input").checked); });
  });
  form.addEventListener("input", function (e) {
    if ((e.target.name === "name" || e.target.name === "phone") && e.target.closest(".has-err")) checkData(true);
  });
  form.addEventListener("submit", function (e) { e.preventDefault(); next.click(); });
  form.elements.phone.addEventListener("blur", function () { if (this.value) checkData(true); });

  function scrollToForm() {
    var r = form.getBoundingClientRect();
    if (r.top < 70 || r.top > window.innerHeight * 0.5) {
      window.scrollTo({ top: window.pageYOffset + r.top - 90, behavior: reduceMotion ? "auto" : "smooth" });
    }
  }

  function setRadio(name, value) {
    var el = form.querySelector('[name="' + name + '"][value="' + value.replace(/"/g, '\\"') + '"]');
    if (el) el.checked = true;
    $$(".mini", form).forEach(function (m) { m.classList.toggle("is-checked", m.querySelector("input").checked); });
  }

  // "Pedir con este" desde servicios
  $$("[data-service]").forEach(function (b) {
    b.addEventListener("click", function () {
      setRadio("service", b.getAttribute("data-service"));
      go(1);
      citaSec.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
  });

  // "Quiero este" desde diseños
  function syncDesign(v) {
    $$(".look__pick").forEach(function (b) {
      var on = b.getAttribute("data-design") === v;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.textContent = on ? "Escogido ✓" : "Quiero este";
      b.closest(".look").classList.toggle("is-picked", on);
    });
  }
  $$(".look__pick").forEach(function (b) {
    b.addEventListener("click", function () {
      var v = b.getAttribute("data-design");
      setRadio("design", v);
      syncDesign(v);
      go(val("service") ? 2 : 0);
      setTimeout(function () { citaSec.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }); }, 220);
    });
  });

  // "Pedir cita para el domingo": deja escogido el próximo domingo
  $$("[data-sunday]").forEach(function (a) {
    a.addEventListener("click", function () {
      var s = form.querySelector('[name="day"][data-sun="1"]');
      if (s) s.checked = true;
      go(0);
    });
  });

  go(0);
})();

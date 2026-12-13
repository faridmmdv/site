(function () {
  "use strict";
  var root = document.documentElement;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ready = false;

  function setReady() {
    if (ready) return;
    ready = true;
    root.classList.add("ready");
  }

  /* ---------------------------------------------------------------
     1. Intro: particles fly in and spell the name, link up like a
        graph, then scatter. About 1.9 seconds, plays once a session.
  --------------------------------------------------------------- */
  function runIntro(done) {
    var intro = document.getElementById("intro");
    var cv = document.getElementById("intro-canvas");
    if (!intro || !cv || root.classList.contains("no-intro")) { done(); return; }

    try { sessionStorage.setItem("fm.intro2", "1"); } catch (e) {}

    var ctx = cv.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = window.innerWidth, H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.scale(dpr, dpr);

    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      intro.classList.add("out");
      setReady();
      setTimeout(function () { intro.remove(); done(); }, 480);
    }
    // Skip with click or key. Hard stop so the page can never get stuck.
    intro.addEventListener("click", finish);
    window.addEventListener("keydown", finish, { once: true });
    setTimeout(finish, 3200);

    var text = "Farid Mammadov";
    var fontSize = Math.min(W * 0.115, 150);
    var family = '"Bricolage Grotesque", "Segoe UI", system-ui, sans-serif';

    function start() {
      // Sample the pixels of the name from an offscreen canvas.
      var off = document.createElement("canvas");
      var oc = off.getContext("2d");
      oc.font = "700 " + fontSize + "px " + family;
      var tw = Math.ceil(oc.measureText(text).width);
      var maxW = W * 0.9;
      if (tw > maxW) { fontSize *= maxW / tw; oc.font = "700 " + fontSize + "px " + family; tw = Math.ceil(oc.measureText(text).width); }
      off.width = tw + 20; off.height = Math.ceil(fontSize * 1.4);
      oc.font = "700 " + fontSize + "px " + family;
      oc.textBaseline = "middle"; oc.fillStyle = "#fff";
      oc.fillText(text, 10, off.height / 2);
      var img = oc.getImageData(0, 0, off.width, off.height).data;

      var step = Math.max(3, Math.round(fontSize / 15));
      var ox = (W - off.width) / 2, oy = (H - off.height) / 2;
      var P = [];
      for (var y = 0; y < off.height; y += step) {
        for (var x = 0; x < off.width; x += step) {
          if (img[((y * off.width) + x) * 4 + 3] > 140) {
            var a = Math.random() * Math.PI * 2, r = Math.max(W, H) * (0.55 + Math.random() * 0.5);
            P.push({
              tx: ox + x, ty: oy + y,
              sx: W / 2 + Math.cos(a) * r, sy: H / 2 + Math.sin(a) * r,
              vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2,
              delay: Math.random() * 0.25,
              hot: Math.random() < 0.1
            });
          }
        }
      }
      var link = step * 1.75, link2 = link * link;

      var T_IN = 1000, T_HOLD = 1450, T_END = 1900; // milliseconds
      var t0 = performance.now();

      function ease(t) { return 1 - Math.pow(1 - t, 3); }

      function frame(now) {
        if (finished) return;
        var t = now - t0;
        ctx.clearRect(0, 0, W, H);

        var pos = new Array(P.length);
        var scatter = t > T_HOLD ? (t - T_HOLD) / (T_END - T_HOLD) : 0;
        for (var i = 0; i < P.length; i++) {
          var p = P[i];
          var k = Math.min(1, Math.max(0, (t / T_IN - p.delay) / (1 - p.delay)));
          var e = ease(k);
          var x = p.sx + (p.tx - p.sx) * e;
          var y = p.sy + (p.ty - p.sy) * e;
          if (scatter > 0) { var s = scatter * scatter * 160; x += p.vx * s; y += p.vy * s; }
          pos[i] = [x, y];
        }

        // Links appear once the letters have formed: nearby points connect.
        var linkA = Math.min(1, Math.max(0, (t - T_IN * 0.7) / 350)) * (1 - scatter);
        if (linkA > 0) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = "rgba(255,180,84," + (0.32 * linkA).toFixed(3) + ")";
          ctx.beginPath();
          for (var a2 = 0; a2 < P.length; a2++) {
            for (var b = a2 + 1; b < P.length; b++) {
              var dx = pos[a2][0] - pos[b][0], dy = pos[a2][1] - pos[b][1];
              if (dx * dx + dy * dy < link2) { ctx.moveTo(pos[a2][0], pos[a2][1]); ctx.lineTo(pos[b][0], pos[b][1]); }
            }
          }
          ctx.stroke();
        }
        var alpha = 1 - scatter;
        for (var j = 0; j < P.length; j++) {
          ctx.fillStyle = P[j].hot ? "rgba(255,180,84," + alpha + ")" : "rgba(236,235,230," + alpha + ")";
          ctx.beginPath();
          ctx.arc(pos[j][0], pos[j][1], P[j].hot ? 2.4 : 1.7, 0, 6.2832);
          ctx.fill();
        }
        if (t >= T_END) { finish(); return; }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    // Wait briefly for the display font so the sampled letters are the right shape.
    var go = false;
    function once() { if (go) return; go = true; start(); }
    if (document.fonts && document.fonts.load) {
      Promise.race([
        document.fonts.load("700 100px " + family, text),
        new Promise(function (r) { setTimeout(r, 400); })
      ]).then(once, once);
    } else { once(); }
  }

  /* ---------------------------------------------------------------
     2. Background network: a graph that drifts and reacts to the cursor.
  --------------------------------------------------------------- */
  function network() {
    var cv = document.getElementById("net");
    if (!cv) return;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W, H, nodes = [], mouse = { x: -9999, y: -9999 }, running = true;
    var LINK = 140, MOUSE_R = 190;

    function size() {
      W = window.innerWidth; H = window.innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.max(28, Math.min(90, Math.round((W * H) / 17000)));
      while (nodes.length < n) nodes.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25, r: 1 + Math.random() * 1.4 });
      nodes.length = n;
    }
    size();
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
    window.addEventListener("pointerleave", function () { mouse.x = mouse.y = -9999; });
    // Click anywhere on empty space to drop a new node into the graph.
    window.addEventListener("pointerdown", function (e) {
      if (e.target.closest && e.target.closest("a, button, .sk, .portrait")) return;
      nodes.push({ x: e.clientX, y: e.clientY, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, r: 2.4, born: performance.now() });
      if (nodes.length > 130) nodes.splice(0, 1);
    }, { passive: true });
    document.addEventListener("visibilitychange", function () { running = !document.hidden; if (running) requestAnimationFrame(draw); });

    function draw() {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      var i, j, n, m;
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        if (!reduced) {
          n.x += n.vx; n.y += n.vy;
          if (n.x < -10) n.x = W + 10; else if (n.x > W + 10) n.x = -10;
          if (n.y < -10) n.y = H + 10; else if (n.y > H + 10) n.y = -10;
          var mdx = n.x - mouse.x, mdy = n.y - mouse.y, md = mdx * mdx + mdy * mdy;
          if (md < MOUSE_R * MOUSE_R && md > 1) { var f = (1 - Math.sqrt(md) / MOUSE_R) * 0.6; n.x += (mdx / Math.sqrt(md)) * f; n.y += (mdy / Math.sqrt(md)) * f; }
        }
      }
      ctx.lineWidth = 1;
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        for (j = i + 1; j < nodes.length; j++) {
          m = nodes[j];
          var dx = n.x - m.x, dy = n.y - m.y, d = dx * dx + dy * dy;
          if (d < LINK * LINK) {
            ctx.strokeStyle = "rgba(236,235,230," + (0.13 * (1 - Math.sqrt(d) / LINK)).toFixed(3) + ")";
            ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(m.x, m.y); ctx.stroke();
          }
        }
        var cdx = n.x - mouse.x, cdy = n.y - mouse.y, cd = Math.sqrt(cdx * cdx + cdy * cdy);
        if (cd < MOUSE_R) {
          ctx.strokeStyle = "rgba(255,180,84," + (0.55 * (1 - cd / MOUSE_R)).toFixed(3) + ")";
          ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
        }
      }
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        var near = Math.hypot(n.x - mouse.x, n.y - mouse.y) < MOUSE_R;
        var pop = n.born ? Math.max(0, 1 - (performance.now() - n.born) / 700) : 0;
        ctx.fillStyle = near || pop ? "rgba(255,180,84," + (0.9) + ")" : "rgba(236,235,230,0.38)";
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r + pop * 5, 0, 6.2832); ctx.fill();
      }
      if (!reduced) requestAnimationFrame(draw);
    }
    draw();
  }

  /* ---------------------------------------------------------------
     3. Projects: reveal, focus follows scroll, spine fills, click to open.
  --------------------------------------------------------------- */
  function projects() {
    var list = document.getElementById("plist");
    if (!list) return;
    var rows = Array.prototype.slice.call(list.querySelectorAll(".proj"));
    var fill = document.getElementById("spine-fill");

    // Click a name to open its description. One open at a time.
    rows.forEach(function (row) {
      var btn = row.querySelector(".proj-btn");
      btn.addEventListener("click", function () {
        var open = !row.classList.contains("open");
        rows.forEach(function (r) {
          r.classList.remove("open");
          r.querySelector(".proj-btn").setAttribute("aria-expanded", "false");
        });
        if (open) {
          row.classList.add("open");
          btn.setAttribute("aria-expanded", "true");
        }
      });
    });

    // Reveal each name the first time it scrolls into view.
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } });
      }, { threshold: 0.35 });
      rows.forEach(function (r) { io.observe(r); });
    } else { rows.forEach(function (r) { r.classList.add("seen"); }); }

    var ticking = false;
    function update() {
      ticking = false;
      var vh = window.innerHeight, mid = vh * 0.55;
      var lr = list.getBoundingClientRect();
      rows.forEach(function (r) {
        var b = r.querySelector(".proj-btn");
        var br = b.getBoundingClientRect();
        var dist = Math.abs(br.top + br.height / 2 - mid);
        var f = reduced ? 1 : Math.max(0, 1 - dist / (vh * 0.5));
        b.style.setProperty("--f", f.toFixed(3));
        r.classList.toggle("passed", br.top + 28 < mid);
      });
      var h = Math.max(0, Math.min(lr.height, mid - lr.top));
      fill.style.height = h + "px";
    }
    function req() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    window.addEventListener("scroll", req, { passive: true });
    window.addEventListener("resize", req);
    list.addEventListener("transitionend", req);
    update();
  }

  /* ---------------------------------------------------------------
     4. Skills: tap or click a group to light it up.
  --------------------------------------------------------------- */
  function skills() {
    var wrap = document.querySelector(".skills");
    if (!wrap) return;
    var groups = Array.prototype.slice.call(wrap.querySelectorAll(".sk"));
    groups.forEach(function (g) {
      g.setAttribute("tabindex", "0");
      function toggle() {
        var on = !g.classList.contains("on");
        groups.forEach(function (o) { o.classList.remove("on"); });
        if (on) g.classList.add("on");
        wrap.classList.toggle("has-on", on);
      }
      g.addEventListener("click", toggle);
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
    });
  }

  /* ---------------------------------------------------------------
     Boot. Anything that fails must never leave the page hidden.
  --------------------------------------------------------------- */
  function safe(fn) { try { fn(); } catch (e) { if (window.console) console.error(e); } }
  safe(network);
  safe(projects);
  safe(skills);
  if (root.classList.contains("no-intro")) { setReady(); }
  else { try { runIntro(function () {}); } catch (e) { setReady(); var i = document.getElementById("intro"); if (i) i.remove(); } }
  setTimeout(setReady, 3600);
})();

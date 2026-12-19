// The review loop: a story in nine steps on the home page, drawn as isometric hairlines in SVG.
// Scrolling picks the step; the step then plays by itself and waits there for the next scroll.
// An app goes round build, submit, review, rejected, fix, three times across both stores.
// Then the same app is checked on the developer's machine first and leaves the loop approved.
// Without JS the steps are a plain list; with reduced motion the final frame is shown, not animated.
(() => {
  const root = document.querySelector("[data-loop]");
  if (!root) return;
  const NS = "http://www.w3.org/2000/svg";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mk = (tag, a, parent) => { const n = document.createElementNS(NS, tag); for (const k in a || {}) n.setAttribute(k, a[k]); if (parent) parent.appendChild(n); return n; };
  const txt = (parent, x, y, s, cls, extra) => { const t = mk("text", Object.assign({ x, y, class: cls }, extra), parent); t.textContent = s; return t; };
  const C = Math.cos(Math.PI / 6);
  const iso = (ox, oy) => (x, y, z) => [ox + (x - y) * C, oy + (x + y) * 0.5 - z];
  const P = (f, list) => list.map((q) => f(q[0], q[1], q[2]).map((v) => v.toFixed(1)).join(",")).join(" ");
  function box(g, f, cx, cy, cz, w, d, h, cls) {
    cls = cls ? " " + cls : "";
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - d / 2, y1 = cy + d / 2, z0 = cz, z1 = cz + h;
    mk("polygon", { points: P(f, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]), class: "f-r" + cls }, g);
    mk("polygon", { points: P(f, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]), class: "f-l" + cls }, g);
    return mk("polygon", { points: P(f, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]), class: "f-t" + cls }, g);
  }
  const seg = (g, f, a, b, cls) => { const p = f(a[0], a[1], a[2]), q = f(b[0], b[1], b[2]); return mk("line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], class: cls }, g); };
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const span = (p, a, b) => clamp((p - a) / (b - a));

  // ---------- geometry ----------
  const VW = 800;
  let narrow = false;
  const W = 1200, H = 780, CX = 600, CY = 400, RX = 370, RY = 195;
  const svg = mk("svg", { viewBox: `0 0 ${W} ${H}`, class: "loop-svg", "aria-hidden": "true", focusable: "false" });
  root.querySelector(".loop-stage").appendChild(svg);
  const layer = (cls) => mk("g", { class: cls }, svg);
  const gTrack = layer("l-track"), gTrails = layer("l-trails"), gSt = layer("l-stations"), gCenter = layer("l-center"), gTok = layer("l-token");
  const ellD = (s) => { const rx = RX * s, ry = RY * s; return `M${CX - rx} ${CY}A${rx} ${ry} 0 1 1 ${CX + rx} ${CY}A${rx} ${ry} 0 1 1 ${CX - rx} ${CY}`; };
  const ell = (f) => { const a = Math.PI + 2 * Math.PI * f; return [CX + RX * Math.cos(a), CY + RY * Math.sin(a)]; };

  mk("path", { d: ellD(1), class: "track" }, gTrack);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = i % 10 === 0 ? 0.93 : 0.955;
    mk("line", { x1: CX + RX * k * c, y1: CY + RY * k * s, x2: CX + RX * 0.97 * c, y2: CY + RY * 0.97 * s, class: i % 10 ? "tick" : "tick major" }, gTrack);
  }
  const trails = [1.045, 1.09, 1.135].map((s) => mk("path", { d: ellD(s), class: "trail", pathLength: 1, "stroke-dasharray": "1 1", "stroke-dashoffset": 1 }, gTrails));
  [0, 0.25, 0.5, 0.75].forEach((f) => { const [x, y] = ell(f); mk("circle", { cx: x, cy: y, r: 3.5, class: "node" }, gTrack); });

  // laptop: your machine
  const gLap = mk("g", { class: "st-lap" }, gSt);
  { const f = iso(98, 440);
    box(gLap, f, 0, 0, 0, 70, 100, 5);
    for (let r = 0; r < 4; r++) seg(gLap, f, [8 + r * 9, -36, 5], [8 + r * 9, 30, 5], "keys");
    box(gLap, f, -33, 0, 5, 4, 100, 70);
    [[54, 62], [46, 40], [38, 70], [30, 52], [22, 34], [14, 58]].forEach(([z, len], i) => seg(gLap, f, [-30.8, 40 - (i % 2) * 8, z + 2], [-30.8, 40 - (i % 2) * 8 - len, z + 2], "code"));
    txt(gSt, 98, 548, "YOUR MACHINE", "lbl", { "text-anchor": "middle" });
  }
  const rings = [0, 1, 2].map(() => mk("ellipse", { cx: 98, cy: 440, rx: 0, ry: 0, class: "scan-ring", opacity: 0 }, gSt));

  // crate: the upload
  { const g = mk("g", {}, gSt), f = iso(600, 128);
    box(g, f, 0, 0, 0, 62, 62, 42);
    seg(g, f, [0, -31, 42], [0, 31, 42], "tape"); seg(g, f, [0, 31, 42], [0, 31, 0], "tape");
    seg(g, f, [-31, 0, 42], [31, 0, 42], "tape"); seg(g, f, [31, 0, 42], [31, 0, 0], "tape");
  }
  const crateLbl = txt(gSt, 600, 34, "UPLOAD  app.ipa", "lbl", { "text-anchor": "middle" });

  // gate: the review
  const gGate = mk("g", { class: "st-gate" }, gSt);
  let beam, scan;
  { const f = iso(970, 400);
    box(gGate, f, 0, -56, 0, 14, 14, 132);
    beam = mk("polygon", { points: P(f, [[0, -49, 0], [0, 49, 0], [0, 49, 132], [0, -49, 132]]), class: "beam" }, gGate);
    const s0 = f(0, -49, 66), s1 = f(0, 49, 66);
    scan = mk("line", { x1: s0[0], y1: s0[1], x2: s1[0], y2: s1[1], class: "scan" }, gGate);
    box(gGate, f, 0, 56, 0, 14, 14, 132);
    box(gGate, f, 0, 0, 132, 14, 126, 14);
  }
  const gateLbl = txt(gSt, 950, 214, "APP REVIEW", "lbl", { "text-anchor": "middle" });

  // tray: the rejection letter
  const gTray = mk("g", { class: "st-tray" }, gSt);
  { const f = iso(600, 676);
    box(gTray, f, 0, 0, 0, 84, 62, 8);
    box(gTray, f, 0, 0, 8, 56, 40, 2, "letter");
    [[-16, 30], [-8, 22], [0, 30], [8, 14]].forEach(([x, len]) => seg(gTray, f, [x, -14, 10], [x, -14 + len, 10], "ink"));
  }
  txt(gSt, 600, 762, "REJECTION", "lbl", { "text-anchor": "middle" });

  // pad: approved, dim until the end
  const gPad = mk("g", { class: "pad" }, gSt);
  const PAD = [1110, 270];
  const padGlow = mk("ellipse", { cx: PAD[0], cy: PAD[1] + 4, rx: 120, ry: 62, class: "pad-glow" }, gPad);
  { const f = iso(PAD[0], PAD[1]);
    box(gPad, f, 0, 0, 0, 78, 78, 10);
    box(gPad, f, 0, 0, 10, 58, 58, 2);
    const a = f(-14, 6, 12), b = f(-2, 16, 12), c = f(18, -14, 12);
    mk("polyline", { points: `${a} ${b} ${c}`, class: "check" }, gPad);
  }
  const burst = mk("g", { class: "burst" }, gPad);
  const bursts = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a) * 0.55;
    bursts.push(mk("line", { x1: PAD[0] + 96 * c, y1: PAD[1] - 4 + 96 * s, x2: PAD[0] + 128 * c, y2: PAD[1] - 4 + 128 * s, pathLength: 1, "stroke-dasharray": "1 1", "stroke-dashoffset": 1 }, burst));
  }
  txt(gPad, PAD[0], 356, "READY FOR DISTRIBUTION", "lbl lbl-ok", { "text-anchor": "middle" });

  // centre: which store, the rejection stamps, the findings
  const water = txt(gCenter, CX, CY - 118, "App Store", "watermark", { "text-anchor": "middle" });
  const stamp = (label, sub, cls, rot, dx, dy) => {
    const g = mk("g", { class: "stamp " + cls, opacity: 0 }, gCenter);
    mk("rect", { x: -178, y: -54, width: 356, height: 108, rx: 9, class: "st-o" }, g);
    mk("rect", { x: -169, y: -45, width: 338, height: 90, rx: 5, class: "st-i" }, g);
    txt(g, 0, 8, label, "st-t", { "text-anchor": "middle" });
    txt(g, 0, 33, sub, "st-s", { "text-anchor": "middle" });
    return { g, rot, dx, dy };
  };
  const LAPS = [
    { store: "App Store", file: "app.ipa", gate: "APP REVIEW", days: [1, 3], st: ["Uploading", "Waiting for Review", "In Review", "Rejected", "Fixing"] },
    { store: "Google Play", file: "app.aab", gate: "GOOGLE PLAY REVIEW", days: [4, 7], st: ["Uploading", "Changes in review", "Changes in review", "Rejected", "Fixing"] },
    { store: "App Store", file: "app.ipa", gate: "APP REVIEW", days: [8, 12], st: ["Uploading", "Waiting for Review", "In Review", "Rejected", "Fixing"] },
  ];
  const stamps = [
    stamp("REJECTED", "Guideline 3.1.2(c) · App Store", "bad", -7, 0, 0),
    stamp("REJECTED", "Account deletion · Google Play", "bad", 5, 26, -34),
    stamp("REJECTED", "Guideline 2.1 · App Store", "bad", -3, -20, 30),
  ];
  const ok = stamp("APPROVED", "App Store · Google Play", "good", -4, 0, 0);
  const CHIPS = [["3.1.2(c)", "Terms of Use link on the paywall", "app/paywall.tsx"], ["Play", "Account deletion inside the app", "app/settings.tsx"], ["2.1", "Demo account in the review notes", "review_packet"]];
  const chips = CHIPS.map(([code, title, file]) => {
    const g = mk("g", { class: "chip", opacity: 0 }, gCenter);
    mk("rect", { x: -200, y: -27, width: 400, height: 54, rx: 9, class: "chip-r" }, g);
    mk("circle", { cx: -180, cy: 0, r: 4, class: "chip-dot" }, g);
    txt(g, -166, 4, code, "chip-c");
    txt(g, -86, -3, title, "chip-t");
    txt(g, -86, 15, file, "chip-f");
    txt(g, 186, 4, "FIXED", "chip-ok", { "text-anchor": "end" });
    return g;
  });

  // the app itself
  const tok = mk("g", { class: "tok" }, gTok);
  const tokGlow = mk("circle", { cx: 0, cy: 0, r: 40, class: "tok-glow" }, tok);
  { const f = iso(0, 0); box(tok, f, 0, 0, 0, 24, 40, 4); mk("polygon", { points: P(f, [[-9, -16, 4], [9, -16, 4], [9, 16, 4], [-9, 16, 4]]), class: "tok-scr" }, tok); }

  // ---------- HUD ----------
  const M = {}; root.querySelectorAll("[data-m]").forEach((n) => (M[n.dataset.m] = n));
  const steps = [...root.querySelectorAll(".loop-steps li")];
  // Where each step ends on the story's timeline (0 to 1) and how long it takes to play, in ms.
  const PLAY = [[0.055, 900], [0.118, 1000], [0.155, 700], [0.355, 2100], [0.555, 1900], [0.712, 1900], [0.765, 900], [0.872, 1400], [1, 1500]];
  const bar = root.querySelector(".loop-bar i");
  const shown = {};
  const set = (k, v) => { if (M[k] && shown[k] !== v) { shown[k] = v; M[k].textContent = v; } };
  const cls = (el, c, on) => el.classList.toggle(c, !!on);
  const bez = (u) => { const p0 = [970, 400], p1 = [1040, 400], p2 = [1090, 330], p3 = [PAD[0], PAD[1] - 10]; const v = 1 - u;
    return [0, 1].map((i) => v * v * v * p0[i] + 3 * v * v * u * p1[i] + 3 * v * u * u * p2[i] + u * u * u * p3[i]); };
  const KEY = [[0, 0], [0.2, 0.25], [0.3, 0.25], [0.45, 0.5], [0.6, 0.5], [0.72, 0.75], [0.85, 0.75], [1, 1]];
  const pw = (k, t) => { for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const [a, fa] = k[i - 1], [b, fb] = k[i]; return fa + (fb - fa) * ease((t - a) / (b - a)); } return k[k.length - 1][1]; };
  const placeStamp = (s, a, o) => { s.g.setAttribute("opacity", o.toFixed(3)); s.g.setAttribute("transform", `translate(${CX + s.dx} ${CY + s.dy}) rotate(${s.rot}) scale(${(1.45 - 0.45 * a).toFixed(3)})`); };

  function render(p, ms = 0) {
    let pos, bad = 0, good = 0, beamC = "", beamO = 0, scanZ = 0.5;
    const fade = p < 0.6 ? 1 : 1 - span(p, 0.6, 0.64);
    gTrails.setAttribute("opacity", fade.toFixed(3));
    if (p < 0.6) {
      const li = Math.min(2, Math.floor(p / 0.2)), t = (p - li * 0.2) / 0.2, L = LAPS[li], f = pw(KEY, t);
      pos = ell(f);
      trails.forEach((tr, i) => tr.setAttribute("stroke-dashoffset", i < li ? 0 : i === li ? (1 - f).toFixed(4) : 1));
      const ph = t < 0.2 ? 0 : t < 0.3 ? 1 : t < 0.6 ? 2 : t < 0.85 ? 3 : 4;
      set("status", L.st[ph]); set("store", L.store); set("day", "Day " + Math.round(L.days[0] + (L.days[1] - L.days[0]) * t)); set("rej", String(li + (t >= 0.62 ? 1 : 0)));
      water.textContent = L.store; gateLbl.textContent = L.gate; crateLbl.textContent = "UPLOAD  " + L.file;
      if (ph === 2) { beamC = "amber"; beamO = 0.16; scanZ = 0.5 + 0.45 * Math.sin(ms / 260); }
      if (t >= 0.6 && t < 0.78) { beamC = "red"; beamO = 0.22 * (1 - span(t, 0.6, 0.78)); }
      bad = t >= 0.62 && t < 0.88;
      cls(gTray, "hot", t >= 0.62 && t < 0.86);
      stamps.forEach((s, k) => { const a = k < li ? 1 : k === li ? span(t, 0.62, 0.7) : 0; placeStamp(s, ease(a), (k < li ? 0.08 : a) * fade); });
      chips.forEach((c) => c.setAttribute("opacity", 0)); rings.forEach((r) => r.setAttribute("opacity", 0));
      cls(gLap, "scanning", 0); cls(gPad, "lit", 0); placeStamp(ok, 0, 0);
      bursts.forEach((b) => b.setAttribute("stroke-dashoffset", 1)); padGlow.setAttribute("opacity", 0);
    } else {
      stamps.forEach((s, k) => placeStamp(s, 1, (k < 2 ? 0.08 : 1) * fade));
      cls(gTray, "hot", 0);
      water.textContent = "Both stores"; gateLbl.textContent = "STORE REVIEW"; crateLbl.textContent = "UPLOAD  app.ipa · app.aab";
      set("store", "Both stores"); set("rej", "0"); set("day", p >= 0.94 ? "Day 2" : "Day 1");
      // scan on your machine
      cls(gLap, "scanning", p > 0.64 && p < 0.75);
      rings.forEach((r, i) => { const fr = (ms / 1500 + i / 3) % 1, R = 40 + fr * 110, on = p > 0.64 && p < 0.75;
        r.setAttribute("rx", (R * C * Math.SQRT2).toFixed(1)); r.setAttribute("ry", (R * Math.SQRT1_2).toFixed(1)); r.setAttribute("opacity", on ? ((1 - fr) * 0.8).toFixed(3) : 0); });
      const out = 1 - span(p, 0.775, 0.8);
      chips.forEach((c, i) => {
        const a = ease(span(p, 0.65 + i * 0.014, 0.68 + i * 0.014));
        const x = 98 + (CX - 98) * a, y = 440 + (CY - 62 + i * 66 - 440) * a;
        c.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(0.6 + 0.4 * a).toFixed(3)})`);
        c.setAttribute("opacity", (a * out).toFixed(3));
        cls(c, "fixed", p > 0.715 + i * 0.016);
      });
      // submit and review, then out of the loop
      if (p < 0.78) { pos = ell(0); set("status", p < 0.64 ? "Rewinding" : p < 0.75 ? "Scanning locally" : "Ready to submit"); }
      else if (p < 0.88) {
        const f = pw([[0.78, 0], [0.815, 0.25], [0.835, 0.25], [0.88, 0.5]], p); pos = ell(f);
        set("status", f < 0.24 ? "Uploading" : f < 0.26 ? "Waiting for Review" : "In Review");
        if (f > 0.4) { beamC = "green"; beamO = 0.2; scanZ = 0.5 + 0.45 * Math.sin(ms / 260); }
      } else {
        const u = ease(span(p, 0.88, 0.94)); pos = bez(u);
        beamC = "green"; beamO = 0.2 * (1 - u);
        set("status", p >= 0.94 ? "Ready for Distribution" : "In Review");
      }
      const win = span(p, 0.93, 0.98);
      good = p >= 0.9;
      cls(gPad, "lit", p >= 0.92);
      padGlow.setAttribute("opacity", (0.16 * win).toFixed(3));
      bursts.forEach((b) => b.setAttribute("stroke-dashoffset", (1 - win).toFixed(3)));
      placeStamp(ok, ease(span(p, 0.94, 0.985)), span(p, 0.94, 0.97));
    }
    beam.setAttribute("class", "beam " + beamC); beam.setAttribute("fill-opacity", beamO.toFixed(3));
    const f = iso(970, 400), z = 8 + scanZ * 116, a = f(0, -49, z), b = f(0, 49, z);
    scan.setAttribute("x1", a[0]); scan.setAttribute("y1", a[1]); scan.setAttribute("x2", b[0]); scan.setAttribute("y2", b[1]);
    scan.setAttribute("class", "scan " + beamC); scan.setAttribute("opacity", beamO ? 1 : 0);
    tok.setAttribute("transform", `translate(${pos[0].toFixed(1)} ${(pos[1] - 4).toFixed(1)})`);
    // on portrait screens a narrower camera follows the app round the loop
    if (narrow) { const vx = Math.max(0, Math.min(W - VW, pos[0] - VW / 2)); svg.setAttribute("viewBox", `${vx.toFixed(1)} 0 ${VW} ${H}`); }
    tok.setAttribute("class", "tok" + (bad ? " bad" : good ? " good" : ""));
  }

  if (calm) { root.classList.add("calm"); render(1); return; }
  root.classList.add("live");
  const N = PLAY.length, next = root.querySelector(".loop-next"), stage = root.querySelector(".loop-stage");
  root.style.setProperty("--steps", N);
  let step = -1, cur = 0, from = 0, t0 = 0, dur = 1, playing = false, raf = 0, seen = false;
  const end = (i) => (i < 0 ? 0 : PLAY[i][0]);
  // Steps that keep moving while they wait: the two reviews and the local scan.
  const loops = (i) => i === 1 || i === 5 || i === 7;

  function frame(now) {
    raf = 0;
    if (playing) {
      const u = clamp((now - t0) / dur);
      cur = from + (end(step) - from) * ease(u);
      if (u >= 1) { playing = false; cur = end(step); }
    }
    render(cur, now);
    const a = end(step - 1), into = step < 0 ? 0 : clamp((cur - a) / (end(step) - a));
    bar.style.clipPath = `inset(0 ${(100 - ((Math.max(step, 0) + into) / N) * 100).toFixed(2)}% 0 0)`;
    cls(next, "ready", step >= 0 && !playing && step < N - 1);
    if (seen && (playing || loops(step))) raf = requestAnimationFrame(frame);
  }
  const run = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function go(i) {
    if (i === step) return;
    const back = i < step;
    step = i; from = cur; t0 = performance.now(); playing = true;
    dur = back ? 450 : PLAY[i][1];
    steps.forEach((li, k) => cls(li, "on", k === Math.max(i, 0)));
    run();
  }
  const fit = () => { narrow = stage.clientWidth < stage.clientHeight * 1.25; if (!narrow) svg.setAttribute("viewBox", `0 0 ${W} ${H}`); };
  const room = () => root.offsetHeight - innerHeight;
  const read = () => {
    const top = root.getBoundingClientRect().top;
    // The first step starts once the section fills most of the screen.
    if (top > innerHeight * 0.35) { if (top > innerHeight && step !== -1) { step = -1; cur = 0; playing = false; steps.forEach((li, k) => cls(li, "on", k === 0)); run(); } return; }
    go(Math.max(0, Math.min(N - 1, Math.floor((-top / room()) * N))));
  };
  next.addEventListener("click", () => {
    const i = Math.min(N - 1, Math.max(step, 0) + 1);
    scrollTo({ top: scrollY + root.getBoundingClientRect().top + (room() * (i + 0.3)) / N, behavior: "smooth" });
  });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }).observe(root);
  addEventListener("scroll", read, { passive: true });
  addEventListener("resize", () => { fit(); read(); run(); });
  fit(); render(0); read();
})();

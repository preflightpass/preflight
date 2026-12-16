// PreflightPass site: install tabs, copy, email, and the home page's instruments
// (runway, departure board, flight path, report terminal, radar). Motion is off with reduced motion.
document.documentElement.classList.add("js");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- install tabs, copy, email ---------- */
document.querySelectorAll("[data-tabs]").forEach((box) => {
  const tabs = [...box.querySelectorAll('[role="tab"]')];
  const show = (t) => tabs.forEach((x) => {
    const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1;
    document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
  });
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => show(t));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; show(n); n.focus(); }
    });
  });
});
document.querySelectorAll("[data-copy]").forEach((b) => {
  b.addEventListener("click", async () => {
    const text = document.getElementById(b.dataset.copy).innerText;
    try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Select and copy"; }
    setTimeout(() => (b.textContent = "Copy"), 1600);
  });
});
/* ---------- contact form (Web3Forms: the public key maps to an inbox without showing it) ---------- */
document.querySelectorAll("[data-topic]").forEach((a) => a.addEventListener("click", () => { const t = document.getElementById("topic"); if (t) t.value = a.dataset.topic; }));
const form = document.getElementById("contact-form");
if (form) {
  const status = document.getElementById("form-status"); const btn = form.querySelector('button[type="submit"]'); const opened = Date.now();
  const say = (msg, cls) => { status.textContent = msg; status.className = cls || ""; };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    let bad = null;
    form.querySelectorAll("[required]").forEach((f) => { const ok = f.checkValidity() && f.value.trim(); f.setAttribute("aria-invalid", ok ? "false" : "true"); if (!ok && !bad) bad = f; });
    if (bad) { say("Please fill in your name, a valid email and a message.", "err"); bad.focus(); return; }
    if (form.botcheck.checked || Date.now() - opened < 2500) { say("Message sent. We'll reply within two working days.", "ok"); form.reset(); return; }
    if (!form.dataset.key) { say("The form isn't connected yet. Please try again soon.", "err"); return; }
    btn.disabled = true; say("Sending\u2026");
    const d = Object.fromEntries(new FormData(form));
    try {
      const r = await fetch("https://api.web3forms.com/submit", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ access_key: form.dataset.key, subject: "PreflightPass: " + d.topic, from_name: "PreflightPass website", name: d.name, email: d.email, topic: d.topic, message: d.message, botcheck: "" }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.success !== false) { say("Message sent. We'll reply within two working days.", "ok"); form.reset(); }
      else say("That didn't send. Please try again in a minute.", "err");
    } catch { say("That didn't send. Check your connection and try again.", "err"); }
    btn.disabled = false;
  });
}

/* ---------- one quiet entrance for big panels ---------- */
const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); } }), { threshold: 0.15 });
document.querySelectorAll(".reveal").forEach((el) => (calm ? el.classList.add("in") : seen.observe(el)));

/* ---------- runway at night (hero background) ---------- */
const cv = document.getElementById("runway");
if (cv) {
  const ctx = cv.getContext("2d");
  let W, H, dpr, stars = [], visible = true, t0 = performance.now();
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = Array.from({ length: Math.round(W * H / 5200) }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.56, r: Math.random() * 1.1 + 0.2, p: Math.random() * 6.28 }));
  };
  const draw = (now) => {
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    const hz = H * 0.6, vx = W * 0.72;
    // sky glow over the horizon
    const g = ctx.createLinearGradient(0, hz - H * 0.35, 0, hz + 4);
    g.addColorStop(0, "rgba(5,9,20,0)"); g.addColorStop(1, "rgba(38,74,140,.35)");
    ctx.fillStyle = g; ctx.fillRect(0, hz - H * 0.35, W, H * 0.35 + 4);
    // stars
    for (const s of stars) { ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 0.8 + s.p); ctx.fillStyle = "#cfe3ff"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = 1;
    // ground grid in perspective
    ctx.strokeStyle = "rgba(95,227,232,.10)"; ctx.lineWidth = 1;
    for (let i = -16; i <= 16; i++) { ctx.beginPath(); ctx.moveTo(vx, hz); ctx.lineTo(vx + i * W * 0.16, H); ctx.stroke(); }
    const speed = calm ? 0 : t * 0.25;
    for (let k = 0; k < 14; k++) { const z = ((k / 14 + speed) % 1); const y = hz + (H - hz) * Math.pow(z, 2.2); ctx.globalAlpha = z * 0.9; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // runway edges and lights
    const halfNear = W * 0.2, halfFar = 2;
    const edge = (side, z) => { const y = hz + (H - hz) * z; const half = halfFar + (halfNear - halfFar) * z; return [vx + side * half, y]; };
    ctx.strokeStyle = "rgba(255,181,71,.25)"; ctx.lineWidth = 1.2;
    for (const side of [-1, 1]) { const a = edge(side, 0.002), b = edge(side, 1.05); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    for (let k = 1; k <= 22; k++) {
      const z = Math.pow(k / 22, 1.9);
      for (const side of [-1, 1]) { const [x, y] = edge(side, z); const r = 0.6 + 3 * z; ctx.fillStyle = "rgba(255,200,120,.9)"; ctx.shadowColor = "#ffb547"; ctx.shadowBlur = 10 * z; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); }
    }
    // centerline
    ctx.shadowBlur = 0;
    for (let k = 1; k <= 14; k++) { const z1 = Math.pow(k / 14, 1.9), z2 = Math.pow((k + 0.45) / 14, 1.9); const [, y1] = edge(0, z1), [, y2] = edge(0, z2); ctx.strokeStyle = "rgba(232,237,248,.35)"; ctx.lineWidth = 0.5 + 2.5 * z1; ctx.beginPath(); ctx.moveTo(vx, y1); ctx.lineTo(vx, Math.min(y2, H)); ctx.stroke(); }
    // approach strobe running toward the horizon
    if (!calm) {
      const p = (t * 0.7) % 1; const z = Math.pow(1 - p, 1.9); const [x, y] = edge(0, z);
      ctx.fillStyle = "#ffffff"; ctx.shadowColor = "#5fe3e8"; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(x, y, 1 + 5 * z, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
    }
    if (visible && !calm) requestAnimationFrame(draw);
  };
  size(); addEventListener("resize", () => { size(); if (calm) draw(performance.now()); });
  new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was && !calm) requestAnimationFrame(draw); }).observe(cv);
  requestAnimationFrame(draw);
}

/* ---------- split-flap departure board ---------- */
const board = document.getElementById("board");
if (board) {
  const CH = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.";
  const rows = [...board.querySelectorAll(".board-row")];
  const setFlap = (el, text, cls, delay = 0) => new Promise((done) => {
    const cells = [...el.children]; const target = text.toUpperCase().padEnd(cells.length).slice(0, cells.length);
    el.className = "flap " + (cls || "");
    if (calm) { cells.forEach((c, i) => (c.textContent = target[i])); return done(); }
    let left = cells.length;
    cells.forEach((c, i) => {
      let n = 4 + Math.floor(Math.random() * 6) + i;
      setTimeout(function tick() {
        if (n-- <= 0) { c.textContent = target[i]; if (--left === 0) done(); return; }
        c.textContent = CH[(Math.random() * CH.length) | 0]; setTimeout(tick, 38);
      }, delay + i * 14);
    });
  });
  const statusEl = (r) => r.querySelector("[data-status]");
  const all = (fn) => Promise.all(rows.map(fn));
  const runBtn = document.getElementById("run");
  const note = document.getElementById("board-note");
  let stage = 0;
  // Arrival on load: flights and gates flip in, everyone boarding.
  rows.forEach((r, i) => r.querySelectorAll("[data-text]").forEach((f) => setFlap(f, f.dataset.text, "", 200 + i * 120)));
  all((r, i) => setFlap(statusEl(r), "BOARDING", "st-chk", 300 + i * 120));
  runBtn.addEventListener("click", async () => {
    runBtn.disabled = true;
    if (stage === 0) {
      note.textContent = "Scanning 9 files against 37 checks…";
      await all((r, i) => setFlap(statusEl(r), "CHECKING", "st-chk", i * 60));
      await new Promise((d) => setTimeout(d, calm ? 0 : 500));
      await all((r, i) => setFlap(statusEl(r), r.dataset.result, r.dataset.resultClass, i * 160));
      note.textContent = "Every flag comes with the file, the rule and the fix.";
      runBtn.textContent = "Apply the fixes"; stage = 1;
    } else if (stage === 1) {
      note.textContent = "Your agent fixes the code, then verifies…";
      await all((r, i) => setFlap(statusEl(r), "CLEARED", "st-ok", i * 140));
      note.textContent = "Cleared for review. Submit with the review notes it wrote.";
      runBtn.textContent = "Run it again"; stage = 2;
    } else {
      await all((r, i) => setFlap(statusEl(r), "BOARDING", "st-chk", i * 80));
      note.textContent = "SnapFit is the deliberately broken sample app from the test suite.";
      runBtn.textContent = "Run preflight"; stage = 0;
    }
    runBtn.disabled = false;
  });
}

/* ---------- flight path that follows the scroll ---------- */
const flight = document.querySelector(".flight");
if (flight) {
  const svg = flight.querySelector("svg.route"), trail = svg.querySelector(".trail"), flown = svg.querySelector(".flown"), jet = svg.querySelector(".jet");
  let len = 0;
  const build = () => {
    const box = flight.getBoundingClientRect();
    const pts = [...flight.querySelectorAll(".wp")].map((w, i) => {
      const r = w.getBoundingClientRect();
      const x = i % 2 === 0 ? r.right - box.left + 30 : r.left - box.left - 30;
      return [x, r.top - box.top + r.height / 2];
    });
    if (pts.length < 2) return;
    const start = [pts[0][0] - 60, -40];
    let d = `M${start[0]},${start[1]} C${start[0]},${start[1] + 60} ${pts[0][0]},${pts[0][1] - 80} ${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], my = (ay + by) / 2;
      d += ` C${ax},${my} ${bx},${my} ${bx},${by}`;
    }
    const last = pts[pts.length - 1]; d += ` C${last[0]},${last[1] + 90} ${box.width / 2},${box.height - 10} ${box.width / 2},${box.height + 40}`;
    svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    trail.setAttribute("d", d); flown.setAttribute("d", d);
    len = flown.getTotalLength(); flown.style.strokeDasharray = len; update();
  };
  const update = () => {
    if (!len) return;
    const r = flight.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.62 - r.top) / r.height));
    flown.style.strokeDashoffset = len * (1 - p);
    const at = Math.max(0.5, p * len), a = flown.getPointAtLength(at), b = flown.getPointAtLength(Math.min(len, at + 1));
    const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    jet.setAttribute("transform", `translate(${a.x},${a.y}) rotate(${ang})`);
  };
  addEventListener("resize", build); addEventListener("scroll", update, { passive: true });
  addEventListener("load", build); build();
}

/* ---------- report terminal types itself when it comes into view ---------- */
const term = document.getElementById("term");
if (term) {
  const html = term.innerHTML; const plain = term.textContent;
  if (!calm) {
    term.textContent = "";
    new IntersectionObserver(([e], ob) => {
      if (!e.isIntersecting) return; ob.disconnect();
      let i = 0; const step = Math.max(3, Math.round(plain.length / 160));
      const tick = () => {
        i = Math.min(plain.length, i + step);
        term.textContent = plain.slice(0, i); term.insertAdjacentHTML("beforeend", '<span class="caret"></span>');
        if (i < plain.length) setTimeout(tick, 16); else term.innerHTML = html + '<span class="caret"></span>';
      };
      tick();
    }, { threshold: 0.35 }).observe(term);
  }
}

/* ---------- radar: pick an area to list its checks ---------- */
const radar = document.querySelector("[data-radar]");
if (radar) {
  const btns = [...document.querySelectorAll("[data-sector-btn]")];
  const pick = (k) => {
    btns.forEach((b) => b.setAttribute("aria-pressed", b.dataset.sectorBtn === k));
    document.querySelectorAll("[data-sector-list]").forEach((l) => (l.hidden = l.dataset.sectorList !== k));
    radar.querySelectorAll("[data-sector]").forEach((s) => s.classList.toggle("on", s.dataset.sector === k));
    radar.querySelectorAll(".slabel").forEach((s) => s.classList.toggle("on", s.dataset.label === k));
    radar.querySelectorAll(".blip").forEach((s) => s.classList.toggle("on", s.dataset.group === k));
  };
  btns.forEach((b) => b.addEventListener("click", () => pick(b.dataset.sectorBtn)));
  radar.querySelectorAll("[data-sector]").forEach((s) => s.addEventListener("click", () => pick(s.dataset.sector)));
  pick(btns[0].dataset.sectorBtn);
}

// After a Polar checkout the buyer lands on /?checkout_id=…: tell them how to activate their key.
(() => {
  if (!new URLSearchParams(location.search).has("checkout_id")) return;
  const b = document.createElement("div");
  b.className = "thanks hud";
  b.setAttribute("role", "status");
  b.innerHTML = '<strong>Thanks, PreflightPass Pro is yours.</strong> Your licence key is in the email from Polar. In Claude Code or Cursor, say: <code>Activate PreflightPass Pro with key PFP-…</code> (the tool is <code>activate_pro</code>). Questions: support@preflightpass.dev <button type="button" aria-label="Close">×</button>';
  b.querySelector("button").addEventListener("click", () => b.remove());
  document.body.prepend(b);
  history.replaceState(null, "", location.pathname + location.hash);
})();

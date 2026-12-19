// PreflightPass site: install tabs, copy, contact form, and the Hairline line figures on the home page.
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

/* ---------- the review loop on the home page ---------- */
if (document.querySelector("[data-loop]")) { const s = document.createElement("script"); s.src = "/loop.js?v=356c9f37"; document.head.appendChild(s); }

/* ---------- Hairline figures (MIT, github.com/lucasmarkes/hairline), loaded only where a page has one ---------- */
const figs = document.querySelectorAll("[data-figure]");
if (figs.length) import("/vendor/hairline.min.js").then((h) => figs.forEach((el) => {
  const make = h[el.dataset.figure]; if (!make) return;
  make(el, { theme: "dark", intensity: 0.55, play: el.hasAttribute("data-play"), label: el.getAttribute("aria-label") || undefined });
})).catch(() => {});

// After a Polar checkout the buyer lands on /?checkout_id=…: tell them how to activate their key.
(() => {
  if (!new URLSearchParams(location.search).has("checkout_id")) return;
  const b = document.createElement("div");
  b.className = "thanks";
  b.setAttribute("role", "status");
  b.innerHTML = '<strong>Thank you for your purchase.</strong> Your licence key is in the email from Polar. Open your app’s folder in your AI agent and say: <code>Activate PreflightPass with key …</code> (the tool is <code>activate_pro</code>). A Ship Pass belongs to the app in that folder. Questions? Use the <a href="/#contact">contact form</a>. <button type="button" aria-label="Close">×</button>';
  b.querySelector("button").addEventListener("click", () => b.remove());
  document.body.prepend(b);
  history.replaceState(null, "", location.pathname + location.hash);
})();

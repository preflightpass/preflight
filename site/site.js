// Install tabs and copy buttons. No other scripts on the site.
document.querySelectorAll("[data-tabs]").forEach((box) => {
  const tabs = [...box.querySelectorAll('[role="tab"]')];
  const show = (t) => {
    tabs.forEach((x) => { const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute("aria-controls")).hidden = !on; });
  };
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
// The address is put together only when someone clicks, so it never appears in the page source.
document.querySelectorAll("[data-mail]").forEach((a) => {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    const to = a.dataset.mail.split(",").reverse().join(String.fromCharCode(64));
    const subject = a.dataset.subject ? "?subject=" + encodeURIComponent(a.dataset.subject) : "";
    window.location.href = "mailto:" + to + subject;
  });
});

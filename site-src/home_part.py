import math

BOARD_ROWS = [  # real findings from the SnapFit sample app
    ("SNAPFIT", "3.1.2", "FIX PAYWALL", "st-fix"),
    ("SNAPFIT", "5.1.1V", "FIX DELETION", "st-fix"),
    ("SNAPFIT", "5.1.2", "FIX AI CONSENT", "st-fix"),
    ("SNAPFIT", "2.1", "FIX UNLOCK", "st-fix"),
    ("SNAPFIT", "4.8", "REVIEW LOGIN", "st-chk"),
    ("SNAPFIT", "PLAY", "FIX SDK 36", "st-fix"),
]

def flap(n, text="", attr=""):
    return f'<span class="flap" {attr}' + (f' data-text="{text}"' if text else "") + ">" + "".join(f"<b>{(text.ljust(n)[i] if text else ' ')}</b>" for i in range(n)) + "</span>"

def board():
    rows = "".join(
        f'<div class="board-row" data-result="{st}" data-result-class="{cls}">{flap(7, app)}{flap(6, gate)}{flap(14, "", "data-status")}</div>'
        for app, gate, st, cls in BOARD_ROWS)
    # Text inside the flaps is decoration; the table below says the same for screen readers.
    sr = "".join(f"<tr><td>{a}</td><td>{g}</td><td>{s.title()}</td></tr>" for a, g, s, _ in BOARD_ROWS)
    return f"""<div class="board hud reveal" id="board">
  <div class="board-top"><h2>Departures</h2><span>Sample app</span></div>
  <div aria-hidden="true">
    <div class="board-head"><span>App</span><span>Gate</span><span>Status</span></div>
    {rows}
  </div>
  <table class="sr-only"><caption>Scan result for the SnapFit sample app</caption><tr><th>App</th><th>Guideline</th><th>Status</th></tr>{sr}</table>
  <div class="board-foot"><p id="board-note" aria-live="polite">SnapFit is the deliberately broken sample app from the test suite.</p><button class="run" id="run" type="button">Run preflight</button></div>
</div>"""

SECTOR_SHORT = ["Builds", "Privacy", "Purchases", "Accounts", "Permissions", "Content", "Security"]

def radar(GROUPS, SHORT, PLAT, PLAT_LABEL):
    R, n = 210, len(GROUPS)
    span = 360 / n
    pt = lambda a, r: (round(math.sin(math.radians(a)) * r, 2), round(-math.cos(math.radians(a)) * r, 2))
    wedges, labels, blips, spokes = [], [], [], []
    for i, (name, ids) in enumerate(GROUPS):
        a0, a1 = i * span, (i + 1) * span
        p0, p1 = pt(a0, R), pt(a1, R)
        key = f"s{i}"
        wedges.append(f'<path class="sector" data-sector="{key}" d="M0,0 L{p0[0]},{p0[1]} A{R},{R} 0 0 1 {p1[0]},{p1[1]} Z"><title>{name}</title></path>')
        spokes.append(f'<line class="spoke" x1="0" y1="0" x2="{p0[0]}" y2="{p0[1]}"/>')
        mid = (a0 + a1) / 2; lx, ly = pt(mid, R + 34)
        anchor = "middle" if abs(lx) < 30 else ("start" if lx > 0 else "end")
        labels.append(f'<text class="slabel" data-label="{key}" x="{lx}" y="{ly + 4}" text-anchor="{anchor}">{SECTOR_SHORT[i]}</text>')
        for j, rid in enumerate(ids):
            a = a0 + (j + 0.5) / len(ids) * span
            r = R * (0.28 + 0.62 * (((j * 0.618) + i * 0.37) % 1))
            x, y = pt(a, r)
            delay = round(a / 360 * 6 - 6, 3)
            blips.append(f'<circle class="blip" data-group="{key}" cx="{x}" cy="{y}" r="4" style="animation-delay:{delay}s"><title>{SHORT[rid]}</title></circle>')
    rings = "".join(f'<circle class="ring" r="{R * k}"/>' for k in (0.25, 0.5, 0.75, 1))
    svg = f"""<svg viewBox="-300 -300 600 600" role="img" aria-label="Radar showing 37 checks in 7 areas">
<defs><radialGradient id="disc"><stop offset="0" stop-color="#0f2242"/><stop offset="1" stop-color="#060c1c"/></radialGradient></defs>
<circle class="disc" r="{R}"/>{rings}{''.join(spokes)}{''.join(wedges)}{''.join(blips)}{''.join(labels)}</svg>"""
    btns = "".join(f'<button type="button" data-sector-btn="s{i}" aria-pressed="false">{name}</button>' for i, (name, _) in enumerate(GROUPS))
    lists = "".join(
        f'<div data-sector-list="s{i}" hidden><h3>{name}</h3><ul>' + "".join(f"<li>{SHORT[r]}<span>{PLAT_LABEL[PLAT[r]]}</span></li>" for r in ids) + "</ul></div>"
        for i, (name, ids) in enumerate(GROUPS))
    return f"""<div class="radar-wrap">
  <div class="radar reveal" data-radar>{svg}<div class="sweep" aria-hidden="true"></div><div class="radar-count" aria-hidden="true"><b>37</b><span>checks</span></div></div>
  <div><div class="sectors" role="group" aria-label="Check areas">{btns}</div><div class="check-panel hud">{lists}</div></div>
</div>"""

ICON = {
    "readiness": '<path d="M7 9h14M7 15h14M7 21h9" /><path d="M24 19l2.5 2.5L31 17"/>',
    "mock": '<circle cx="16" cy="16" r="8"/><path d="M22 22l7 7"/><path d="M12.5 16.5l2.5 2.5 4.5-5"/>',
    "packet": '<path d="M9 4h11l6 6v18H9z"/><path d="M20 4v6h6M13 17h9M13 22h9"/>',
    "privacy": '<path d="M17 3l11 4v8c0 7-5 12-11 14C11 27 6 22 6 15V7z"/><path d="M12.5 15.5l3 3 6-6.5"/>',
    "reply": '<path d="M5 8h22v13H14l-6 5v-5H5z"/><path d="M11 14.5h10"/>',
    "sync": '<path d="M7 13a10 10 0 0 1 17-5l3 3"/><path d="M27 5v6h-6"/><path d="M27 19a10 10 0 0 1-17 5l-3-3"/><path d="M7 27v-6h6"/>',
}
def icon(k):
    return f'<svg width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="#5fe3e8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICON[k]}</svg>'

TERM = """<span class="cy">› Run preflight on this project</span>

<span class="h"># PreflightPass report</span>
<span class="dim">SnapFit · Expo SDK 52 · App Store + Google Play · 9 files read · nothing uploaded</span>

<span class="h">## Verdict</span>
- App Store: <span class="fix">Not ready: fix 9 issues first</span>
- Google Play: <span class="fix">Not ready: fix 6 issues first</span>

<span class="h">### 2. Premium unlocked in code</span>
<span class="dim">Apple 2.1 / 3.1.1 · both stores · confidence: sure</span>
- app/paywall.tsx:3  <span class="rev">const isPro = true;</span>
<span class="ok">Fix:</span> Wire the flag to the real purchase result
     (e.g. RevenueCat customerInfo.entitlements.active).
<span class="dim">Safe to ignore if the flag is only used in tests or a dev-only build.</span>

<span class="h">### 8. Sends data to a third-party AI without consent</span>
<span class="dim">Apple 5.1.1(i) and 5.1.2(i) · confidence: likely</span>
<span class="dim">Apple 5.1.1(i) and 5.1.2(i)</span>
- app/coach.tsx:2  <span class="rev">fetch("https://api.openai.com/v1/chat/...</span>
<span class="ok">Fix:</span> Before the first AI request, show who the
     provider is, what is sent, and an Agree button.

<span class="cy">Next: run mock_review to walk the reviewer's first minute.</span>"""

def home_body(header, install_box, GROUPS, SHORT, PLAT, PLAT_LABEL, OSS, GUIDES, STORE_NAME, FORM_KEY, esc):
    oss = "".join(f'<tr><td><a href="https://github.com/{repo}">{name}</a></td><td><span class="st {a}">{at}</span></td><td><span class="st {g}">{gt}</span></td><td class="note">{esc(note)}</td></tr>' for name, repo, a, at, g, gt, note in OSS)
    featured = [g for g in GUIDES if g["store"] != "Setup"][:6]
    glist = "".join(f'<li><a href="/guides/{g["slug"]}"><span class="store">{STORE_NAME[g["store"]]}</span><strong>{esc(g["short"])}</strong><span class="d">{esc(g["desc"])}</span></a></li>' for g in featured)
    wps = [
        ("WPT 1", "Scan the code", "37 checks over your config, native settings, screens and SDKs. Each finding names the file, the line, the guideline and the fix, so your agent can fix it in the same session.", "scan_project"),
        ("WPT 2", "Answer what code can’t", "A readiness report covers every App Store guideline and Google Play policy area. It only asks what it can’t see, like your account type or content rating.", "readiness_report"),
        ("WPT 3", "Rehearse the review", "Your agent plays App Review: launch, sign-in, permissions, paywall. You get an approval estimate and the three fixes that matter most.", "mock_review"),
        ("WPT 4", "Brief the reviewer", "Review notes, a demo account checklist, a screen recording script, and drafts of the App Privacy and Data safety forms.", "review_packet · privacy_forms"),
        ("WPT 5", "Land it", "If a rejection comes anyway, paste it in. You get what it means, the code to change and a reply to App Review. Every round is remembered.", "explain_rejection"),
    ]
    waypoints = "".join(f'<li class="wp hud reveal"><span class="tag">{t}</span><h3>{h}</h3><p>{p}</p><span class="tool">{tool}</span></li>' for t, h, p, tool in wps)
    caps = [
        ("readiness", "Readiness report", "Every guideline area marked clear, to fix, or a question only you can answer."),
        ("mock", "Mock review", "A reviewer’s walkthrough of your app, with an approval estimate."),
        ("packet", "Review packet", "Notes, demo account checklist and a recording script for App Review."),
        ("privacy", "Privacy forms", "App Privacy and Data safety drafts from the SDKs and code in your app."),
        ("reply", "Rejection replies", "Paste a rejection; get the meaning, the fix and a reply to send."),
        ("sync", "Store sync", 'Reads your listing and console settings with read-only keys. <a href="/guides/connect-app-store-connect-and-google-play">How to connect</a>'),
    ]
    capsh = "".join(f'<div class="cap">{icon(k)}<h3>{h}</h3><p>{p}</p></div>' for k, h, p in caps)
    pts = [
        ('<path d="M4 7h10M4 12h16M4 17h8"/>', "Where", "The file and line, so your agent goes straight to it."),
        ('<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/>', "Which rule", "The guideline or policy, with the date it was last verified."),
        ('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', "How sure", "A confidence level and when it’s safe to ignore, so you don’t chase false alarms."),
    ]
    points = "".join(f'<li><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffb547" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg><div><b>{h}</b><span>{p}</span></div></li>' for d, h, p in pts)
    return f"""{header()}
<main id="main">
<section class="hero" aria-labelledby="hero-title"><canvas id="runway" aria-hidden="true"></canvas><div class="wrap">
  <div>
    <p class="hero-kicker"><i></i>Preflight checks for Expo and React Native</p>
    <h1 id="hero-title">Cleared for <span class="outline">App Review.</span></h1>
    <p class="lead">PreflightPass checks your app against the App Store and Google Play rules before you submit, fixes what it finds with your agent, and writes the notes your reviewer needs. It runs on your machine.</p>
    <div id="install" class="hud">{install_box("h")}</div>
    <p class="hero-note">Free. Works with Claude Code, Cursor, Codex and Gemini CLI. Your code is never uploaded.</p>
  </div>
  {board()}
</div></section>

<section id="how"><div class="wrap">
  <div class="section-head"><span class="code">Flight plan</span><h2>From code to approved, in five waypoints.</h2><p>Each step is a tool your agent calls. Ask in plain words; it picks the right one.</p></div>
  <div class="flight"><svg class="route" aria-hidden="true"><path class="trail"/><path class="flown"/><path class="jet" d="M10,0 L-7,-6 L-4,0 L-7,6 Z"/></svg><ol class="waypoints">{waypoints}</ol></div>
</div></section>

<section id="report"><div class="wrap split">
  <div>
    <span class="code" style="font:500 14px/1 var(--mono);color:var(--cyan)">Black box</span>
    <h2 style="margin-top:18px">Every finding names the file, the rule and the fix.</h2>
    <ul class="points">{points}</ul>
  </div>
  <div class="terminal hud reveal"><div class="term-bar"><i></i><i></i><i></i><span>claude — snapfit</span></div><pre class="term-body" id="term">{TERM}</pre></div>
</div></section>

<section id="checks"><div class="wrap">
  <div class="section-head"><span class="code">Radar</span><h2>37 checks, sweeping everything reviewers look at.</h2><p>Pick an area to see what’s checked. Each check cites its guideline and the date it was last verified.</p></div>
  {radar(GROUPS, SHORT, PLAT, PLAT_LABEL)}
</div></section>

<section id="more"><div class="wrap">
  <div class="section-head"><span class="code">Beyond the code</span><h2>Half of all rejections aren’t in your code.</h2><p>They’re in the listing, the review notes or a demo account that doesn’t work. PreflightPass covers those too.</p></div>
  <div class="caps reveal">{capsh}</div>
</div></section>

<section id="tested"><div class="wrap">
  <div class="section-head"><span class="code">Arrivals</span><h2>Flown on 15 open-source apps.</h2><p>Every release is run on these public codebases to catch false alarms before you see them. Results from 16 December 2026.</p></div>
  <div class="arrivals hud reveal"><table>
    <thead><tr><th>App</th><th>App Store</th><th>Google Play</th><th>Worth a look</th></tr></thead>
    <tbody>{oss}</tbody>
  </table></div>
  <p class="table-note">“Review” means something a reviewer may ask about, not a violation. Most of these are deliberate and already declared in the stores; the teams behind these apps know them far better than a scanner does.</p>
</div></section>

<section id="guides"><div class="wrap">
  <div class="section-head"><span class="code">Already rejected?</span><h2>Fixes for the rejections developers search for most.</h2><p>Plain-English guides with what the reviewer means, the fix, and a reply template.</p></div>
  <ul class="guide-list">{glist}</ul>
  <p class="more"><a class="btn btn-ghost" href="/guides">All {len(GUIDES)} guides</a></p>
</div></section>

<section id="pricing"><div class="wrap">
  <div class="section-head"><span class="code">Fares</span><h2>Cheaper than one rejection.</h2><p>The code checks are free and stay free.</p></div>
  <div class="plans">
    <div class="plan hud"><h3>Free</h3><div class="price">$0</div><p class="sub">For every app you build</p>
      <ul><li>All 37 code checks, with file and line</li><li>Readiness report for every guideline</li><li>Mock review and review packet</li><li>Privacy form drafts and listing check</li><li>Explain a rejection</li></ul>
      <a class="btn btn-ghost" href="#install">Install free</a></div>
    <div class="plan pro hud"><h3>Pro</h3><div class="price">$12 <small>a month</small></div><p class="sub">Or $99 a year. Store sync is free during launch, until 31 January.</p>
      <ul><li>Everything in Free</li><li>Read-only App Store Connect and Google Play sync</li><li>Readiness answers filled from your real store settings</li><li>Use on up to 3 machines</li><li>Priority support</li></ul>
      <a class="btn btn-amber" href="https://buy.polar.sh/polar_cl_AhTthLfqq1TK6mmllBHGz43rrFLKlqhFTOLIC0oF9hE">Get Pro</a></div>
    <div class="plan hud"><h3>Done for you</h3><div class="price" style="font-size:44px;margin-top:26px">Custom quote</div><p class="sub">When you’d rather hand it over</p>
      <ul><li>We build your iOS and Android app</li><li>Or finish the one your AI started</li><li>Fix a rejection and get it approved</li><li>Store listing, review notes and launch handled</li></ul>
      <a class="btn btn-ghost" href="#contact" data-topic="App project">Get in touch</a></div>
  </div>
</div></section>

<section id="faq"><div class="wrap">
  <div class="section-head"><h2>Questions</h2></div>
  <div class="faq">
    <div><h3>Does it guarantee approval?</h3><p>No tool can. It catches the patterns behind common rejections and prepares what the reviewer needs, so fewer things are left to chance.</p></div>
    <div><h3>What leaves my computer?</h3><p>Nothing during a scan: it reads your project files locally and makes no network calls. Store sync, if you turn it on, talks straight to Apple and Google with read-only keys stored on your machine.</p></div>
    <div><h3>My app was built with AI. Does that matter?</h3><p>Stores judge the app, not how it was made. AI-built apps just miss the same few rules more often, because models know React Native better than App Review.</p></div>
    <div><h3>Which frameworks?</h3><p>Expo and React Native, including the native iOS and Android config in your project. Monorepos work too. Flutter is next.</p></div>
  </div>
</div></section>

<section class="final"><div class="wrap">
  <h2>Submit once.<span class="outline">Ship.</span></h2>
  <p>Install it free and run your first preflight in under a minute.</p>
  <div class="actions"><a class="btn btn-amber" href="#install">Install free</a><a class="btn btn-ghost" href="/guides">Read the guides</a></div>
</div></section>

<section id="contact"><div class="wrap contact-grid">
  <div>
    <span class="code" style="font:500 14px/1 var(--mono);color:var(--cyan)">Tower</span>
    <h2 style="margin-top:18px">Talk to the tower.</h2>
    <p class="contact-lead">Stuck on a rejection, have a question about Pro, or need an app built? Send a message and the team replies within two working days.</p>
  </div>
  <form class="contact-form hud" id="contact-form" data-key="{FORM_KEY}" novalidate>
    <div class="row2">
      <label>Name<input name="name" autocomplete="name" required maxlength="120"></label>
      <label>Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label>
    </div>
    <label>Topic<select name="topic" id="topic"><option>Rejection help</option><option>Pro and licence keys</option><option>App project</option><option>Something else</option></select></label>
    <label>Message<textarea name="message" rows="5" required maxlength="5000" placeholder="Paste the rejection text if you have one"></textarea></label>
    <input type="checkbox" name="botcheck" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="form-foot"><button class="btn btn-amber" type="submit">Send message</button><p id="form-status" role="status" aria-live="polite"></p></div>
  </form>
</div></section>
</main>
"""

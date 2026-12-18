import math

HOME_FAQ = [
    {"q": "Does it guarantee approval?",
     "a": "No tool can. It catches the patterns behind common rejections and prepares what the reviewer needs, so fewer things are left to chance."},
    {"q": "What leaves my computer?",
     "a": "Nothing during a scan: it reads your project files locally and makes no network calls. Store sync, if you turn it on, talks straight to Apple and Google with read-only keys stored on your machine."},
    {"q": "My app was built with AI. Does that matter?",
     "a": "Stores judge the app, not how it was made. AI-built apps tend to miss the same few rules, because coding models know React Native far better than they know App Review."},
    {"q": "Which frameworks?",
     "a": "Expo and React Native, including the native iOS and Android config in your project. Monorepos work too. Flutter is next."},
    {"q": "Why was my app rejected by the App Store?",
     "a": "The rejection message cites the App Review Guideline that failed. The most common causes are crashes or unfinished screens (2.1), inaccurate metadata (2.3), missing paywall terms or restore options (3.1.1 and 3.1.2), vague permission text and missing account deletion (5.1.1), tracking or third-party AI without consent (5.1.2), and thin or template apps (4.2 and 4.3). Read the App Store rejection guide for each fix."},
    {"q": "Why was my app rejected by Google Play?",
     "a": "Google names the policy in the email and under Policy status in Play Console. The most common causes are a target API level below 36, native libraries without 16 KB page support, a Data safety form that does not match your SDKs, undeclared sensitive permissions, missing account deletion, and missing demo credentials. Read the Google Play rejection guide for each fix."},
]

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
- app/coach.tsx:2  <span class="rev">fetch("https://api.openai.com/v1/chat/...</span>
<span class="ok">Fix:</span> Before the first AI request, show who the
     provider is, what is sent, and an Agree button.

<span class="cy">Next: run mock_review to walk the reviewer's first minute.</span>"""

def fig(name, label, play=False, cls=""):
    a11y = f'role="img" aria-label="{label}"' if label else 'aria-hidden="true"'
    return f'<div class="fig {cls}" data-figure="{name}"{" data-play" if play else ""} {a11y}></div>'

def home_body(header, install_box, GROUPS, SHORT, PLAT, PLAT_LABEL, OSS, GUIDES, STORE_NAME, FORM_KEY, esc, PILLARS):
    oss = "".join(f'<tr><td><a href="https://github.com/{repo}">{name}</a></td><td><span class="st {a}">{at}</span></td><td><span class="st {g}">{gt}</span></td><td class="note">{esc(note)}</td></tr>' for name, repo, a, at, g, gt, note in OSS)
    pillar_items = "".join(f'<li><a href="/{p["slug"]}"><span class="store">{esc(STORE_NAME[p["store"]])}</span><strong>{esc(p["short"])}</strong><span class="d">{esc(p["desc"])}</span></a></li>' for p in PILLARS)
    featured = [g for g in GUIDES if g["store"] != "Setup"][:5]
    glist = pillar_items + "".join(f'<li><a href="/guides/{g["slug"]}"><span class="store">{STORE_NAME[g["store"]]}</span><strong>{esc(g["short"])}</strong><span class="d">{esc(g["desc"])}</span></a></li>' for g in featured)
    faq_items = "".join(f'<div><h3>{esc(f["q"])}</h3><p>{esc(f["a"])}</p></div>' for f in HOME_FAQ)
    steps = [
        ("Scan the code", "37 checks over your config, native settings, screens and SDKs. Each finding names the file, the line, the guideline and the fix, so your agent can fix it in the same session.", "scan_project"),
        ("Answer what code can’t", "A readiness report covers every App Store guideline and Google Play policy area, and only asks what it can’t see, like your account type or content rating.", "readiness_report"),
        ("Rehearse the review", "Your agent plays App Review: launch, sign-in, permissions, paywall. You get an approval estimate and the three fixes that matter most.", "mock_review"),
        ("Brief the reviewer", "Review notes, a demo account checklist, a screen recording script, and drafts of the App Privacy and Data safety forms.", "review_packet · privacy_forms"),
        ("If it’s rejected anyway", "Paste the rejection in. You get what it means, the code to change and a reply to App Review, and every round is remembered.", "explain_rejection"),
    ]
    stepsh = "".join(f'<li class="step"><span class="n">0{i+1}</span><h3>{h}</h3><p>{p}</p><code>{t}</code></li>' for i, (h, p, t) in enumerate(steps))
    checks = "".join(f'<div class="area"><h3>{name}</h3><ul>' + "".join(f'<li>{SHORT[r]}<span>{PLAT_LABEL[PLAT[r]]}</span></li>' for r in ids) + "</ul></div>" for name, ids in GROUPS)
    caps = [
        ("stack", "Readiness report", "Every guideline area marked clear, to fix, or a question only you can answer."),
        ("exploded", "Mock review", "A reviewer’s walkthrough of your app, with an approval estimate."),
        ("drawer", "Review packet", "Notes, demo account checklist and a recording script for App Review."),
        ("vault", "Privacy forms", "App Privacy and Data safety drafts from the SDKs and code in your app."),
        ("query", "Rejection replies", "Paste a rejection and get the meaning, the fix and a reply to send."),
        ("dish", "Store sync", 'Reads your listing and console settings with read-only keys. <a href="/guides/connect-app-store-connect-and-google-play">How to connect</a>'),
    ]
    capsh = "".join(f'<div class="cap card">{fig(f, "")}<h3>{h}</h3><p>{p}</p></div>' for f, h, p in caps)
    return f"""{header()}
<main id="main">
<section class="hero" aria-labelledby="hero-title"><div class="wrap">
  <div class="status-field" aria-hidden="true">
    <p class="sf-label">Status</p>
    <p class="sf-old"><span class="sf-dot"></span><s>Rejected</s></p>
    <p class="sf-new"><span class="sf-dot"></span>Ready for Distribution</p>
  </div>
  <div class="hero-grid">
    <div class="hero-copy">
      <h1 id="hero-title">Find App Store and Google Play rejections in your Expo or React Native app before the reviewer does.</h1>
      <p class="lead">PreflightPass is an MCP server. It checks your project against the store rules, your agent fixes what it finds, and the reviewer gets notes and a demo account checklist.</p>
      <dl class="facts">
        <div><dt>Checks</dt><dd>37, each citing its guideline</dd></div>
        <div><dt>Stores</dt><dd>App Store and Google Play</dd></div>
        <div><dt>Agents</dt><dd>Claude Code, Cursor, Codex, Gemini CLI</dd></div>
        <div><dt>Uploads</dt><dd>None. It runs on your machine</dd></div>
        <div><dt>Price</dt><dd>Free. <a href="#pricing">Pro</a> adds store sync</dd></div>
      </dl>
    </div>
    <div class="session" id="install">
      <div class="session-bar"><span>~/snapfit</span><span>install</span></div>
      {install_box("h")}
      <pre class="session-out" aria-label="Sample output on the SnapFit test app"><span class="cy">› Run preflight on this project</span>
<span class="dim">SnapFit · Expo SDK 52 · 9 files read · nothing uploaded</span>

App Store    <span class="fix">Not ready · 9 to fix</span>
Google Play  <span class="fix">Not ready · 6 to fix</span>

<span class="fix">✕</span> 3.1.2(c)  Paywall has no Terms of Use link
<span class="dim">           app/paywall.tsx</span>
<span class="fix">✕</span> 2.1       Premium unlocked in code
<span class="dim">           app/paywall.tsx:3</span>
<span class="fix">✕</span> 5.1.2(i)  AI request before consent
<span class="dim">           app/coach.tsx:2</span>

<span class="cy">› Fix them, then write the review notes</span></pre>
    </div>
  </div>
</div></section>

<section id="loop" class="loop" data-loop aria-labelledby="loop-title">
  <div class="loop-pin">
    <div class="wrap loop-top">
      <div><p class="label"><span>00</span>The review loop</p><h2 id="loop-title">Build. Submit. <em>Rejected.</em> Repeat.</h2></div>
      <dl class="loop-meters" aria-hidden="true">
        <div><dt>Day</dt><dd data-m="day">Day 1</dd></div>
        <div><dt>Store</dt><dd data-m="store">App Store</dd></div>
        <div><dt>Status</dt><dd data-m="status">Uploading</dd></div>
        <div><dt>Rejections</dt><dd data-m="rej">0</dd></div>
      </dl>
    </div>
    <div class="loop-stage"></div>
    <div class="wrap loop-foot">
      <ol class="loop-steps">
        <li data-at="0" class="on"><b>Day 1.</b> The build is done. You submit it to the App Store.</li>
        <li data-at="0.06"><b>In Review.</b> A reviewer opens the app and goes looking for problems.</li>
        <li data-at="0.124"><b>Rejected.</b> Guideline 3.1.2(c): the paywall has no link to the Terms of Use.</li>
        <li data-at="0.17"><b>Fix it, resubmit, wait.</b> Then it’s Google Play’s turn.</li>
        <li data-at="0.324"><b>Rejected again.</b> Google Play wants a way to delete the account from inside the app.</li>
        <li data-at="0.37"><b>Back to the App Store.</b> Another build, another wait.</li>
        <li data-at="0.524"><b>And again.</b> Guideline 2.1: App Review couldn’t sign in without a demo account.</li>
        <li data-at="0.6"><b>Rewind.</b> Same app. This time PreflightPass checks it on your machine first.</li>
        <li data-at="0.66"><b>Three findings, fixed before upload.</b> The Terms link, account deletion, and review notes with a demo account.</li>
        <li data-at="0.78"><b>Submitted to both stores.</b> The reviewer gets the notes and the demo account up front.</li>
        <li data-at="0.94"><b>Approved.</b> Out of the loop. <span class="loop-fine">An example timeline, not a promise: review is still up to Apple and Google.</span></li>
      </ol>
      <div class="loop-bar" aria-hidden="true"><i></i></div>
    </div>
  </div>
</section>

<section id="how"><div class="wrap">
  <div class="section-head"><p class="label"><span>01</span>How it works</p><h2>From code to approved in five steps.</h2><p>Each step is a tool your agent calls. Ask for what you want and it picks the tool.</p></div>
  <ol class="steps">{stepsh}</ol>
</div></section>

<section id="report"><div class="wrap split">
  <div>
    <p class="label"><span>02</span>The report</p>
    <h2>Every finding names the file, the rule and the fix.</h2>
    <p class="body">Findings carry the guideline or policy with the date it was last verified, a confidence level, and when it is safe to ignore, so you don’t chase false alarms.</p>
    {fig("terminal", "A terminal window whose history lifts row by row under the pointer")}
  </div>
  <div class="terminal"><div class="term-bar"><span>claude · snapfit</span></div><pre class="term-body">{TERM}</pre></div>
</div></section>

<section id="checks"><div class="wrap">
  <div class="section-head"><p class="label"><span>03</span>The checks</p><h2>37 checks across the areas reviewers look at.</h2><p>Each one cites its guideline and the date it was last verified.</p></div>
  <div class="areas">{checks}<div class="area area-fig">{fig("cabinet", "A rack of twelve server blades that slide out under the pointer")}</div></div>
</div></section>

<section id="more"><div class="wrap">
  <div class="section-head"><p class="label"><span>04</span>Beyond the code</p><h2>Plenty of rejections have nothing to do with code.</h2><p>The listing, the review notes and the demo account get checked too, so PreflightPass covers them as well.</p></div>
  <div class="caps">{capsh}</div>
</div></section>

<section id="tested"><div class="wrap">
  <div class="section-head"><p class="label"><span>05</span>Tested</p><h2>Run on 15 open-source apps.</h2><p>Every release is run on these public codebases to catch false alarms before you see them. Results from 16 December 2026.</p></div>
  <div class="table-box"><table>
    <thead><tr><th>App</th><th>App Store</th><th>Google Play</th><th>Worth a look</th></tr></thead>
    <tbody>{oss}</tbody>
  </table></div>
  <p class="table-note">“Review” means something a reviewer may ask about, not a violation. Most of these are deliberate and already declared in the stores; the teams behind these apps know them far better than a scanner does.</p>
</div></section>

<section id="guides"><div class="wrap">
  <div class="section-head"><p class="label"><span>06</span>Already rejected?</p><h2>Guides for the rejection you got.</h2><p>Start with the App Store or Google Play overview, or go straight to the guideline in your rejection message.</p></div>
  <ul class="guide-list">{glist}</ul>
  <p class="more"><a class="btn btn-ghost" href="/guides">All {len(GUIDES) + len(PILLARS)} guides</a></p>
</div></section>

<section id="pricing"><div class="wrap">
  <div class="section-head"><p class="label"><span>07</span>Pricing</p><h2>Cheaper than one rejection.</h2><p>The code checks are free and stay free.</p></div>
  <div class="plans">
    <div class="plan card"><h3>Free</h3><div class="price">$0</div><p class="sub">For every app you build</p>
      <ul><li>All 37 code checks, with file and line</li><li>Readiness report for every guideline</li><li>Mock review and review packet</li><li>Privacy form drafts and listing check</li><li>Explain a rejection</li></ul>
      <a class="btn btn-ghost" href="#install">Install free</a></div>
    <div class="plan pro card"><h3>Pro</h3><div class="price">$12 <small>a month</small></div><p class="sub">Or $99 a year. Store sync is free during launch, until 31 January.</p>
      <ul><li>Everything in Free</li><li>Read-only App Store Connect and Google Play sync</li><li>Readiness answers filled from your real store settings</li><li>Use on up to 3 machines</li><li>Priority support</li></ul>
      <a class="btn btn-primary" href="https://buy.polar.sh/polar_cl_AhTthLfqq1TK6mmllBHGz43rrFLKlqhFTOLIC0oF9hE">Get Pro</a></div>
    <div class="plan card"><h3>Done for you</h3><div class="price quote">Custom quote</div><p class="sub">When you’d rather hand it over</p>
      <ul><li>We build your iOS and Android app</li><li>Or finish the one your AI started</li><li>Fix a rejection and get it approved</li><li>Store listing, review notes and launch handled</li></ul>
      <a class="btn btn-ghost" href="#contact" data-topic="App project">Get in touch</a></div>
  </div>
</div></section>

<section id="faq"><div class="wrap split faq-wrap">
  <div><p class="label"><span>08</span>Questions</p><h2>Your code stays on your machine.</h2>{fig("padlock", "A padlock whose shackle lifts open as the pointer comes near")}</div>
  <div class="faq">{faq_items}</div>
</div></section>

<section class="final"><div class="wrap">
  <h2>Check before you <em>submit.</em></h2>
  <p>Install it free and run your first preflight in under a minute.</p>
  <div class="actions"><a class="btn btn-primary" href="#install">Install free</a><a class="btn btn-ghost" href="/guides">Read the guides</a></div>
</div></section>

<section id="contact"><div class="wrap contact-grid">
  <div>
    <p class="label"><span>09</span>Contact</p>
    <h2>Talk to us.</h2>
    <p class="contact-lead">Stuck on a rejection, have a question about Pro, or need an app built? Send a message and the team replies within two working days.</p>
  </div>
  <form class="contact-form" id="contact-form" data-key="{FORM_KEY}" novalidate>
    <div class="row2">
      <label>Name<input name="name" autocomplete="name" required maxlength="120"></label>
      <label>Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label>
    </div>
    <label>Topic<select name="topic" id="topic"><option>Rejection help</option><option>Pro and licence keys</option><option>App project</option><option>Something else</option></select></label>
    <label>Message<textarea name="message" rows="5" required maxlength="5000" placeholder="Paste the rejection text if you have one"></textarea></label>
    <input type="checkbox" name="botcheck" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="form-foot"><button class="btn btn-primary" type="submit">Send message</button><p id="form-status" role="status" aria-live="polite"></p></div>
  </form>
</div></section>
</main>
"""

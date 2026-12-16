"""Builds preflightpass.dev into ./dist. Run: python3 build.py"""
import html, json, os, re, shutil
from md import conv

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "dist")
GEN = os.path.join(HERE, "guides-md")  # guide markdown
OLD = "/home/claude/site-build"   # favicon and photo
SITE = "https://preflightpass.dev"
MAIL = "gmail.com,nomanali7296"   # reversed parts; joined in site.js on click
GUIDES = json.load(open(os.path.join(HERE, "guides.json")))
STORE_NAME = {"Apple": "App Store", "Google Play": "Google Play", "Setup": "Setup"}
esc = lambda s: html.escape(s, quote=True)

INSTALL = [
    ("claude", "Claude Code", "claude mcp add preflight -- npx -y preflight-dev-mcp"),
    ("cursor", "Cursor", '{ "mcpServers": { "preflight": { "command": "npx", "args": ["-y", "preflight-dev-mcp"] } } }'),
    ("codex", "Codex", '[mcp_servers.preflight]\ncommand = "npx"\nargs = ["-y", "preflight-dev-mcp"]'),
    ("gemini", "Gemini CLI", '{ "mcpServers": { "preflight": { "command": "npx", "args": ["-y", "preflight-dev-mcp"] } } }'),
]
INSTALL_NOTE = {
    "claude": "Run in your terminal, then ask: “Run preflight on this project.”",
    "cursor": "Add to .cursor/mcp.json in your project, then ask the agent to run preflight.",
    "codex": "Add to ~/.codex/config.toml, then ask Codex to run preflight.",
    "gemini": "Add to ~/.gemini/settings.json, then ask Gemini to run preflight.",
}

LOGO = '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="1" width="24" height="24" rx="5" fill="#14202f"/><path d="M7.5 13.4l3.6 3.6 7.4-8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'

def head(title, desc, path, extra=""):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE}{path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PreflightPass">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{SITE}{path}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Public+Sans:wght@400;500;600;650;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/site.css">
{extra}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
"""

def header(current=""):
    cur = lambda k: ' aria-current="page"' if current == k else ""
    return f"""<header class="site-head"><div class="wrap">
<a class="brand" href="/">{LOGO}PreflightPass</a>
<nav class="site-nav" aria-label="Main">
<a href="/#checks">Checks</a>
<a href="/guides"{cur("guides")} class="keep">Guides</a>
<a href="/#pricing">Pricing</a>
<a href="https://github.com/NomanAli65/preflight">GitHub</a>
<a class="btn btn-primary" href="/#install">Install free</a>
</nav></div></header>
"""

def footer():
    return f"""<footer class="site-foot"><div class="wrap">
<div class="author"><img src="/noman-ali.jpg" alt="" width="40" height="40"><div>Built by <b>Noman Ali</b>, a React Native developer who has shipped 30+ apps to the App Store and Google Play.</div></div>
<div class="foot-links"><a href="/guides">Guides</a><a href="https://github.com/NomanAli65/preflight">GitHub</a><a href="https://www.npmjs.com/package/preflight-dev-mcp">npm</a><a href="#" data-mail="{MAIL}" data-subject="PreflightPass">Email</a></div>
<p class="legal">PreflightPass is not affiliated with Apple or Google. App Store is a trademark of Apple Inc. Google Play is a trademark of Google LLC.</p>
</div></footer>
<script src="/site.js" defer></script>
</body>
</html>
"""

def install_box(prefix="i"):
    tabs = "".join(f'<button role="tab" id="{prefix}-t-{k}" aria-controls="{prefix}-p-{k}" aria-selected="{"true" if n == 0 else "false"}" tabindex="{0 if n == 0 else -1}">{label}</button>' for n, (k, label, _) in enumerate(INSTALL))
    panels = "".join(f'<div role="tabpanel" id="{prefix}-p-{k}" aria-labelledby="{prefix}-t-{k}"{"" if n == 0 else " hidden"}><div class="cmd"><pre id="{prefix}-c-{k}">{esc(cmd)}</pre><button class="copy" type="button" data-copy="{prefix}-c-{k}" aria-label="Copy {label} setup">Copy</button></div><p class="install-note">{esc(INSTALL_NOTE[k])}</p></div>' for n, (k, label, cmd) in enumerate(INSTALL))
    return f'<div class="install" data-tabs><div class="tabs" role="tablist" aria-label="Install for">{tabs}</div>{panels}</div>'

# ---------------------------------------------------------------- home
PLANE = '<svg width="22" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#536173" d="M21 15.5v-1.8l-8-5V3.2C13 2.5 12.5 2 12 2s-1 .5-1 1.2v5.5l-8 5v1.8l8-2.5v5.4l-2 1.5V21l3-.9 3 .9v-1.1l-2-1.5v-5.4z" transform="rotate(90 12 12)"/></svg>'

PASS = f"""<figure style="margin:0">
<div class="pass" role="img" aria-label="Scan result for SnapFit, a sample app: App Store not ready with 9 issues to fix, Google Play not ready with 6 issues to fix.">
  <div class="pass-main">
    <div class="pass-top"><strong>Scan result</strong><span>37 checks</span></div>
    <div class="route">
      <div class="end"><small>From</small><b>SnapFit</b><span>Expo SDK 52</span></div>
      <div class="path">{PLANE}</div>
      <div class="end to"><small>To</small><b>Review</b><span>App Store and Google Play</span></div>
    </div>
    <div class="pass-facts"><div>Files read<b>9</b></div><div>Uploaded<b>Nothing</b></div><div>Took<b>0.2 s</b></div></div>
    <ul class="findings">
      <li><span class="dot"></span><div>Photos go to an AI service with no consent step<small>5.1.2(i) in app/coach.tsx:2</small></div></li>
      <li><span class="dot"></span><div>Paywall has no Terms of Use or Privacy Policy link<small>3.1.2(c) in app/paywall.tsx</small></div></li>
      <li><span class="dot"></span><div>Accounts can be created but not deleted<small>5.1.1(v) in app/login.tsx:2</small></div></li>
      <li><span class="dot warn"></span><div>Location requested at launch, before it’s needed<small>5.1.1(iv) in app/index.tsx:5</small></div></li>
    </ul>
  </div>
  <div class="pass-stub">
    <div class="stub-row"><small>App Store</small><b class="no">Not ready</b><small>9 to fix</small></div>
    <div class="stub-row"><small>Google Play</small><b class="no">Not ready</b><small>6 to fix</small></div>
    <div class="stub-row"><small>Next</small><b>Fix list and review notes</b></div>
    <div class="barcode" aria-hidden="true"></div>
  </div>
</div>
<figcaption class="pass-caption">A real scan of SnapFit, the deliberately broken sample app in the PreflightPass test suite.</figcaption>
</figure>"""

GROUPS = [
    ("Builds and uploads", ["ios-sdk-26", "android-target-sdk", "android-16kb", "privacy-manifest", "export-compliance", "ipad-review"]),
    ("Privacy and data", ["ios-purpose-strings", "privacy-policy-link", "ai-data-consent", "tracking-att", "android-ad-id", "data-safety-sdks", "location-always", "health-data"]),
    ("Purchases and paywalls", ["subscription-disclosures", "paywall-price", "paywall-no-exit", "restore-purchases", "external-payments", "hardcoded-unlock", "revenuecat-keys", "crypto-regulated"]),
    ("Accounts and reviewer access", ["account-deletion", "sign-in-with-apple", "review-demo-account", "login-first"]),
    ("Permissions", ["permission-timing", "permission-denied-path", "android-sensitive-permissions"]),
    ("Completeness and content", ["placeholder-content", "app-name", "dev-urls", "web-wrapper", "ugc-moderation"]),
    ("Security", ["exposed-secrets", "ios-ats", "android-cleartext"]),
]
SHORT = {  # plain names for the checks list
    "ios-sdk-26": "iOS 26 SDK requirement", "android-target-sdk": "Target API level 36", "android-16kb": "16 KB memory pages",
    "privacy-manifest": "Privacy manifests (ITMS-91053)", "export-compliance": "Encryption declaration", "ipad-review": "iPad review",
    "ios-purpose-strings": "Permission purpose strings", "privacy-policy-link": "Privacy policy link", "ai-data-consent": "Consent before sending data to AI",
    "tracking-att": "App Tracking Transparency", "android-ad-id": "Advertising ID declaration", "data-safety-sdks": "SDKs for the Data safety form",
    "location-always": "Background location", "health-data": "Health data",
    "subscription-disclosures": "Subscription terms and links", "paywall-price": "Price and billing period", "paywall-no-exit": "A way to close the paywall",
    "restore-purchases": "Restore Purchases", "external-payments": "Links to pay outside the store", "hardcoded-unlock": "Premium unlocked in code",
    "revenuecat-keys": "RevenueCat key per store", "crypto-regulated": "Crypto rules",
    "account-deletion": "In-app account deletion", "sign-in-with-apple": "Sign in with Apple", "review-demo-account": "Demo account for reviewers", "login-first": "Sign-in before any content",
    "permission-timing": "Asking at the right moment", "permission-denied-path": "What happens after “Don’t Allow”", "android-sensitive-permissions": "Sensitive Android permissions",
    "placeholder-content": "Placeholder text", "app-name": "Placeholder app name", "dev-urls": "Dev server addresses", "web-wrapper": "Website wrappers", "ugc-moderation": "Reporting and blocking for user content",
    "exposed-secrets": "Secret keys in the app", "ios-ats": "App Transport Security", "android-cleartext": "Plain HTTP traffic",
}
PLAT = {r[0]: r[1] for r in json.load(open("/tmp/rules.json"))}
PLAT_LABEL = {"ios": "iOS", "android": "Android", "both": "Both"}
assert sum(len(x[1]) for x in GROUPS) == len(PLAT) == 37 and set(SHORT) == set(PLAT)

OSS = [  # scan of 16 December 2026, rules 2026-12-15.8
    ("Bluesky", "bluesky-social/social-app", "rv", "Review 1", "rv", "Review 1", "Placeholder text in one screen"),
    ("Expensify", "Expensify/App", "rv", "Review 2", "rv", "Review 4", "Sensitive Android permissions, background location, a permission with no “denied” path"),
    ("Mattermost", "mattermost/mattermost-mobile", "rv", "Review 1", "rv", "Review 2", "Plain HTTP allowed on both platforms, a sensitive permission"),
    ("Artsy", "artsy/eigen", "rv", "Review 3", "rv", "Review 2", "Placeholder text, a tracking SDK with no ATT prompt in code"),
    ("Rainbow", "rainbow-me/rainbow", "rv", "Review 1", "rv", "Review 1", "A sensitive permission, a tracking SDK with no ATT prompt in code"),
    ("Rocket.Chat", "RocketChat/Rocket.Chat.ReactNative", "rv", "Review 1", "rv", "Review 1", "A permission with no “denied” path"),
    ("BlueWallet", "BlueWallet/BlueWallet", "ok", "Ready", "rv", "Review 2", "Plain HTTP allowed, a sensitive permission"),
    ("MetaMask", "MetaMask/metamask-mobile", "rv", "Review 2", "rv", "Review 2", "A sensitive permission, placeholder text, a tracking SDK with no ATT prompt in code"),
    ("Uniswap", "Uniswap/interface", "rv", "Review 1", "ok", "Ready", "A tracking SDK with no ATT prompt in code"),
    ("IO", "pagopa/io-app", "rv", "Review 1", "rv", "Review 2", "A sensitive permission, sign-in before any content"),
    ("Joplin", "laurent22/joplin", "rv", "Review 1", "rv", "Review 1", "A permission with no “denied” path"),
    ("Obytes template", "obytes/react-native-template-obytes", "ok", "Ready", "ok", "Ready", "Nothing flagged"),
    ("Standard Notes", "standardnotes/app", "fx", "Fix 1", "rv", "Review 1", "No Restore Purchases found in the mobile code"),
    ("Zulip (legacy app)", "zulip/zulip-mobile", "fx", "Fix 1", "fx", "Fix 2", "Older SDKs: iOS 26 SDK, target API 36, 16 KB pages"),
    ("Showtime", "showtime-xyz/showtime-frontend", "fx", "Fix 2", "fx", "Fix 2", "Older SDKs, a missing purpose string, placeholder text"),
]

def home():
    groups = "".join(f'<div class="group"><h3>{g}</h3><ul>' + "".join(f'<li>{esc(SHORT[r])}<span>{PLAT_LABEL[PLAT[r]]}</span></li>' for r in ids) + "</ul></div>" for g, ids in GROUPS)
    oss = "".join(f'<tr><td><a href="https://github.com/{repo}">{name}</a></td><td><span class="st {a}">{at}</span></td><td><span class="st {g}">{gt}</span></td><td>{esc(note)}</td></tr>' for name, repo, a, at, g, gt, note in OSS)
    featured = [g for g in GUIDES if g["store"] != "Setup"][:6]
    glist = "".join(f'<li><a href="/guides/{g["slug"]}"><span class="store">{STORE_NAME[g["store"]]}</span><strong>{esc(g["short"])}</strong><span class="d">{esc(g["desc"])}</span></a></li>' for g in featured)
    body = f"""{header()}
<main id="main">
<section class="hero"><div class="wrap">
  <div>
    <h1>Find what App Review will reject, before you submit.</h1>
    <p class="lead">PreflightPass checks your Expo or React Native app against the App Store and Google Play rules, then writes what your reviewer needs: review notes, a demo account checklist and privacy form drafts. It runs inside your coding agent, on your machine.</p>
    <div id="install">{install_box("h")}</div>
    <p class="hero-note">Free. Needs Node 18. Your code never leaves your computer.</p>
  </div>
  {PASS}
</div></section>

<section id="how"><div class="wrap split">
  <div>
    <h2>Every finding comes with the file, the rule and the fix.</h2>
    <p class="lead" style="font-size:18px;margin-top:16px">Your agent reads the report and can fix most findings in the same session. Then ask it to verify the fix.</p>
    <ul class="points">
      <li><b>Where</b><span>The file and line, so you and your agent can go straight to it.</span></li>
      <li><b>Which rule</b><span>The App Store guideline or Google Play policy, dated, so you know it’s current.</span></li>
      <li><b>How sure</b><span>Each finding says how confident it is and when it’s safe to ignore, so you don’t chase false alarms.</span></li>
    </ul>
  </div>
  <div class="report" aria-label="Excerpt from a PreflightPass report">
    <div class="report-head"><span><b>PreflightPass report</b> for SnapFit</span><span>App Store: not ready</span></div>
    <div class="finding">
      <h3><span class="tag fix">Fix</span>Paywall missing subscription terms or links</h3>
      <p class="ref">Apple 3.1.2(c), App Store, confidence: sure</p>
      <p>Paywall found but missing a Terms of Use (EULA) link and a Privacy Policy link.</p>
      <p><span class="k">Fix:</span> Add both links next to the subscribe button, and paste the Terms URL into App Store Connect.</p>
    </div>
    <div class="finding">
      <h3><span class="tag fix">Fix</span>Premium unlocked in code</h3>
      <p class="ref">Apple 2.1 and 3.1.1, both stores, confidence: sure</p>
<pre>app/paywall.tsx:3  const isPro = true;</pre>
      <p><span class="k">Fix:</span> Wire the flag to the real purchase result, for example RevenueCat <code>customerInfo.entitlements.active</code>.</p>
      <p class="muted" style="font-size:14px">Safe to ignore if the flag is only used in tests or a dev-only build.</p>
    </div>
    <div class="finding">
      <h3><span class="tag rev">Review</span>Location asked at launch</h3>
      <p class="ref">Apple 5.1.1(iv) and Google Play permissions policy</p>
      <p>The location prompt runs when the app opens, before the person reaches a feature that needs it. Ask when they tap the feature instead.</p>
    </div>
  </div>
</div></section>

<section id="checks"><div class="wrap">
  <div class="section-head"><h2>37 checks, grouped by what reviewers look at.</h2><p>Each one cites its guideline and the date it was last verified. The scan reads your project files and nothing else.</p></div>
  <div class="groups">{groups}</div>
</div></section>

<section id="more"><div class="wrap">
  <div class="section-head"><h2>Code is half of it. The rest is what you tell the reviewer.</h2><p>Many rejections come from the store listing, review notes or a missing demo account. PreflightPass covers those too.</p></div>
  <dl class="tools">
    <div><dt>Readiness report</dt><dd>Every App Store guideline and Google Play policy area, marked clear, to fix, or a question only you can answer.</dd></div>
    <div><dt>Mock review</dt><dd>Your agent reviews the app the way App Review would and estimates the chance it passes.</dd></div>
    <div><dt>Review packet</dt><dd>Review notes, demo account checklist and a script for the screen recording reviewers ask for.</dd></div>
    <div><dt>Privacy forms</dt><dd>Drafts of the App Privacy answers and the Data safety form, from the SDKs and code in your app.</dd></div>
    <div><dt>Rejection replies</dt><dd>Paste a rejection and get what it means, the code to change and a reply to App Review.</dd></div>
    <div><dt>Store sync</dt><dd>Reads your listing and console settings with read-only keys you create. <a href="/guides/connect-app-store-connect-and-google-play">How to connect</a></dd></div>
  </dl>
</div></section>

<section id="tested"><div class="wrap">
  <div class="section-head"><h2>Tested on 15 open-source apps.</h2><p>Before release, every version is run on these public codebases to catch false alarms. Results from 16 December 2026.</p></div>
  <div class="table-wrap"><table>
    <thead><tr><th>App</th><th>App Store</th><th>Google Play</th><th>Worth a look</th></tr></thead>
    <tbody>{oss}</tbody>
  </table></div>
  <p class="table-note">“Review” means something a reviewer may ask about, not a violation. Most of these are deliberate and already declared in the stores; the teams behind these apps know them far better than a scanner does.</p>
</div></section>

<section id="guides"><div class="wrap">
  <div class="section-head"><h2>Already rejected?</h2><p>Plain-English guides to the rejections developers search for most, with fixes and reply templates.</p></div>
  <ul class="guide-list">{glist}</ul>
  <p class="more"><a class="btn btn-plain" href="/guides">All {len(GUIDES)} guides</a></p>
</div></section>

<section id="pricing"><div class="wrap">
  <div class="section-head"><h2>Pricing</h2><p>The code checks are free and stay free.</p></div>
  <div class="plans">
    <div class="plan"><h3>Free</h3><div class="price">$0</div><p class="sub">For every app you build</p>
      <ul><li>All 37 code checks, with file and line</li><li>Readiness report for every guideline</li><li>Store listing check</li><li>Explain a rejection</li></ul>
      <a class="btn btn-plain" href="#install">Install free</a></div>
    <div class="plan pro"><h3>Pro</h3><div class="price">$12 <small>a month</small></div><p class="sub">Or $99 a year. Coming soon.</p>
      <ul><li>Everything in Free</li><li>Mock review</li><li>Store sync for App Store Connect and Google Play</li><li>Privacy forms, review notes and recording script</li><li>Verify fixes, scan memory, rejection history</li></ul>
      <a class="btn btn-primary" href="#" data-mail="{MAIL}" data-subject="PreflightPass Pro waitlist">Join the waitlist</a></div>
    <div class="plan"><h3>Done for you</h3><div class="price" style="font-size:30px;margin-top:16px">Custom quote</div><p class="sub">When you’d rather hand it over</p>
      <ul><li>I build your iOS and Android app</li><li>Or finish the one your AI started</li><li>Fix a rejection and get it approved</li><li>Store listing, review notes and launch handled</li></ul>
      <a class="btn btn-plain" href="#" data-mail="{MAIL}" data-subject="App project">Get in touch</a></div>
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

<section id="contact"><div class="wrap contact">
  <div><h2>Stuck on a rejection?</h2><p>Send the rejection text and what you’ve tried. A real developer reads every message.</p></div>
  <a class="btn btn-primary" href="#" data-mail="{MAIL}" data-subject="Rejection help">Email me</a>
</div></section>
</main>
"""
    return head("PreflightPass: find App Store and Google Play rejections before you submit",
                "PreflightPass checks your Expo and React Native app for App Store and Google Play rejection risks before you submit, then writes the review notes for your reviewer. Free, runs locally.", "/") + body + footer()

# ---------------------------------------------------------------- guides
def meta_line(meta):
    parts = [p.strip() for p in meta.split("·")]
    return ". ".join(p.rstrip(".") for p in parts) + "."

def guide_page(g):
    body_html = conv(open(os.path.join(GEN, g["md"])).read())
    others = [o for o in GUIDES if o["slug"] != g["slug"] and o["store"] == g["store"]][:5] or [o for o in GUIDES if o["slug"] != g["slug"]][:5]
    more = "".join(f'<li><a href="/guides/{o["slug"]}">{esc(o["short"])}</a></li>' for o in others)
    desc = g["desc"] if len(g["desc"]) <= 160 else g["desc"][:157].rsplit(" ", 1)[0] + "..."
    store = STORE_NAME[g["store"]]
    page = f"""{header("guides")}
<main id="main"><div class="wrap">
<p class="crumbs"><a href="/guides">Guides</a> / {store}</p>
<div class="article-head"><h1>{esc(g["title"])}</h1><p class="article-meta">{esc(meta_line(g["meta"]))}</p></div>
<div class="article">
  <article class="prose">{body_html}</article>
  <aside class="rail">
    <div class="rail-box"><h2>Check your app for this</h2><p>{esc(g["cta"])}</p><pre id="r-cmd">claude mcp add preflight -- npx -y preflight-dev-mcp</pre><button class="copy" type="button" data-copy="r-cmd">Copy</button> <a href="/#install" style="font-size:14px;margin-left:8px">Other agents</a></div>
    <nav class="rail-box" aria-label="More guides"><h2>More guides</h2><ul class="rail-list">{more}</ul><p style="margin:12px 0 0"><a href="/guides">All guides</a></p></nav>
  </aside>
</div>
</div></main>
"""
    return head(f'{g["title"]} | PreflightPass', desc, f'/guides/{g["slug"]}') + page + footer()

def guides_index():
    blocks = ""
    for store, label in [("Setup", "Set up"), ("Apple", "App Store"), ("Google Play", "Google Play")]:
        items = "".join(f'<li><a href="/guides/{g["slug"]}"><span class="store">{esc(g["meta"].split("·")[0].replace("Last verified ", "Checked "))}</span><strong>{esc(g["short"])}</strong><span class="d">{esc(g["desc"])}</span></a></li>' for g in GUIDES if g["store"] == store)
        blocks += f'<div class="index-group"><h2>{label}</h2><ul class="guide-list">{items}</ul></div>'
    page = f"""{header("guides")}
<main id="main"><div class="wrap">
<div class="page-head"><h1>Guides</h1><p>Step-by-step fixes for App Store and Google Play rejections, with reply templates and code for Expo and React Native. Each guide shows when its rules were last checked.</p></div>
{blocks}
<div class="index-end"></div>
</div></main>
"""
    return head("App Store and Google Play rejection guides | PreflightPass", "Plain-English guides to the App Store and Google Play rejections developers hit most, with what the reviewer means and how to fix it.", "/guides") + page + footer()

def not_found():
    return head("Page not found | PreflightPass", "This page doesn't exist.", "/404") + header() + """<main id="main"><div class="wrap"><div class="page-head" style="padding-bottom:120px"><h1>This page doesn’t exist.</h1><p>It may have moved. Try the <a href="/guides">guides</a> or the <a href="/">home page</a>.</p></div></div></main>""" + footer()

# ---------------------------------------------------------------- write
if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, "guides"))
open(os.path.join(OUT, "index.html"), "w").write(home())
open(os.path.join(OUT, "guides.html"), "w").write(guides_index())
for g in GUIDES: open(os.path.join(OUT, "guides", g["slug"] + ".html"), "w").write(guide_page(g))
open(os.path.join(OUT, "404.html"), "w").write(not_found())
for f in ["site.css", "site.js"]: shutil.copy(os.path.join(HERE, f), OUT)
shutil.copy(os.path.join(HERE, "favicon.svg"), OUT); shutil.copy(os.path.join(OLD, "dist", "noman-ali.jpg"), OUT)
urls = ["/", "/guides"] + [f'/guides/{g["slug"]}' for g in GUIDES]
open(os.path.join(OUT, "sitemap.xml"), "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{SITE}{u}</loc><lastmod>2026-12-16</lastmod></url>\n" for u in urls) + "</urlset>\n")
open(os.path.join(OUT, "robots.txt"), "w").write(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")
print("built", len(urls), "pages")

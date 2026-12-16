"""Builds preflightpass.dev into ./dist. Run: python3 build.py"""
import html, json, os, re, shutil
from md import conv

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "dist")
GEN = os.path.join(HERE, "guides-md")  # guide markdown
OLD = "/home/claude/site-build"   # favicon and photo
SITE = "https://preflightpass.dev"
FORM_KEY = os.environ.get("WEB3FORMS_KEY", "a90f0839-3217-4622-87f5-70bf67ecfdc7")  # public Web3Forms access key; it maps to an inbox without revealing it
MAIL = ""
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

LOGO = '<svg width="30" height="30" viewBox="14 14 72 72" aria-hidden="true"><g fill="none"><path d="M32 33V24a5 5 0 0 1 5-5h26a5 5 0 0 1 5 5v19M68 57v19a5 5 0 0 1-5 5H37a5 5 0 0 1-5-5v-9" stroke="#E6E9F5" stroke-width="6.5"/><path d="M40 38H24.5v24H40" stroke="#5FE0E6" stroke-width="7"/><path d="M45 36.5 56 50 45 63.5M54 50h29M74 40.5 83.5 50 74 59.5" stroke="#FFB24A" stroke-width="7"/></g></svg>'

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
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/saira-semi-condensed-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/ibm-plex-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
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
<a href="/#tested">Tested</a>
<a href="/guides"{cur("guides")} class="keep">Guides</a>
<a href="/#pricing">Pricing</a>
<a class="btn btn-amber" href="/#install">Install free</a>
</nav></div></header>
"""

def footer():
    return f"""<footer class="site-foot"><div class="wrap">
<div class="foot-brand"><a class="brand" href="/">{LOGO}PreflightPass</a><p>Preflight checks for App Store and Google Play.</p></div>
<div class="foot-links"><a href="/guides">Guides</a><a href="/#pricing">Pricing</a><a href="https://www.npmjs.com/package/preflight-dev-mcp">npm package</a><a href="/#contact">Contact</a></div>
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

from home_part import home_body
def home():
    return head("PreflightPass: cleared for App Review. Rejection checks for Expo and React Native",
                "PreflightPass checks your Expo and React Native app for App Store and Google Play rejection risks before you submit, then writes the review notes for your reviewer. Free, runs locally.", "/") + home_body(header, install_box, GROUPS, SHORT, PLAT, PLAT_LABEL, OSS, GUIDES, STORE_NAME, FORM_KEY, esc) + footer()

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
<main id="main"><div class="page-sky"><div class="wrap">
<p class="crumbs"><a href="/guides">Guides</a> / {store}</p>
<div class="article-head"><h1>{esc(g["title"])}</h1><p class="article-meta">{esc(meta_line(g["meta"]))}</p></div>
</div></div><div class="wrap">
<div class="article">
  <article class="prose">{body_html}</article>
  <aside class="rail">
    <div class="rail-box hud"><h2>Check your app for this</h2><p>{esc(g["cta"])}</p><pre id="r-cmd">claude mcp add preflight -- npx -y preflight-dev-mcp</pre><button class="copy" type="button" data-copy="r-cmd">Copy</button> <a href="/#install" style="font-size:14px;margin-left:8px">Other agents</a></div>
    <nav class="rail-box hud" aria-label="More guides"><h2>More guides</h2><ul class="rail-list">{more}</ul><p style="margin:12px 0 0"><a href="/guides">All guides</a></p></nav>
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
<main id="main"><div class="page-sky"><div class="wrap">
<div class="page-head"><h1>Guides</h1><p>Step-by-step fixes for App Store and Google Play rejections, with reply templates and code for Expo and React Native. Each guide shows when its rules were last checked.</p></div>
</div></div><div class="wrap">
{blocks}
<div class="index-end"></div>
</div></main>
"""
    return head("App Store and Google Play rejection guides | PreflightPass", "Plain-English guides to the App Store and Google Play rejections developers hit most, with what the reviewer means and how to fix it.", "/guides") + page + footer()

def not_found():
    return head("Page not found | PreflightPass", "This page doesn't exist.", "/404") + header() + """<main id="main"><div class="page-sky"><div class="wrap"><div class="page-head" style="padding-bottom:160px"><h1>This page doesn’t exist.</h1><p>It may have moved. Try the <a href="/guides">guides</a> or the <a href="/">home page</a>.</p></div></div></div></main>""" + footer()

# ---------------------------------------------------------------- write
if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, "guides"))
open(os.path.join(OUT, "index.html"), "w").write(home())
open(os.path.join(OUT, "guides.html"), "w").write(guides_index())
for g in GUIDES: open(os.path.join(OUT, "guides", g["slug"] + ".html"), "w").write(guide_page(g))
open(os.path.join(OUT, "404.html"), "w").write(not_found())
for f in ["site.css", "site.js"]: shutil.copy(os.path.join(HERE, f), OUT)
shutil.copytree(os.path.join(HERE, "fonts"), os.path.join(OUT, "fonts"))
for _f in ("favicon.svg", "favicon.ico", "apple-touch-icon.png", "logo.svg", "logo-1024.png"):
    shutil.copy(os.path.join(HERE, _f), OUT)
urls = ["/", "/guides"] + [f'/guides/{g["slug"]}' for g in GUIDES]
open(os.path.join(OUT, "sitemap.xml"), "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{SITE}{u}</loc><lastmod>2026-12-16</lastmod></url>\n" for u in urls) + "</urlset>\n")
open(os.path.join(OUT, "robots.txt"), "w").write(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")
print("built", len(urls), "pages")

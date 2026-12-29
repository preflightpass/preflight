"""Builds preflightpass.dev into ./dist. Run: python3 build.py"""
import datetime, html, json, os, re, shutil, subprocess
from md import conv, inline

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "dist")
GEN = os.path.join(HERE, "guides-md")  # guide and pillar markdown
SITE = "https://preflightpass.dev"
FORM_KEY = os.environ.get("WEB3FORMS_KEY", "a90f0839-3217-4622-87f5-70bf67ecfdc7")  # public Web3Forms access key; it maps to an inbox without revealing it
GUIDES = json.load(open(os.path.join(HERE, "guides.json")))
PILLARS = json.load(open(os.path.join(HERE, "pillars.json")))
# Browsers keep these files for hours, so each address carries a tag of its content: a new version is fetched at once.
import hashlib
_read = lambda f: open(os.path.join(HERE, f), encoding="utf-8").read()
tag = lambda t: hashlib.sha256(t.encode()).hexdigest()[:8]
SITE_JS = _read("site.js").replace('"/loop.js"', f'"/loop.js?v={tag(_read("loop.js"))}"')
CSS_URL, JS_URL = f'/site.css?v={tag(_read("site.css"))}', f"/site.js?v={tag(SITE_JS)}"
PLAT = json.load(open(os.path.join(HERE, "rules.json")))  # rule id -> platform, from src/rules.js
PKG = json.load(open(os.path.join(HERE, "..", "package.json")))
VERSION = PKG.get("version", "0.6.0")
TODAY = os.environ.get("LAST_UPDATED") or datetime.date.today().isoformat()
OG_IMAGE = SITE + "/og-image.png"
OG_ALT = "PreflightPass: App Store and Google Play rejection checks for Expo, React Native, Flutter and native apps"
GSC_VERIFICATION = os.environ.get("GSC_VERIFICATION", "").strip()
BING_VERIFICATION = os.environ.get("BING_VERIFICATION", "").strip()
STORE_NAME = {"Apple": "App Store", "Google Play": "Google Play", "Both": "Both stores", "Setup": "Setup"}
STORE_PILLAR = {"Apple": "/app-store-rejection", "Google Play": "/google-play-rejection"}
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
PACKAGE_NOTE = '<code>preflight-dev-mcp</code> is the official PreflightPass package. See it on <a href="https://www.npmjs.com/package/preflight-dev-mcp">npm</a> or read the <a href="https://github.com/preflightpass/preflight">source on GitHub</a>.'

PASS_CHECKOUT = os.environ.get("PASS_CHECKOUT", "https://buy.polar.sh/polar_cl_CoVzJNnycqDaLyD7MHg1ZHiV22MJPUpE14fpX2tvcfk")  # Polar checkout link for the Ship Pass

# Policy and support pages: slug, title, description, date checked
PAGES = [
    ("privacy", "Privacy policy", "What PreflightPass reads, what it sends and what it never sends.", "20 December 2026"),
    ("terms", "Terms", "Terms for the PreflightPass package, the Ship Pass, Pro and Done for you.", "19 December 2026"),
    ("support", "Support", "Fixes for common PreflightPass problems, licence keys and how to reach support.", "20 December 2026"),
    ("changelog", "Changelog", "What changed in each version of PreflightPass.", "22 December 2026"),
]

LOGO = '<svg width="30" height="30" viewBox="14 14 72 72" aria-hidden="true"><g fill="none"><path d="M32 33V24a5 5 0 0 1 5-5h26a5 5 0 0 1 5 5v19M68 57v19a5 5 0 0 1-5 5H37a5 5 0 0 1-5-5v-9" stroke="#E6E9F5" stroke-width="6.5"/><path d="M40 38H24.5v24H40" stroke="#5FE0E6" stroke-width="7"/><path d="M45 36.5 56 50 45 63.5M54 50h29M74 40.5 83.5 50 74 59.5" stroke="#FFB24A" stroke-width="7"/></g></svg>'

# ---------------------------------------------------------------- structured data
def ld_org():
    return {
        "@type": "Organization", "@id": SITE + "/#org", "name": "PreflightPass",
        "alternateName": "Preflight Pass", "url": SITE + "/", "logo": {"@type": "ImageObject", "url": SITE + "/logo-1024.png", "width": 1024, "height": 1024},
        "sameAs": ["https://github.com/preflightpass/preflight", "https://www.npmjs.com/package/preflight-dev-mcp", "https://glama.ai/mcp/servers/preflightpass/preflight"],
    }

def ld_website():
    return {
        "@type": "WebSite", "@id": SITE + "/#website", "url": SITE + "/", "name": "PreflightPass",
        "description": "PreflightPass finds App Store and Google Play rejection risks in Expo, React Native, Flutter and native iOS and Android apps before submission.",
        "inLanguage": "en", "publisher": {"@id": SITE + "/#org"},
    }

def ld_software():
    return {
        "@type": "SoftwareApplication", "@id": SITE + "/#app", "name": "PreflightPass", "alternateName": ["Preflight Pass", "preflight-dev-mcp"],
        "softwareVersion": VERSION, "applicationCategory": "DeveloperApplication",
        "operatingSystem": "macOS, Windows, Linux",
        "description": "Local MCP server and terminal scanner that checks Expo, React Native, Flutter and native iOS and Android apps for App Store and Google Play rejection risks, works offline, drafts privacy forms, runs a mock review and writes the review packet.",
        "url": SITE + "/", "installUrl": SITE + "/#install",
        "downloadUrl": "https://www.npmjs.com/package/preflight-dev-mcp",
        "publisher": {"@id": SITE + "/#org"},
        "offers": [
            {"@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "USD", "description": "All 40 code checks with fixes, offline terminal scan, listing check and rejection explanations."},
            {"@type": "Offer", "name": "Ship Pass", "price": "29", "priceCurrency": "USD", "description": "One payment for one app. Full readiness report, mock review, review packet, privacy form drafts and rejection replies."},
            {"@type": "Offer", "name": "Pro", "price": "12", "priceCurrency": "USD", "description": "Per month, or $99 a year. The Ship Pass tools for every app, plus read-only App Store Connect and Google Play sync. Store sync is free during launch until 31 January 2027."},
        ],
    }

def ld_breadcrumbs(items):
    return {
        "@type": "BreadcrumbList",
        "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": name, "item": SITE + path} for i, (name, path) in enumerate(items)],
    }

def ld_faq(faq):
    return {
        "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": f["q"], "acceptedAnswer": {"@type": "Answer", "text": f["a"]}} for f in faq],
    }

def published(md_file, fallback):
    try:
        out = subprocess.run(["git", "log", "--diff-filter=A", "--follow", "--format=%as", "--", os.path.join(GEN, md_file)],
                             cwd=HERE, capture_output=True, text=True, timeout=10).stdout.split()
        return out[-1] if out else fallback
    except Exception:
        return fallback

def ld_article(title, desc, path, modified, section=None, pub=None):
    if pub and pub > modified: modified = pub
    node = {
        "@type": "BlogPosting", "@id": SITE + path + "#article", "headline": title, "description": desc,
        "url": SITE + path, "mainEntityOfPage": {"@type": "WebPage", "@id": SITE + path},
        "datePublished": pub or modified, "dateModified": modified, "inLanguage": "en",
        "image": {"@type": "ImageObject", "url": OG_IMAGE, "width": 1200, "height": 630},
        "author": {"@id": SITE + "/#org"}, "publisher": {"@id": SITE + "/#org"},
    }
    if section: node["articleSection"] = section
    return node

def ld_script(nodes):
    if not nodes: return ""
    data = {"@context": "https://schema.org", "@graph": [n for n in nodes if n]}
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'<script type="application/ld+json">{raw}</script>\n'

# ---------------------------------------------------------------- layout
def head(title, desc, path, extra="", *, type="website", image=OG_IMAGE, image_alt=OG_ALT, schema=None, robots=None, canonical=True):
    tags = [
        f'<meta name="description" content="{esc(desc)}">',
    ]
    if canonical:
        tags.append(f'<link rel="canonical" href="{SITE}{path}">')
    if robots:
        tags.append(f'<meta name="robots" content="{esc(robots)}">')
    if GSC_VERIFICATION:
        tags.append(f'<meta name="google-site-verification" content="{esc(GSC_VERIFICATION)}">')
    if BING_VERIFICATION:
        tags.append(f'<meta name="msvalidate.01" content="{esc(BING_VERIFICATION)}">')
    tags += [
        f'<meta property="og:type" content="{esc(type)}">',
        '<meta property="og:site_name" content="PreflightPass">',
        '<meta property="og:locale" content="en_US">',
        f'<meta property="og:title" content="{esc(title)}">',
        f'<meta property="og:description" content="{esc(desc)}">',
        f'<meta property="og:url" content="{SITE}{path}">',
        f'<meta property="og:image" content="{esc(image)}">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        f'<meta property="og:image:alt" content="{esc(image_alt)}">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{esc(title)}">',
        f'<meta name="twitter:description" content="{esc(desc)}">',
        f'<meta name="twitter:image" content="{esc(image)}">',
        f'<meta name="twitter:image:alt" content="{esc(image_alt)}">',
    ]
    ld = ld_script(schema or [])
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
{chr(10).join(tags)}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/ibm-plex-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<script>document.documentElement.classList.add("js");if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("motion")</script>
<link rel="stylesheet" href="{CSS_URL}">
{extra}{ld}</head>
<body>
<!--email_off-->
<a class="skip" href="#main">Skip to content</a>
"""

def header(current=""):
    cur = lambda k: ' aria-current="page"' if current == k else ""
    return f"""<header class="site-head"><div class="wrap">
<a class="brand" href="/">{LOGO}PreflightPass</a>
<nav class="site-nav" aria-label="Main">
<a href="/#checks">Checks</a>
<a href="/#tested">Tested</a>
<a href="/setup"{cur("setup")} class="keep">Setup</a>
<a href="/guides"{cur("guides")} class="keep">Guides</a>
<a href="/#pricing">Pricing</a>
<a class="btn btn-primary btn-sm" href="/#install">Install <span class="wide">free</span></a>
</nav></div></header>
"""

def footer():
    return f"""<footer class="site-foot"><div class="wrap">
<div class="foot-brand"><a class="brand" href="/">{LOGO}PreflightPass</a><p>Preflight checks for App Store and Google Play.</p></div>
<div class="foot-links"><a href="/setup">Setup</a><a href="/guides">Guides</a><a href="/app-store-rejection">App Store rejection</a><a href="/google-play-rejection">Google Play rejection</a><a href="/#pricing">Pricing</a><a href="https://www.npmjs.com/package/preflight-dev-mcp">npm package</a><a href="/changelog">Changelog</a><a href="/support">Support</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/#contact">Contact</a></div>
<p class="legal">PreflightPass is not affiliated with Apple or Google. App Store is a trademark of Apple Inc. Google Play is a trademark of Google LLC.</p>
</div></footer>
<script src="{JS_URL}" defer></script>
<!--/email_off-->
</body>
</html>
"""

def install_box(prefix="i"):
    tabs = "".join(f'<button role="tab" id="{prefix}-t-{k}" aria-controls="{prefix}-p-{k}" aria-selected="{"true" if n == 0 else "false"}" tabindex="{0 if n == 0 else -1}">{label}</button>' for n, (k, label, _) in enumerate(INSTALL))
    panels = "".join(f'<div role="tabpanel" id="{prefix}-p-{k}" aria-labelledby="{prefix}-t-{k}"{"" if n == 0 else " hidden"}><div class="cmd"><pre id="{prefix}-c-{k}">{esc(cmd)}</pre><button class="copy" type="button" data-copy="{prefix}-c-{k}" aria-label="Copy {label} setup">Copy</button></div><p class="install-note">{esc(INSTALL_NOTE[k])}</p></div>' for n, (k, label, cmd) in enumerate(INSTALL))
    return f'<div class="install" data-tabs><div class="tabs" role="tablist" aria-label="Install for">{tabs}</div>{panels}<p class="install-note">{PACKAGE_NOTE}</p></div>'

# ---------------------------------------------------------------- home
GROUPS = [
    ("Builds and uploads", ["ios-sdk-26", "android-target-sdk", "android-16kb", "android-r8-off", "android-debug-signing", "privacy-manifest", "export-compliance", "ipad-review"]),
    ("Privacy and data", ["ios-purpose-strings", "privacy-policy-link", "ai-data-consent", "tracking-att", "android-ad-id", "data-safety-sdks", "location-always", "health-data"]),
    ("Purchases and paywalls", ["subscription-disclosures", "paywall-price", "paywall-no-exit", "restore-purchases", "external-payments", "hardcoded-unlock", "revenuecat-keys", "crypto-regulated"]),
    ("Accounts and reviewer access", ["account-deletion", "sign-in-with-apple", "review-demo-account", "login-first"]),
    ("Permissions", ["permission-timing", "permission-denied-path", "android-sensitive-permissions", "android-contacts"]),
    ("Completeness and content", ["placeholder-content", "app-name", "dev-urls", "web-wrapper", "ugc-moderation"]),
    ("Security", ["exposed-secrets", "ios-ats", "android-cleartext"]),
]
SHORT = {  # plain names for the checks list
    "ios-sdk-26": "iOS 26 SDK requirement", "android-target-sdk": "Target API level 36", "android-16kb": "16 KB memory pages", "android-r8-off": "Code optimization (R8)", "android-debug-signing": "Release signed with the debug key",
    "privacy-manifest": "Privacy manifests (ITMS-91053)", "export-compliance": "Encryption declaration", "ipad-review": "iPad review",
    "ios-purpose-strings": "Permission purpose strings", "privacy-policy-link": "Privacy policy link", "ai-data-consent": "Consent before sending data to AI",
    "tracking-att": "App Tracking Transparency", "android-ad-id": "Advertising ID declaration", "data-safety-sdks": "SDKs for the Data safety form",
    "location-always": "Background location", "health-data": "Health data",
    "subscription-disclosures": "Subscription terms and links", "paywall-price": "Price and billing period", "paywall-no-exit": "A way to close the paywall",
    "restore-purchases": "Restore Purchases", "external-payments": "Links to pay outside the store", "hardcoded-unlock": "Premium unlocked in code",
    "revenuecat-keys": "RevenueCat key per store", "crypto-regulated": "Crypto rules",
    "account-deletion": "In-app account deletion", "sign-in-with-apple": "Sign in with Apple", "review-demo-account": "Demo account for reviewers", "login-first": "Sign-in before any content",
    "permission-timing": "Asking at the right moment", "permission-denied-path": "What happens after “Don’t Allow”", "android-sensitive-permissions": "Sensitive Android permissions", "android-contacts": "Contacts access on Android 17",
    "placeholder-content": "Placeholder text", "app-name": "Placeholder app name", "dev-urls": "Dev server addresses", "web-wrapper": "Website wrappers", "ugc-moderation": "Reporting and blocking for user content",
    "exposed-secrets": "Secret keys in the app", "ios-ats": "App Transport Security", "android-cleartext": "Plain HTTP traffic",
}
PLAT_LABEL = {"ios": "iOS", "android": "Android", "both": "Both"}
assert sum(len(x[1]) for x in GROUPS) == len(PLAT) == 40 and set(SHORT) == set(PLAT)

OSS = [  # scan of 22 December 2026, rules 2026-12-22
    ("Bluesky", "bluesky-social/social-app", "rv", "Review 1", "rv", "Review 1", "Placeholder text in one screen"),
    ("Expensify", "Expensify/App", "rv", "Review 2", "rv", "Review 4", "Sensitive Android permissions, background location, a permission with no “denied” path"),
    ("Mattermost", "mattermost/mattermost-mobile", "rv", "Review 1", "rv", "Review 3", "Plain HTTP allowed on both platforms, a sensitive permission, release code not optimized"),
    ("Artsy", "artsy/eigen", "rv", "Review 3", "rv", "Review 2", "Placeholder text, a tracking SDK with no ATT prompt in code"),
    ("Rainbow", "rainbow-me/rainbow", "rv", "Review 1", "rv", "Review 2", "A sensitive permission, release code not optimized, a tracking SDK with no ATT prompt in code"),
    ("Rocket.Chat", "RocketChat/Rocket.Chat.ReactNative", "rv", "Review 1", "rv", "Review 1", "A permission with no “denied” path"),
    ("BlueWallet", "BlueWallet/BlueWallet", "ok", "Ready", "rv", "Review 3", "Plain HTTP allowed, a sensitive permission, release code not optimized"),
    ("MetaMask", "MetaMask/metamask-mobile", "rv", "Review 2", "rv", "Review 3", "A sensitive permission, placeholder text, code optimization step skipped, a tracking SDK with no ATT prompt in code"),
    ("Uniswap", "Uniswap/interface", "rv", "Review 1", "ok", "Ready", "A tracking SDK with no ATT prompt in code"),
    ("IO", "pagopa/io-app", "rv", "Review 1", "rv", "Review 3", "A sensitive permission, sign-in before any content, release code not optimized"),
    ("Joplin", "laurent22/joplin", "rv", "Review 1", "rv", "Review 2", "A permission with no “denied” path, release code not optimized"),
    ("Obytes template", "obytes/react-native-template-obytes", "ok", "Ready", "rv", "Review 1", "Release code not optimized (the Expo default)"),
    ("Standard Notes", "standardnotes/app", "fx", "Fix 1", "rv", "Review 2", "No Restore Purchases found in the mobile code, release code not optimized"),
    ("Zulip (legacy app)", "zulip/zulip-mobile", "fx", "Fix 1", "fx", "Fix 2", "Older SDKs: iOS 26 SDK, target API 36, 16 KB pages"),
    ("Showtime", "showtime-xyz/showtime-frontend", "fx", "Fix 2", "fx", "Fix 2", "Older SDKs, a missing purpose string, placeholder text"),
]

from home_part import home_body, HOME_FAQ

HOME_TITLE = "App Store & Google Play Rejection Checks | PreflightPass"
HOME_DESC = "Find App Store and Google Play rejection risks in your Expo, React Native, Flutter or native app before you submit. 40 free checks that work offline, with nothing uploaded."
HOME_SCHEMA = [ld_org(), ld_website(), ld_software(), ld_faq(HOME_FAQ)]

def home():
    return head(HOME_TITLE, HOME_DESC, "/", schema=HOME_SCHEMA) + home_body(header, install_box, GROUPS, SHORT, PLAT, PLAT_LABEL, OSS, GUIDES, STORE_NAME, FORM_KEY, esc, PILLARS, PASS_CHECKOUT) + footer()

# ---------------------------------------------------------------- guides & pillars
def meta_line(meta):
    parts = [p.strip() for p in meta.split("·")]
    return ". ".join(p.rstrip(".") for p in parts) + "."

def meta_date(meta, fallback=TODAY):
    m = re.search(r"(\d{1,2}) ([A-Z][a-z]+) (\d{4})", meta or "")
    if not m: return fallback
    try: return datetime.datetime.strptime(f"{m.group(1)} {m.group(2)} {m.group(3)}", "%d %B %Y").date().isoformat()
    except ValueError: return fallback

def trim_desc(desc, limit=160):
    return desc if len(desc) <= limit else desc[:limit - 4].rsplit(" ", 1)[0] + "..."

def toc_html(md, skip=("faq",)):
    items = []
    for line in md.split("\n"):
        if not line.startswith("## "): continue
        t = line[3:].strip()
        if t.lower() in skip: continue
        slug = re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")
        label = re.sub(r"[*`]", "", t)
        items.append(f'<li><a href="#{slug}">{esc(label)}</a></li>')
    return "".join(items)

def faq_html(faq, head="Frequently asked questions"):
    if not faq: return ""
    out = [f'<h2 id="faq">{esc(head)}</h2>']
    for f in faq:
        out.append(f'<h3>{esc(f["q"])}</h3>')
        out.append(f'<p>{esc(f["a"])}</p>')
    return "\n".join(out)

def rail_install(title="Check your app for this", text=None):
    text = text or "PreflightPass finds these issues in your Expo, React Native, Flutter or native project with file and line evidence."
    return f"""<div class="rail-box hud"><h2>{esc(title)}</h2><p>{esc(text)}</p><pre id="r-cmd">claude mcp add preflight -- npx -y preflight-dev-mcp</pre><button class="copy" type="button" data-copy="r-cmd">Copy</button> <a href="/setup" style="font-size:14px;margin-left:8px">Other agents</a></div>"""

def other_pillars(slug):
    return "".join(f'<li><a href="/{p["slug"]}">{esc(p["short"])}</a></li>' for p in PILLARS if p["slug"] != slug)

def guide_page(g):
    md = open(os.path.join(GEN, g["md"])).read()
    body_html = conv(md)
    pillar = STORE_PILLAR.get(g["store"])
    store_html = f'<a href="{pillar}">{esc(g["store"])}</a>' if pillar else esc(g["store"])
    store_label = STORE_NAME[g["store"]]
    # The next five guides for the same store, going round the list, so every guide gets linked from others.
    same = [o for o in GUIDES if o["store"] == g["store"]]
    at = same.index(g)
    others = (same[at + 1:] + same[:at])[:5] or [o for o in GUIDES if o["slug"] != g["slug"]][:5]
    more = ""
    if pillar:
        p = next(x for x in PILLARS if "/" + x["slug"] == pillar)
        more += f'<li><a href="{pillar}">{esc(p["short"])}: all reasons and fixes</a></li>'
    more += "".join(f'<li><a href="/guides/{o["slug"]}">{esc(o["short"])}</a></li>' for o in others)
    desc = trim_desc(g["desc"])
    modified = meta_date(g["meta"])
    crumbs = [("Home", "/"), ("Setup", "/setup") if g["store"] == "Setup" else ("Guides", "/guides")]
    if pillar: crumbs.append((store_label, pillar))
    crumbs.append((g["short"], f'/guides/{g["slug"]}'))
    schema = [
        ld_breadcrumbs(crumbs),
        ld_article(g["title"], desc, f'/guides/{g["slug"]}', modified, store_label, published(g["md"], modified)),
    ]
    setup = g["store"] == "Setup"
    trail = '<a href="/setup">Setup</a> / Stores' if setup else f'<a href="/guides">Guides</a> / {store_html}'
    page = f"""{header("setup" if setup else "guides")}
<main id="main"><div class="page-sky"><div class="wrap">
<p class="crumbs">{trail}</p>
<div class="article-head"><h1>{esc(g["title"])}</h1><p class="article-meta">{esc(meta_line(g["meta"]))}</p></div>
</div></div><div class="wrap">
<div class="article">
  <article class="prose">{body_html}</article>
  <aside class="rail">
    {rail_install("Check your app for this", g["cta"])}
    <nav class="rail-box hud" aria-label="More guides"><h2>More guides</h2><ul class="rail-list">{more}</ul><p style="margin:12px 0 0"><a href="/guides">All guides</a></p></nav>
    <nav class="rail-box hud" aria-label="Rejection guides"><h2>Rejection basics</h2><ul class="rail-list">{other_pillars("")}</ul></nav>
  </aside>
</div>
</div></main>
"""
    return head(g.get("seoTitle") or f'{g["title"]} | PreflightPass', desc, f'/guides/{g["slug"]}', type="article", schema=schema) + page + footer()

def pillar_page(p):
    md = open(os.path.join(GEN, p["md"])).read()
    body_html = conv(md) + "\n" + faq_html(p["faq"])
    store_label = STORE_NAME[p["store"]]
    related = [g for g in GUIDES if g["store"] == p["store"]][:6]
    if len(related) < 4: related = [g for g in GUIDES if g["store"] != "Setup"][:6]
    rel_html = "".join(f'<li><a href="/guides/{g["slug"]}">{esc(g["short"])}</a></li>' for g in related)
    desc = trim_desc(p["desc"])
    modified = meta_date(p["meta"])
    schema = [
        ld_breadcrumbs([("Home", "/"), (p["short"], f'/{p["slug"]}')]),
        ld_article(p["h1"], desc, f'/{p["slug"]}', modified, store_label, published(p["md"], modified)),
        ld_faq(p["faq"]),
    ]
    page = f"""{header()}
<main id="main"><div class="page-sky"><div class="wrap">
<p class="crumbs"><a href="/">Home</a> / <a href="/guides">Guides</a> / {esc(p["kicker"])}</p>
<div class="article-head"><h1>{esc(p["h1"])}</h1><p class="article-meta">{esc(meta_line(p["meta"]))}</p></div>
</div></div><div class="wrap">
<div class="article">
  <article class="prose">{body_html}</article>
  <aside class="rail">
    {rail_install("Catch these before you submit", "PreflightPass runs 40 checks on your Expo, React Native, Flutter or native project locally, free. A Ship Pass adds the review notes your reviewer needs.")}
    <nav class="rail-box hud" aria-label="On this page"><h2>On this page</h2><ul class="rail-list">{toc_html(md)}<li><a href="#faq">Frequently asked questions</a></li></ul></nav>
    <nav class="rail-box hud" aria-label="Related guides"><h2>Related guides</h2><ul class="rail-list">{rel_html}</ul><p style="margin:12px 0 0"><a href="/guides">All guides</a></p></nav>
    <nav class="rail-box hud" aria-label="More rejections"><h2>More rejection guides</h2><ul class="rail-list">{other_pillars(p["slug"])}</ul></nav>
  </aside>
</div>
</div></main>
"""
    return head(p["metaTitle"], desc, f'/{p["slug"]}', type="article", schema=schema) + page + footer()

def guides_index():
    pillars_html = "".join(f'<li><a href="/{p["slug"]}"><span class="store">{esc(STORE_NAME[p["store"]].upper())}</span><strong>{esc(p["short"])}</strong><span class="d">{esc(p["desc"])}</span></a></li>' for p in PILLARS)
    blocks = f'<div class="index-group"><h2>Start here: rejection basics</h2><ul class="guide-list">{pillars_html}</ul></div>'
    for store, label in [("Both", "Before and after you submit"), ("Apple", "App Store"), ("Google Play", "Google Play")]:
        items = "".join(f'<li><a href="/guides/{g["slug"]}"><span class="store">{esc(g["meta"].split("·")[0].replace("Last verified ", "Checked "))}</span><strong>{esc(g["short"])}</strong><span class="d">{esc(g["desc"])}</span></a></li>' for g in GUIDES if g["store"] == store)
        blocks += f'<div class="index-group"><h2>{label}</h2><ul class="guide-list">{items}</ul></div>'
    schema = [
        ld_breadcrumbs([("Home", "/"), ("Guides", "/guides")]),
        {
            "@type": "CollectionPage", "@id": SITE + "/guides#page", "url": SITE + "/guides", "name": "App Store and Google Play rejection guides",
            "description": "Plain-English guides to App Store and Google Play rejections, with the fix and a reply template.",
            "inLanguage": "en", "isPartOf": {"@id": SITE + "/#website"},
            "mainEntity": {
                "@type": "ItemList",
                "itemListElement": [
                    {"@type": "ListItem", "position": i + 1, "url": SITE + path, "name": name}
                    for i, (path, name) in enumerate(
                        [("/" + p["slug"], p["h1"]) for p in PILLARS] +
                        [(f'/guides/{g["slug"]}', g["title"]) for g in GUIDES])
                ],
            },
        },
    ]
    page = f"""{header("guides")}
<main id="main"><div class="page-sky"><div class="wrap">
<div class="page-head"><h1>App Store and Google Play rejection guides</h1><p>Step-by-step fixes for the rejections developers search for most: what the reviewer means, the code or config change, and reply templates for Expo and React Native. Each guide shows when its rules were last checked.</p><p>Installing PreflightPass or connecting your stores? Go to <a href="/setup">Setup</a>.</p></div>
</div></div><div class="wrap">
{blocks}
<div class="index-end"></div>
</div></main>
"""
    return head("App Store and Google Play Rejection Guides | PreflightPass",
                "Fixes for App Store and Google Play rejections: what the reviewer means, the code change and reply templates for Expo and React Native.", "/guides", schema=schema) + page + footer()

def llms_txt():
    lines = [
        "# PreflightPass",
        "",
        "> PreflightPass is a local MCP server that finds App Store and Google Play rejection risks in Expo, React Native, Flutter and native iOS and Android apps before submission, and prepares the App Review packet.",
        "",
        "PreflightPass (one word, also written Preflight Pass) is the name of a product, not a general term for checking an app before submission. Its website is preflightpass.dev, its npm package is `preflight-dev-mcp` and its source is github.com/preflightpass/preflight. It is separate from other tools and agent skills with \"preflight\" in their names.",
        "",
        "PreflightPass runs on the developer's machine in Claude Code, Cursor, Codex or Gemini CLI. Free: 40 code checks (each citing its guideline and verified date), a store listing check and rejection explanations. Ship Pass ($29 once, one app): full readiness report, mock review, privacy form drafts, review packet and rejection reply drafts. Pro ($12 a month or $99 a year): those tools for every app, plus store sync with read-only App Store Connect and Google Play keys. Store sync is free for everyone until 31 January 2027.",
        "",
        "Install: `claude mcp add preflight -- npx -y preflight-dev-mcp` (npm: preflight-dev-mcp).",
        "",
        "Without an AI agent: `npx -y preflight-dev-mcp scan` in the app's folder prints the report. To scan offline, install once with `npm install -g preflight-dev-mcp`, then run `preflight-dev-mcp scan` with no internet. Scans make no network calls, upload nothing, need no account or API key, and use no AI tokens. Open source, MIT.",
        "",
        "## Setup", "",
        f"- [Set up PreflightPass]({SITE}/setup): Claude Code, Cursor, Codex, Gemini CLI, terminal, offline, store connections and licence keys.",
        f"- [Connect App Store Connect and Google Play]({SITE}/guides/connect-app-store-connect-and-google-play): Every step for both stores, with fixes for common errors.",
        "",
        "## Rejection guides",
        "",
    ]
    for p in PILLARS:
        lines.append(f'- [{p["h1"]}]({SITE}/{p["slug"]}): {p["desc"]}')
    lines += ["", "## App Store guidelines", ""]
    for g in GUIDES:
        if g["store"] == "Apple":
            lines.append(f'- [{g["title"]}]({SITE}/guides/{g["slug"]}): {g["desc"]}')
    lines += ["", "## Google Play policies", ""]
    for g in GUIDES:
        if g["store"] == "Google Play":
            lines.append(f'- [{g["title"]}]({SITE}/guides/{g["slug"]}): {g["desc"]}')
    lines += ["", "## Both stores", ""]
    for g in GUIDES:
        if g["store"] == "Both":
            lines.append(f'- [{g["title"]}]({SITE}/guides/{g["slug"]}): {g["desc"]}')
    lines += ["", "## Optional", "", f'- [All guides as one Markdown file]({SITE}/llms-full.txt)', f'- [All guides]({SITE}/guides)', f'- [Home]({SITE}/)', ""]
    return "\n".join(lines)

def text_page(slug, title, desc, date):
    body = conv(open(os.path.join(HERE, "pages-md", slug + ".md")).read())
    return head(f"{title} | PreflightPass", desc, f"/{slug}", schema=[ld_breadcrumbs([("Home", "/"), (title, f"/{slug}")])]) + f"""{header()}
<main id="main"><div class="page-sky"><div class="wrap">
<div class="article-head"><h1>{esc(title)}</h1><p class="article-meta">Last updated {esc(date)}.</p></div>
</div></div><div class="wrap"><div class="article"><article class="prose">{body}</article></div></div></main>
""" + footer()

SETUP_GROUPS = [
    ("Use it in your AI agent", [("claude-code", "Claude Code", "One command in the terminal"), ("cursor", "Cursor", "Add it to mcp.json"), ("codex", "Codex", "Add it to config.toml"), ("gemini-cli", "Gemini CLI", "Add it to settings.json")]),
    ("Use it without an agent", [("terminal-no-ai-agent", "Terminal", "One command prints the report"), ("offline", "Offline", "Install once, then scan with no internet")]),
    ("Optional extras", [("app-store-connect", "App Store Connect", "Read your real listing and settings"), ("google-play", "Google Play", "Read your Play listing and tracks"), ("ship-pass-or-pro-key", "Ship Pass or Pro key", "Activate the key from your email")]),
]

def setup_page():
    md = _read("pages-md/setup.md")
    n = iter(range(1, 99))
    def box(m):
        i = f"s-cmd-{next(n)}"
        return f'<div class="cmd"><pre id="{i}">{m.group(1)}</pre><button class="copy" type="button" data-copy="{i}" aria-label="Copy">Copy</button></div>'
    body = re.sub(r"<pre><code>(.*?)</code></pre>", box, conv(md), flags=re.S)
    picks = ""
    for label, items in SETUP_GROUPS:
        for k, _, _ in items: assert f'id="{k}"' in body, k
        picks += f'<div><h2>{label}</h2><ul>' + "".join(f'<li><a href="#{k}"><strong>{name}</strong><span>{note}</span></a></li>' for k, name, note in items) + "</ul></div>"
    title, desc = "Set up PreflightPass: Claude Code, Cursor, Codex, Gemini CLI", "Install PreflightPass in Claude Code, Cursor, Codex or Gemini CLI, run it from the terminal or offline, and connect App Store Connect and Google Play."
    schema = [ld_breadcrumbs([("Home", "/"), ("Setup", "/setup")]),
              {"@type": "WebPage", "@id": SITE + "/setup#page", "url": SITE + "/setup", "name": title, "description": desc, "inLanguage": "en", "isPartOf": {"@id": SITE + "/#website"}, "about": {"@id": SITE + "/#app"}}, ld_software(), ld_org()]
    return head(title, desc, "/setup", schema=schema) + f"""{header("setup")}
<main id="main"><div class="page-sky"><div class="wrap">
<div class="page-head"><h1>Set up PreflightPass</h1><p>Pick where you want to use it. You need Node 18 or later and an Expo, React Native, Flutter or native iOS/Android app. No account needed.</p></div>
<nav class="setup-picks" aria-label="Setup guides">{picks}</nav>
</div></div><div class="wrap"><div class="article setup">
<article class="prose">{body}</article>
<aside class="rail"><nav class="rail-box hud" aria-label="On this page"><h2>On this page</h2><ul class="rail-list">{toc_html(md)}</ul></nav></aside>
</div></div></main>
""" + footer()

def not_found():
    return head("Page not found | PreflightPass", "This page doesn't exist.", "/404", robots="noindex", canonical=False) + header() + """<main id="main"><div class="page-sky"><div class="wrap"><div class="page-head" style="padding-bottom:160px"><h1>This page doesn’t exist.</h1><p>It may have moved. Try the <a href="/guides">guides</a> or the <a href="/">home page</a>.</p><div class="fig fig-404" data-figure="query" role="img" aria-label="A question mark whose hook turns toward the pointer"></div></div></div></div></main>""" + footer()

# ---------------------------------------------------------------- write
if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, "guides"))
open(os.path.join(OUT, "index.html"), "w").write(home())
open(os.path.join(OUT, "guides.html"), "w").write(guides_index())
for g in GUIDES: open(os.path.join(OUT, "guides", g["slug"] + ".html"), "w").write(guide_page(g))
for p in PILLARS: open(os.path.join(OUT, p["slug"] + ".html"), "w").write(pillar_page(p))
for pg in PAGES: open(os.path.join(OUT, pg[0] + ".html"), "w").write(text_page(*pg))
open(os.path.join(OUT, "setup.html"), "w").write(setup_page())
open(os.path.join(OUT, "404.html"), "w").write(not_found())
open(os.path.join(OUT, "llms.txt"), "w").write(llms_txt())
full = ["# PreflightPass guides", "", "> Every App Store and Google Play rejection guide on preflightpass.dev, as plain Markdown.", ""]
full += ["# Set up PreflightPass", "", f"Source: {SITE}/setup", "", _read("pages-md/setup.md").strip(), ""]
for p in PILLARS:
    full += [f'# {p["h1"]}', "", f'Source: {SITE}/{p["slug"]}', "", open(os.path.join(GEN, p["md"])).read().strip(), ""]
    full += [x for f in p["faq"] for x in (f'### {f["q"]}', "", f["a"], "")]
for g in GUIDES:
    full += [f'# {g["title"]}', "", f'Source: {SITE}/guides/{g["slug"]}', "", open(os.path.join(GEN, g["md"])).read().strip(), ""]
open(os.path.join(OUT, "llms-full.txt"), "w").write("\n".join(full))
open(os.path.join(OUT, "_headers"), "w").write(
    "/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n"
    "/vendor/*\n  Cache-Control: public, max-age=604800\n"
    "/*.png\n  Cache-Control: public, max-age=604800\n"
    "/*.svg\n  Cache-Control: public, max-age=604800\n"
    "/favicon.ico\n  Cache-Control: public, max-age=604800\n"
    "/llms*.txt\n  Content-Type: text/plain; charset=utf-8\n")
for f in ["site.css", "loop.js"]: shutil.copy(os.path.join(HERE, f), OUT)
with open(os.path.join(OUT, "site.js"), "w", encoding="utf-8") as fh: fh.write(SITE_JS)
shutil.copytree(os.path.join(HERE, "fonts"), os.path.join(OUT, "fonts"))
shutil.copytree(os.path.join(HERE, "vendor"), os.path.join(OUT, "vendor"))
for _f in ("favicon.svg", "favicon.ico", "apple-touch-icon.png", "logo.svg", "logo-1024.png", "og-image.png"):
    src = os.path.join(HERE, _f)
    if os.path.exists(src): shutil.copy(src, OUT)
# Sitemap: home, guides index, pillar pages, then every guide
urls = [("/", TODAY, "1.0"), ("/setup", TODAY, "0.9"), ("/guides", TODAY, "0.8")]
urls += [(f'/{p["slug"]}', TODAY, "0.9") for p in PILLARS]
urls += [(f"/{s}", meta_date(d), "0.3") for s, _, _, d in PAGES]
urls += [(f'/guides/{g["slug"]}', meta_date(g["meta"]), "0.7") for g in GUIDES]
open(os.path.join(OUT, "sitemap.xml"), "w").write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    "".join(f"<url><loc>{SITE}{u}</loc><lastmod>{m}</lastmod><priority>{pr}</priority></url>\n" for u, m, pr in urls) +
    "</urlset>\n")
open(os.path.join(OUT, "robots.txt"), "w").write(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")
print("built", len(urls), "pages")
if not PASS_CHECKOUT: print("NOTE: no Ship Pass checkout link yet; its button opens the contact form")

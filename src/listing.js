// Store listing checks: the name, subtitle, description, keywords and release notes people see
// in the store. Reads EAS metadata (store.config.json) or fastlane metadata from the project,
// or text the developer pastes. Plain text rules, so results are repeatable.
import fs from "node:fs";
import path from "node:path";

const read = (f) => { try { return fs.readFileSync(f, "utf8").trim(); } catch { return null; } };

// Brand names other companies own. Using them in a name or keywords is a common 2.3.7 / 5.2 rejection.
const BRANDS = ["chatgpt", "openai", "gpt-4", "gpt4", "gemini", "claude", "copilot", "midjourney", "instagram", "tiktok", "whatsapp", "facebook", "messenger", "snapchat", "youtube", "netflix", "spotify", "uber", "airbnb", "minecraft", "roblox", "fortnite", "pokemon", "pokémon", "disney", "marvel", "candy crush", "tinder", "bumble", "duolingo", "canva", "capcut", "telegram", "discord", "twitch", "zoom", "amazon", "google", "android", "iphone", "ipad", "apple watch", "siri", "airpods", "nike", "adidas", "fifa", "nba", "nfl"];
const OTHER_PLATFORMS = /\b(android|google play|play store|galaxy store|windows phone|huawei appgallery)\b/i;
const OTHER_PLATFORMS_GOOGLE = /\b(app store|iphone|ipad|ios app|apple watch)\b/i;
const PROMO = /(?:^|[^\w#])(free|#\s?1|no\.\s?1|best|top|new|sale|discount|cheap|hot|download now|install now|\d+%\s?off)(?![\w])/i;
const PROMO_ALL = /(?:^|[^\w#])(free|#\s?1|no\.\s?1|best|top|new|sale|discount|cheap|hot|download now|install now|\d+%\s?off)(?![\w])/gi;
const RANK_CLAIMS = /(#\s?1(?!\d)|\bno\.\s?1\b|\bnumber one\b|\bbest app\b|\btop[- ]rated\b|\baward[- ]winning\b|\bmillion (users|downloads)\b|\b5[- ]stars?\b)/i;
const FIELD = { name: "name", subtitle: "subtitle", keywords: "keywords field", description: "description", promo: "promotional text", whatsNew: "release notes", short: "short description" };
const label = (store, f) => (store === "google" && f === "name" ? "title" : store === "google" && f === "description" ? "full description" : FIELD[f] || f);
const PLACEHOLDER = /\b(lorem|ipsum|todo|tbd|coming soon|placeholder|sample text|your app name)\b/i;

// Claims in the description that the code should back up.
const CLAIMS = [
  [/\b(ai|artificial intelligence|gpt|machine learning)\b/i, (pr) => pr.ai, "AI features"],
  [/\bapple watch\b|\bwatchos\b/i, (pr, p) => p.sources.some((s) => /watch/i.test(s.file)) || /watchos|apple-watch|targets\/watch/i.test(p.appConfigText), "an Apple Watch app"],
  [/\bwidgets?\b/i, (pr, p) => /widget/i.test(Object.keys(p.deps).join(" ") + p.appConfigText) || p.sources.some((s) => /widget/i.test(s.file)), "widgets"],
  [/\b(sync|syncs|synced) (across|between|with)|\bicloud\b|\bcloud (sync|backup)\b/i, (pr) => pr.auth || /icloud/i.test(""), "cloud sync"],
  [/\boffline\b/i, (pr, p) => /async-storage|mmkv|sqlite|watermelondb|realm|NetInfo/i.test(Object.keys(p.deps).join(" ")), "offline use"],
  [/\b(free trial|subscription|subscribe|premium|pro version)\b/i, (pr) => pr.iap, "paid plans"],
  [/\bdark mode\b/i, (pr, p) => /userInterfaceStyle["']?\s*:\s*["']automatic|useColorScheme|Appearance\./.test(p.appConfigText + p.sources.map((s) => s.text).join("\n").slice(0, 2_000_000)), "dark mode"],
];

export function loadListing(root) {
  const out = { source: null, apple: {}, google: {} };
  const eas = read(path.join(root, "store.config.json"));
  if (eas) {
    try {
      const j = JSON.parse(eas);
      const info = j?.apple?.info || {};
      const loc = info["en-US"] || info[Object.keys(info)[0]] || {};
      out.apple = { name: loc.title, subtitle: loc.subtitle, description: loc.description, keywords: Array.isArray(loc.keywords) ? loc.keywords.join(",") : loc.keywords, promo: loc.promoText, whatsNew: loc.releaseNotes };
      out.source = "store.config.json";
    } catch {}
  }
  const fl = path.join(root, "fastlane", "metadata");
  if (fs.existsSync(fl)) {
    // Apple metadata sits in fastlane/metadata/<locale> or fastlane/metadata/ios/<locale>.
    const iosBase = fs.existsSync(path.join(fl, "ios")) ? path.join(fl, "ios") : fl;
    const locs = (() => { try { return fs.readdirSync(iosBase); } catch { return []; } })();
    const loc = locs.includes("en-US") ? "en-US" : locs.find((l) => /^[a-z]{2}(-[A-Z]{2})?$/.test(l));
    if (loc) {
      const d = path.join(iosBase, loc);
      out.apple = { ...out.apple, name: out.apple.name || read(path.join(d, "name.txt")), subtitle: out.apple.subtitle || read(path.join(d, "subtitle.txt")), description: out.apple.description || read(path.join(d, "description.txt")), keywords: out.apple.keywords || read(path.join(d, "keywords.txt")), promo: out.apple.promo || read(path.join(d, "promotional_text.txt")), whatsNew: out.apple.whatsNew || read(path.join(d, "release_notes.txt")) };
      out.source = out.source || path.relative(root, d);
    }
    const ad = path.join(fl, "android");
    const alocs = (() => { try { return fs.readdirSync(ad); } catch { return []; } })();
    const aloc = alocs.includes("en-US") ? "en-US" : alocs[0];
    if (aloc) {
      const d = path.join(ad, aloc);
      out.google = { name: read(path.join(d, "title.txt")), short: read(path.join(d, "short_description.txt")), description: read(path.join(d, "full_description.txt")) };
      out.source = out.source || `fastlane/metadata/android/${aloc}`;
    }
  }
  return out;
}

const has = (o) => o && Object.values(o).some((v) => v);

export function checkListing(listing, p, pr) {
  const issues = [];
  const add = (store, field, guideline, severity, message, fix) => issues.push({ store, field, guideline, severity, message, fix });
  const A = listing.apple || {}, G = listing.google || {};

  if (has(A)) {
    const len = (s) => (s || "").length;
    if (len(A.name) > 30) add("apple", "name", "2.3.7", "fix", `App name is ${len(A.name)} characters; the limit is 30.`, "Shorten the name; move search terms to the keywords field.");
    if (len(A.subtitle) > 30) add("apple", "subtitle", "2.3.7", "fix", `Subtitle is ${len(A.subtitle)} characters; the limit is 30.`, "Shorten the subtitle.");
    if (Buffer.byteLength(A.keywords || "") > 100) add("apple", "keywords", "2.3.7", "fix", `Keywords use ${Buffer.byteLength(A.keywords)} bytes; the limit is 100.`, "Remove repeated words and words already in the name.");
    if (len(A.promo) > 170) add("apple", "promo", "2.3", "fix", `Promotional text is ${len(A.promo)} characters; the limit is 170.`, "Shorten it.");
    if (len(A.description) > 4000) add("apple", "description", "2.3", "fix", `Description is ${len(A.description)} characters; the limit is 4000.`, "Shorten it.");
    for (const [f, v] of Object.entries(A)) {
      if (!v) continue;
      const m = v.match(OTHER_PLATFORMS);
      if (m) add("apple", f, "2.3.10", "fix", `The ${label("apple", f)} mentions "${m[0]}". Apple rejects listings that name other platforms or stores.`, "Remove references to other platforms from the App Store listing.");
      if (PLACEHOLDER.test(v)) add("apple", f, "2.1 / 2.3", "fix", `The ${label("apple", f)} contains placeholder text ("${v.match(PLACEHOLDER)[0]}").`, "Replace it with final text.");
    }
    for (const f of ["name", "subtitle", "keywords"]) {
      const v = (A[f] || "").toLowerCase();
      const brands = BRANDS.filter((b) => new RegExp(`(^|[^a-z])${b.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")}([^a-z]|$)`).test(v));
      if (brands.length) add("apple", f, "2.3.7 / 5.2.1", "fix", `The ${label("apple", f)} uses names other companies own: ${brands.join(", ")}.`, "Remove brand and competitor names unless you have permission. Describe what your app does instead.");
      if (f !== "keywords") {
        const words = [...new Set([...v.matchAll(PROMO_ALL)].map((m) => m[1].trim()))];
        const hard = words.filter((w) => /^(free|#\s?1|no\.\s?1)$|%/.test(w)) .concat(RANK_CLAIMS.test(v) && !words.some((w) => /#/.test(w)) ? [v.match(RANK_CLAIMS)[0]] : []);
        if (hard.length) add("apple", f, "2.3.7", "fix", `The ${label("apple", f)} contains ${hard.map((w) => `"${w}"`).join(", ")}. Apple rejects prices and ranking claims in the name and subtitle.`, "Remove them; say what the app does instead.");
        const soft = words.filter((w) => !hard.includes(w));
        if (soft.length) add("apple", f, "2.3.7", "risk", `The ${label("apple", f)} contains ${soft.map((w) => `"${w}"`).join(", ")}. Promotional words don't belong in the name or subtitle.`, "Keep the name and subtitle descriptive.");
      }
    }
    if (A.keywords) {
      const words = A.keywords.toLowerCase().split(/[,\s]+/).filter(Boolean);
      const dup = words.filter((w, i) => words.indexOf(w) !== i);
      const inName = words.filter((w) => w.length > 2 && (A.name || "").toLowerCase().includes(w));
      if (dup.length) add("apple", "keywords", "2.3.7", "tip", `Repeated keywords: ${[...new Set(dup)].join(", ")}.`, "Each word counts once; use the space for new words.");
      if (inName.length) add("apple", "keywords", "2.3.7", "tip", `Keywords already in the name: ${[...new Set(inName)].join(", ")}.`, "Words in the name are already indexed; replace them.");
    }
    if (/\b(for kids|for children)\b/i.test(`${A.name} ${A.subtitle}`)) add("apple", "name", "2.3.8", "risk", "\"For Kids\" and \"For Children\" are reserved for the Kids category.", "Remove the phrase unless the app is in the Kids category.");
    if (pr.iap && A.description && !/(purchase|subscription|subscribe|premium|pro\b|unlock|in-app)/i.test(A.description)) add("apple", "description", "2.3.2", "risk", "The app sells in-app purchases but the description doesn't say which features need one.", "Say clearly which features or content need a purchase.");
  }

  if (has(G)) {
    const len = (s) => (s || "").length;
    if (len(G.name) > 30) add("google", "title", "Metadata policy", "fix", `Title is ${len(G.name)} characters; the limit is 30.`, "Shorten the title.");
    if (len(G.short) > 80) add("google", "short description", "Metadata policy", "fix", `Short description is ${len(G.short)} characters; the limit is 80.`, "Shorten it.");
    if (len(G.description) > 4000) add("google", "full description", "Metadata policy", "fix", `Full description is ${len(G.description)} characters; the limit is 4000.`, "Shorten it.");
    for (const [f, v] of Object.entries(G)) {
      if (!v) continue;
      if (f !== "description" && (RANK_CLAIMS.test(v) || PROMO.test(v))) add("google", f, "Metadata policy", f === "name" ? "fix" : "risk", `The ${label("google", f)} contains a promotional or ranking word ("${(v.match(RANK_CLAIMS) || v.match(PROMO))[0]}").`, "Google doesn't allow price, ranking or promotional words like free, best, #1 or new in the title or short description.");
      if (f === "name" && (/[A-Z]{5,}/.test(v.replace(/\b[A-Z]{2,4}\b/g, "")) || /\p{Extended_Pictographic}/u.test(v))) add("google", f, "Metadata policy", "fix", `The title uses all caps or emoji.`, "Use normal capitalisation and no emoji, unless all caps is part of your brand name.");
      if (PLACEHOLDER.test(v)) add("google", f, "Metadata policy", "fix", `The ${label("google", f)} contains placeholder text.`, "Replace it with final text.");
      const brands = BRANDS.filter((b) => b !== "android" && b !== "google" && new RegExp(`(^|[^a-z])${b.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")}([^a-z]|$)`).test(v.toLowerCase()));
      if (brands.length && f !== "description") add("google", f, "Impersonation / Intellectual Property", "fix", `The ${label("google", f)} uses names other companies own: ${brands.join(", ")}.`, "Remove them unless you have permission.");
    }
    if (G.description) {
      if (/"[^"]{10,}"\s*[-–—]\s*\w+/.test(G.description) || /\b(\d(\.\d)?\s?stars?|rated \d)\b/i.test(G.description)) add("google", "full description", "Metadata policy", "risk", "The description seems to include user testimonials or ratings.", "Google doesn't allow anonymous testimonials or rating claims in the description. Remove them.");
      const words = G.description.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
      const counts = {}; words.forEach((w) => (counts[w] = (counts[w] || 0) + 1));
      const STOP = new Set("your with that this from have will they them their there what when which about into more than also each other just like only over such then were been being does make made using used your youre wont dont cant every some most many much very".split(" "));
      const stuffed = Object.entries(counts).filter(([w, c]) => !STOP.has(w) && c >= 8 && c / words.length > 0.03).map(([w]) => w);
      if (stuffed.length) add("google", "full description", "Metadata policy (repetitive text)", "risk", `Repeated many times: ${stuffed.join(", ")}.`, "Write for people, not search: remove repeated keywords.");
      if (OTHER_PLATFORMS_GOOGLE.test(G.description)) add("google", "full description", "Metadata policy", "tip", `The description mentions "${G.description.match(OTHER_PLATFORMS_GOOGLE)[0]}".`, "Fine if it's accurate, but most apps remove other-store references.");
    }
  }

  // Claims the code should back up (both stores).
  const text = `${A.name || ""} ${A.subtitle || ""} ${A.description || ""} ${A.promo || ""} ${G.name || ""} ${G.short || ""} ${G.description || ""}`;
  for (const [re, ok, what] of CLAIMS) {
    if (re.test(text) && !ok(pr, p)) add("both", "description", "Apple 2.3.1 / Google Misrepresentation", "risk", `The listing mentions ${what}, but the code doesn't seem to include it.`, "Remove the claim or ship the feature in this version. Reviewers check that described features exist.");
  }
  return issues;
}

export function formatListing(listing, issues) {
  const L = ["# Store listing check"];
  L.push(listing.source ? `Read from ${listing.source}.` : "Checked the text you provided.");
  if (!issues.length) { L.push("", "No problems found in the listing text. Still check screenshots: they must show the app in use (2.3.3) and match this version."); return L.join("\n"); }
  for (const [lvl, head] of [["fix", "## Fix before you submit"], ["risk", "## Check these"], ["tip", "## Tips"]]) {
    const list = issues.filter((i) => i.severity === lvl);
    if (!list.length) continue;
    L.push("", head);
    list.forEach((i) => L.push(`- **${i.store === "apple" ? "App Store" : i.store === "google" ? "Google Play" : "Both stores"} · ${i.field}** (${i.guideline}): ${i.message} ${i.fix}`));
  }
  L.push("", "Screenshots and previews can't be read here: they must show the real app in use, without other platforms' devices or names.");
  return L.join("\n");
}

// The listing from project files, or text the developer pasted earlier (.preflight/listing.json).
export function listingFor(root) {
  // A listing synced from App Store Connect / Play Console is the real one, so it comes first.
  try {
    const snap = JSON.parse(fs.readFileSync(path.join(root, ".preflight", "store-snapshot.json"), "utf8"));
    const a = snap.apple?.found ? snap.apple.listing || {} : null;
    const g = snap.google?.found ? snap.google.listing || {} : null;
    if (a || g) return { source: `${[a && "App Store Connect", g && "Google Play Console"].filter(Boolean).join(" and ")} (synced ${String(snap.synced || "").slice(0, 10)})`, apple: a ? { name: a.name, subtitle: a.subtitle, description: a.description, keywords: a.keywords, promo: a.promo, whatsNew: a.whatsNew } : {}, google: g ? { name: g.name, short: g.short, description: g.description } : {} };
  } catch {}
  const fromFiles = loadListing(root);
  if (fromFiles.source) return fromFiles;
  try { const saved = JSON.parse(fs.readFileSync(path.join(root, ".preflight", "listing.json"), "utf8")); return { source: ".preflight/listing.json (pasted earlier)", ...saved }; } catch { return null; }
}

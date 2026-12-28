// Every App Store guideline section and Google Play policy area, with how PreflightPass covers it:
//   code     – the scan's rules (file:line evidence)
//   listing  – store listing text checks
//   ask      – a short question for things code can't show; the answer is saved per app
//   judge    – a judgement the developer's AI makes in mock_review, with evidence
//   console  – a setting in App Store Connect / Play Console to confirm
// Section numbers and wording are paraphrased from Apple's App Review Guidelines and the
// Google Play Developer Program Policy, checked on the date below.
import fs from "node:fs";
import path from "node:path";
import { ensurePreflightDir } from "./util.js";
import { hasDep } from "./project.js";

export const CATALOG_VERIFIED = "2026-12-15";

// ---------- questions ----------
// risky(answer) → true means the answer needs action. Answers are "yes", "no" or an option value.
export const QUESTIONS = [
  { id: "category", text: "Is the app any of these: VPN, device management (MDM), emulator or mini-app/game store, remote desktop, web browser, keyboard or Safari extension, call or SMS blocker, news, government service? Answer with the type, or \"none\".", options: ["none", "vpn", "mdm", "emulator", "remote-desktop", "browser", "keyboard", "call-blocker", "news", "government"], risky: (a) => a !== "none", severity: "risk", fix: "These categories have extra rules (for example VPN and MDM apps must be published by an organization). PreflightPass lists them in the report under the matching guideline." },
  { id: "kids", text: "Is the app made for children under 13, or would children be a main audience?", risky: (a) => a === "yes", severity: "risk", fix: "Kids apps can't include third-party ads or analytics, need a parental gate before links and purchases, and must follow COPPA/GDPR. On Google Play, Families policy applies: only certified ad SDKs." },
  { id: "mature", text: "Does the app show or let people create violence, sexual content, gambling themes, drugs or alcohol, or crude humour?", risky: (a) => a === "yes", severity: "risk", fix: "Answer the age rating (Apple) and content rating (Google) questionnaires accordingly, keep store screenshots suitable for all ages (Apple 2.3.8), and make sure nothing crosses into content Apple rejects (1.1)." },
  { id: "medical", text: "Does the app give medical advice, measure health (heart rate, blood oxygen, etc.), calculate drug doses, or diagnose anything?", risky: (a) => a === "yes", severity: "risk", fix: "Explain how measurements are made and how accurate they are, tell people to consult a doctor, and for dose calculators use an approved source. Google Play needs the Health apps declaration." },
  { id: "money", text: "Does the app offer loans, trading, investing, crypto, payments between people, real-money gambling, sweepstakes or contests?", options: ["none", "loans", "trading", "crypto", "payments", "gambling", "sweepstakes"], risky: (a) => a !== "none", severity: "fix", fix: "Regulated finance and gambling apps must be published by an organization (not an individual) with the right licences. Personal loans above 36% APR or due in 60 days or less are rejected by Apple; Google needs the Financial features declaration. Sweepstakes need official rules in the app saying Apple/Google aren't sponsors." },
  { id: "ip", text: "Does the app or its listing use any brand, character, logo, music, images, fonts or data that you didn't create or license?", risky: (a) => a === "yes", severity: "fix", fix: "Get written permission or replace them. Apple 5.2 and Google's Intellectual Property and Impersonation policies are enforced on both the app and the listing." },
  { id: "copycat", text: "Is the app's name, icon or look based on another company's app, or could it be mistaken for one?", risky: (a) => a === "yes", severity: "fix", fix: "Make the name, icon and design clearly your own. Apple 4.1 and Google's Impersonation policy reject look-alikes." },
  { id: "template", text: "Was the app built from a template, starter kit or app generator that other people also publish from?", risky: (a) => a === "yes", severity: "risk", fix: "Change the onboarding, first screen, icon and screenshots so the app doesn't look like other apps from the same template, and put your unique feature in the first minute (Apple 4.2.6 and 4.3)." },
  { id: "similar", text: "Do you, on this account or another, have other apps that do nearly the same thing?", risky: (a) => a === "yes", severity: "fix", fix: "Combine them into one app with options inside (Apple 4.3(a)); Google treats repeated near-identical apps as spam." },
  { id: "support", text: "Do the app and the store listing both have a working support link or email?", risky: (a) => a === "no", severity: "fix", fix: "Add a support URL in App Store Connect and Play Console, and a contact option in the app's settings (Apple 1.5, Google contact details)." },
  { id: "privacyUrl", text: "Is your privacy policy published at a public web page (not a PDF or a doc that needs a login), and does it name every SDK and AI provider that receives data?", risky: (a) => a === "no", severity: "fix", fix: "Publish it on your website, list what you collect and who receives it, and how to delete data. Link it in both consoles and inside the app." },
  { id: "ratings", text: "Does the app ask for ratings or reviews in any way other than the system review prompt (for example rewards for reviews, or a custom 5-star screen)?", risky: (a) => a === "yes", severity: "fix", fix: "Use only the system prompt (expo-store-review). Rewarding or filtering reviews breaks Apple 5.6.3/1.1.7 and Google's ratings policy." },
  { id: "pushMarketing", appliesTo: (pr, p) => hasDep(p, "expo-notifications", "@react-native-firebase/messaging", "react-native-onesignal", "onesignal-expo-plugin").length > 0, text: "Do you send promotional or marketing notifications?", options: ["no", "yes-opt-in", "yes"], risky: (a) => a === "yes", severity: "fix", fix: "Only send marketing notifications after people explicitly opt in, with a way to opt out in the app (Apple 4.5.4)." },
  { id: "recording", appliesTo: (pr, p) => hasDep(p, "expo-camera", "react-native-vision-camera", "expo-audio", "expo-av", "react-native-audio-recorder-player").length > 0, text: "Does the app record other people's audio or video, or the screen?", risky: (a) => a === "yes", severity: "risk", fix: "Ask for explicit consent and show a clear visual or audio indicator while recording (Apple 2.5.14)." },
  { id: "aiContent", appliesTo: (pr) => pr.ai, text: "Can people create AI images, text or audio that other people can see or that could be offensive?", risky: (a) => a === "yes", severity: "fix", fix: "Add filters for prompts and results, a way to report offensive AI output, and blocking. Google's AI-generated content policy and Apple 1.2 apply." },
  { id: "remoteCode", text: "Does the app download and run code that changes its features without a store update (other than bug-fix updates the stores allow, like EAS Update or Shorebird)?", risky: (a) => a === "yes", severity: "fix", fix: "Ship feature changes through the store. Apple 2.5.2 and Google's Device and Network Abuse policy forbid downloading code that changes the app's purpose." },
  { id: "beta", text: "Is anything in the app or listing called beta, preview, demo, trial version or \"coming soon\"?", risky: (a) => a === "yes", severity: "fix", fix: "Remove it. Betas belong in TestFlight or testing tracks (Apple 2.2)." },
  // Console checks
  { id: "appleConsole", store: "apple", text: "In App Store Connect: are the age rating, App Privacy answers, category, support URL and privacy policy URL all filled in for this version?", risky: (a) => a === "no", severity: "fix", fix: "Complete them before submitting; run privacy_forms for the App Privacy answers." },
  { id: "appleIap", store: "apple", appliesTo: (pr) => pr.iap, text: "Are your in-app purchases set to Ready to Submit, attached to this version, with the Paid Apps Agreement active?", risky: (a) => a === "no", severity: "fix", fix: "Attach them on the version page and accept the agreement in Business; missing products cause 2.1(b) rejections." },
  { id: "appleDemo", store: "apple", appliesTo: (pr) => pr.auth, text: "Have you put a working demo account (with data, no 2FA) in App Review Information?", risky: (a) => a === "no", severity: "fix", fix: "Create one and add it; run review_packet for the notes." },
  { id: "playConsole", store: "google", text: "In Play Console: are the content rating, target audience, Data safety, ads declaration, app access and privacy policy sections all complete?", risky: (a) => a === "no", severity: "fix", fix: "Finish every App content section; run privacy_forms for Data safety." },
  { id: "playTesting", store: "google", text: "Is your Play developer account a personal account created after 13 November 2023?", options: ["no", "yes-done", "yes"], risky: (a) => a === "yes", severity: "fix", fix: "Run a closed test with at least 12 testers opted in for 14 days in a row before applying for production. Answer \"yes-done\" once that's complete." },
];

// ---------- catalog ----------
const A = (id, title, how, extra = {}) => ({ store: "apple", id, title, how, ...extra });
const G = (id, title, how, extra = {}) => ({ store: "google", id, title, how, ...extra });
const code = (...rules) => ({ type: "code", rules });
const ask = (q) => ({ type: "ask", q });
const listing = (re) => ({ type: "listing", re });
const judge = (note) => ({ type: "judge", note });
const askIf = (q, values) => ({ type: "askIf", q, values }); // applies only when that answer is one of values

const cat = (pr, p, answers) => answers.category || "none";

export const CATALOG = [
  // ===== Apple 1 Safety =====
  A("1.1", "Objectionable content", [ask("mature"), judge("Nothing offensive, hateful, violent, sexual or defamatory in the app or listing.")]),
  A("1.2", "User-generated content", [code("ugc-moderation"), ask("aiContent")], { applies: (pr) => pr.ugc.likely || pr.ai }),
  A("1.3", "Kids category", [askIf("kids", ["yes"]), { type: "kidsAds" }], { applies: (pr, p, a) => a.kids !== "no" }),
  A("1.4", "Physical harm (medical, dosage, substances, risky activities)", [ask("medical"), judge("No encouragement of dangerous activities or substance use.")]),
  A("1.5", "Developer information", [ask("support")]),
  A("1.6", "Data security", [code("exposed-secrets", "ios-ats")]),
  A("1.7", "Reporting criminal activity", [judge("Crime-reporting features must involve local law enforcement.")], { applies: () => false }),
  // ===== Apple 2 Performance =====
  A("2.1", "App completeness", [code("dev-urls", "hardcoded-unlock", "placeholder-content", "review-demo-account", "paywall-no-exit"), ask("appleDemo"), ask("appleIap")]),
  A("2.2", "Beta testing", [ask("beta")]),
  A("2.3", "Accurate metadata (name, keywords, screenshots, description)", [code("app-name"), listing(/^(2\.3|Apple 2\.3)/)]),
  A("2.3.10", "No other platforms in the listing", [listing(/2\.3\.10/)]),
  A("2.4", "Hardware compatibility (iPad, power use, no restarts)", [code("ipad-review"), judge("No background mining or heavy battery use; no required restarts or unrelated settings changes.")]),
  A("2.5.1-2.5.6", "Software requirements (public APIs, self-contained, background modes, IPv6, WebKit)", [ask("remoteCode"), judge("Background modes only for their intended purpose; works on IPv6 networks.")]),
  A("2.5.11-2.5.19", "Special features (SiriKit, call blocking, Face ID, recording, Files, widgets, Matter, ads, hidden features)", [ask("recording"), judge("No hidden or undocumented features; widgets and App Clips without ads.")]),
  // ===== Apple 3 Business =====
  A("3.1.1", "In-app purchase", [code("external-payments", "hardcoded-unlock", "restore-purchases")], { applies: (pr) => pr.iap || true }),
  A("3.1.2", "Subscriptions", [code("subscription-disclosures", "paywall-price")], { applies: (pr) => pr.subscriptions }),
  A("3.1.3", "Other purchase methods (reader, multiplatform, person-to-person, physical goods)", [judge("Physical goods and one-to-one live services may use other payments; digital content may not.")], { applies: (pr, p) => hasDep(p, "@stripe/stripe-react-native", "react-native-razorpay", "react-native-paypal").length > 0 }),
  A("3.1.5", "Cryptocurrencies", [code("crypto-regulated"), askIf("money", ["crypto", "trading"])], { applies: (pr, p, a) => pr.crypto || ["crypto", "trading"].includes(a.money) }),
  A("3.2", "Other business model issues (loans, forced actions, ad-heavy)", [askIf("money", ["loans", "trading", "payments", "gambling", "sweepstakes"]), ask("ratings")]),
  // ===== Apple 4 Design =====
  A("4.1", "Copycats", [ask("copycat"), listing(/5\.2\.1/)]),
  A("4.2", "Minimum functionality", [code("web-wrapper"), ask("template"), judge("More than a repackaged website; lasting value.")]),
  A("4.3", "Spam", [ask("similar"), ask("template"), judge("Would the first minute look like many similar apps? Is the unique feature visible early?")]),
  A("4.4", "Extensions (keyboard, Safari)", [askIf("category", ["keyboard"])], { applies: (pr, p, a) => cat(pr, p, a) === "keyboard" }),
  A("4.5", "Apple services (push notifications, Game Center, Apple Music)", [ask("pushMarketing")]),
  A("4.7", "Mini apps, games and emulators", [askIf("category", ["emulator"])], { applies: (pr, p, a) => cat(pr, p, a) === "emulator" }),
  A("4.8", "Login services", [code("sign-in-with-apple")], { applies: (pr) => pr.thirdPartyLogin.length > 0 }),
  A("4.9", "Apple Pay", [judge("Show all purchase and recurring payment terms before the sale.")], { applies: (pr, p) => hasDep(p, "@stripe/stripe-react-native", "react-native-payments", "expo-apple-pay").length > 0 }),
  A("4.10", "Monetizing built-in capabilities", [judge("Don't charge for built-in phone features such as push, camera or iCloud.")]),
  // ===== Apple 5 Legal =====
  A("5.1.1", "Data collection (privacy policy, consent, permissions, account deletion, sign-in)", [code("ios-purpose-strings", "privacy-policy-link", "account-deletion", "permission-timing", "permission-denied-path", "login-first", "privacy-manifest"), ask("privacyUrl"), ask("appleConsole")]),
  A("5.1.2", "Data use and sharing (tracking, AI providers)", [code("tracking-att", "ai-data-consent")]),
  A("5.1.3", "Health and health research", [code("health-data"), askIf("medical", ["yes"])], { applies: (pr, p, a) => pr.health || a.medical === "yes" }),
  A("5.1.4", "Kids privacy", [askIf("kids", ["yes"])], { applies: (pr, p, a) => a.kids !== "no" }),
  A("5.1.5", "Location services", [code("location-always", "ios-purpose-strings")], { applies: (pr) => pr.location }),
  A("5.2", "Intellectual property", [ask("ip"), listing(/5\.2/)]),
  A("5.3", "Gaming, gambling and lotteries", [askIf("money", ["gambling", "sweepstakes"])], { applies: (pr, p, a) => ["gambling", "sweepstakes"].includes(a.money) || a.money === undefined }),
  A("5.4", "VPN apps", [askIf("category", ["vpn"])], { applies: (pr, p, a) => cat(pr, p, a) === "vpn" }),
  A("5.5", "Mobile device management", [askIf("category", ["mdm"])], { applies: (pr, p, a) => cat(pr, p, a) === "mdm" }),
  A("5.6", "Developer code of conduct (reviews, identity, discovery fraud)", [ask("ratings"), judge("No fake reviews, chart manipulation or misleading developer details.")]),

  // ===== Google Play =====
  G("Technical", "Target API level, 16 KB page size and code optimization", [code("android-target-sdk", "android-16kb", "android-r8-off")]),
  G("Testing", "Closed testing before production (new personal accounts)", [ask("playTesting")]),
  G("Restricted content", "Inappropriate content, dangerous products, illegal activities", [ask("mature"), judge("No sexual content, hate, violence or dangerous products beyond the content rating.")]),
  G("Child safety", "Child endangerment and Families", [askIf("kids", ["yes"]), { type: "kidsAds" }], { applies: (pr, p, a) => a.kids !== "no" }),
  G("Financial services", "Loans, trading, crypto, real-money gambling", [askIf("money", ["loans", "trading", "crypto", "payments", "gambling", "sweepstakes"]), code("crypto-regulated")], { applies: (pr, p, a) => pr.crypto || (a.money && a.money !== "none") || a.money === undefined }),
  G("Health", "Health apps and medical functionality", [askIf("medical", ["yes"]), code("health-data")], { applies: (pr, p, a) => pr.health || a.medical !== "no" }),
  G("UGC & AI content", "User-generated and AI-generated content", [code("ugc-moderation"), ask("aiContent")], { applies: (pr) => pr.ugc.likely || pr.ai }),
  G("Impersonation & IP", "Impersonation and intellectual property", [ask("copycat"), ask("ip"), listing(/Impersonation/)]),
  G("User Data", "Privacy policy, Data safety, account deletion", [code("privacy-policy-link", "account-deletion", "data-safety-sdks", "ai-data-consent"), ask("privacyUrl"), ask("playConsole")]),
  G("Permissions", "Sensitive permissions and APIs", [code("android-sensitive-permissions", "android-contacts", "location-always", "permission-timing", "permission-denied-path")]),
  G("Device & network abuse", "Code downloads, interference with other apps", [ask("remoteCode")]),
  G("Deceptive behavior", "Misrepresentation and hidden features", [listing(/Misrepresentation/), judge("The app does what the listing says; no hidden features.")]),
  G("Payments", "Google Play Billing for digital goods", [code("external-payments", "hardcoded-unlock")], { applies: (pr) => pr.iap || true }),
  G("Subscriptions", "Clear subscription terms", [code("subscription-disclosures", "paywall-price")], { applies: (pr) => pr.subscriptions }),
  G("Ads", "Ads policy and advertising ID", [code("android-ad-id", "data-safety-sdks")], { applies: (pr) => pr.ads }),
  G("Store listing", "Metadata, ratings and reviews", [listing(/Metadata/), ask("ratings")]),
  G("Spam & functionality", "Minimum functionality and repetitive apps", [code("web-wrapper"), ask("similar"), ask("template")]),
  G("Special apps", "VPN, news, government and other declared app types", [askIf("category", ["vpn", "news", "government", "browser", "call-blocker"])], { applies: (pr, p, a) => ["vpn", "news", "government", "browser", "call-blocker"].includes(cat(pr, p, a)) }),
];

// ---------- answers ----------
const answersFile = (root) => path.join(root, ".preflight", "answers.json");
export function readAnswers(root) { try { return JSON.parse(fs.readFileSync(answersFile(root), "utf8")); } catch { return {}; } }
export function saveAnswers(root, add) {
  const all = { ...readAnswers(root), ...add };
  ensurePreflightDir(path.dirname(answersFile(root)));
  fs.writeFileSync(answersFile(root), JSON.stringify(all, null, 2));
  return all;
}

// ---------- evaluate ----------
const RANK = { fix: 4, risk: 3, ask: 2, judge: 1, pass: 0 };

export function evaluate(res, listingIssues, answers, why = {}) {
  const { project: p, profile: pr, findings, ignored } = res;
  const notRun = new Set(res.notRun || []);
  const bucket = (f) => (f.watched && f.severity !== "info") || (f.severity === "blocker" && f.confidence !== "low") ? "fix" : f.severity === "info" ? "pass" : "risk";
  const qById = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
  const stores = new Set([pr.ios && "apple", pr.android && "google"].filter(Boolean));
  const rows = [];
  const needed = new Set();

  for (const g of CATALOG) {
    if (!stores.has(g.store)) continue;
    if (g.applies && !g.applies(pr, p, answers)) { rows.push({ ...g, status: "na", reasons: ["Doesn't apply to this app"] }); continue; }
    let status = "pass"; const notes = [];
    const raise = (s, r) => { if (RANK[s] > RANK[status]) status = s; if (r) notes.push({ s, r }); };
    for (const h of g.how) {
      if (h.type === "code") {
        const fs_ = findings.filter((f) => h.rules.includes(f.rule) && (f.platform === "both" || f.platform === (g.store === "apple" ? "ios" : "android")));
        for (const f of fs_) { const b = bucket(f); if (b !== "pass") raise(b, `${f.title} (${f.rule})`); }
        const ran = h.rules.filter((id) => !notRun.has(id)), unchecked = h.rules.filter((id) => notRun.has(id));
        if (unchecked.length) raise("judge", `Not checked by code for ${p.framework === "flutter" ? "Flutter" : "native"} apps: ${unchecked.join(", ")}. Check on a device`);
        if (ran.length && !fs_.some((f) => bucket(f) !== "pass")) notes.push({ s: "pass", r: `Code checks passed: ${ran.join(", ")}` });
      } else if (h.type === "listing") {
        const li = listingIssues === null ? null : listingIssues.filter((i) => (i.store === g.store || i.store === "both") && h.re.test(i.guideline));
        if (li === null) { raise("ask", "Store listing not checked yet: run check_listing"); }
        else for (const i of li) raise(i.severity === "tip" ? "pass" : i.severity, `Listing: ${i.message}`);
      } else if (h.type === "ask" || h.type === "askIf") {
        const q = qById[h.q];
        if (!q || (q.store && q.store !== g.store) || (q.appliesTo && !q.appliesTo(pr, p))) continue;
        const a = answers[h.q];
        if (a === undefined) { needed.add(h.q); raise("ask", `Answer needed: ${h.q}`); continue; }
        if (h.type === "askIf" && !h.values.includes(a)) continue;
        if (why[h.q]) { if (q.risky(a)) raise(q.severity, `${why[h.q]} ${q.fix}`); else notes.push({ s: "pass", r: why[h.q] }); continue; }
        if (q.risky(a)) raise(q.severity, `You answered "${a}" to ${h.q}: ${q.fix}`);
        else notes.push({ s: "pass", r: `You answered "${a}" to ${h.q}` });
      } else if (h.type === "kidsAds") {
        if (answers.kids === "yes" && (pr.ads || pr.tracking.length)) raise("fix", `Made for kids but uses ad or analytics SDKs (${[...new Set(pr.tracking)].join(", ") || "ads"}). ${g.store === "apple" ? "Kids category apps can't include third-party ads or analytics." : "Families apps may only use Families-certified ad SDKs, configured for children."}`);
      } else if (h.type === "judge") {
        raise("judge", h.note);
      }
    }
    notes.sort((x, y) => RANK[y.s] - RANK[x.s]);
    rows.push({ ...g, status, reasons: notes.map((n) => n.r), actions: notes.filter((n) => n.s === "fix" || n.s === "risk").map((n) => n.r) });
  }
  const questions = QUESTIONS.filter((q) => needed.has(q.id));
  return { rows, questions };
}

const ICON = { fix: "❌ Fix", risk: "⚠️ Risk", ask: "❓ Answer", judge: "🧠 AI review", pass: "✅ Pass", na: "— N/A" };

export function formatReadiness(res, listingIssues, answers, why = {}, synced = null, hints = {}, { full = true } = {}) {
  const { rows, questions } = evaluate(res, listingIssues, answers, why);
  const L = ["# PreflightPass readiness report", `Every guideline section, checked by code, your store listing, your answers or AI review (catalog checked ${CATALOG_VERIFIED}).`];
  L.push(synced ? `Store settings synced from ${synced}.` : "Store settings not synced: connect_stores + sync_stores can read your listing and console settings instead of asking. Setup guide: https://preflightpass.dev/guides/connect-app-store-connect-and-google-play", "");
  for (const store of ["apple", "google"]) {
    const mine = rows.filter((r) => r.store === store);
    if (!mine.length) continue;
    const applicable = mine.filter((r) => r.status !== "na");
    const done = applicable.filter((r) => r.status === "pass").length;
    const fix = applicable.filter((r) => r.status === "fix").length;
    L.push(`## ${store === "apple" ? "App Store" : "Google Play"}: ${done} of ${applicable.length} areas clear${fix ? ` · ${fix} to fix` : ""}`);
    if (!full) { L.push(""); continue; }
    L.push("| Guideline | Status | Why |", "| --- | --- | --- |");
    for (const r of mine) L.push(`| ${store === "apple" ? r.id + " " : ""}${r.title} | ${ICON[r.status]} | ${(r.reasons[0] || "").replace(/\|/g, "/").slice(0, 160)}${r.reasons.length > 1 ? ` (+${r.reasons.length - 1})` : ""} |`);
    L.push("");
  }
  if (!full) { L.push(`The full report shows every area with the reason and what to do, and the ${questions.length} question${questions.length === 1 ? "" : "s"} code can't answer.`); return L.join("\n"); }
  if (questions.length) {
    L.push(`## ${questions.length} question${questions.length > 1 ? "s" : ""} to answer`);
    L.push("Ask the developer these, then save the answers with answer_questions (use the id). Don't guess the answers.");
    questions.forEach((q) => L.push(`- **${q.id}**: ${q.text}${q.options ? ` (options: ${q.options.join(", ")})` : " (yes / no)"}${hints[q.id] ? `\n  From your store: ${hints[q.id]}` : ""}`));
    L.push("");
  }
  const fixes = rows.filter((r) => r.status === "fix" || r.status === "risk");
  if (fixes.length) {
    L.push("## What to do");
    fixes.forEach((r) => L.push(`- ${r.store === "apple" ? "Apple " + r.id : "Google Play · " + r.title}: ${r.actions.slice(0, 3).join(" · ")}`));
    L.push("");
  }
  L.push("🧠 rows are judged by your AI agent: run mock_review for those. Code findings have full detail in scan_project.");
  return L.join("\n");
}

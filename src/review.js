// Mock review: gathers every fact a reviewer would look at, with file:line evidence,
// and hands it to the developer's own AI agent with a reviewer's rubric.
// The facts are collected by plain code (repeatable); the judgement is made by the agent,
// which can open the files to confirm. Nothing leaves the machine.
import fs from "node:fs";
import path from "node:path";
import { describeProfile } from "./profile.js";
import { appMap, nativeFacts, RULES_VERSION } from "./rules.js";
import { privacyForms } from "./privacy.js";
import { listingFor, checkListing } from "./listing.js";
import { readAnswers, QUESTIONS } from "./guidelines.js";

const APPLE_AREAS = [
  ["2.1 App Completeness", "Crashes, broken flows, placeholder content, a demo account that works with data in it, purchases the reviewer can find. Look at the launch path, empty states and anything reached only after login."],
  ["2.3 Accurate Metadata", "Only judge what the code shows: app name, features the listing would claim. Say what to check in App Store Connect."],
  ["3.1.1 / 3.1.2 Payments", "Digital unlocks must use in-app purchase; outside payment links only on the US storefront. Paywall shows each plan's price and period, Terms (EULA) and Privacy links, Restore Purchases; trial not louder than the price."],
  ["4.2 Minimum Functionality", "More than a website: native core flows, lasting value. WebView share of screens."],
  ["4.3 Spam", "Would the first minute look like hundreds of similar apps? Is the unique feature visible early? This is a judgement: give your reasons."],
  ["4.8 Login Services", "Third-party login as the main sign-in needs an equivalent private option such as Sign in with Apple, unless an exception applies."],
  ["5.1.1 Data and permissions", "Purpose strings specific; access asked when the feature is used; the app works if declined; account deletion in the app; privacy policy in the app; no account required for features that don't need one."],
  ["5.1.2 Data use and sharing", "Tracking needs App Tracking Transparency first; personal data sent to a third-party AI needs disclosure and permission first."],
  ["1.2 User-generated content", "Posts, chat or shared AI content need filtering, reporting, blocking and published contact details."],
];
const GOOGLE_AREAS = [
  ["Target API and 16 KB", "Target API 36 for new apps and updates; native libraries 16 KB aligned (updates blocked from 1 Feb 2027 if not)."],
  ["Data safety", "Every SDK's collection declared; matches the privacy policy; advertising ID declaration matches use."],
  ["Permissions", "Sensitive permissions (background location, SMS, all files, exact alarms, photo/video) need a core use and a declaration; prominent disclosure before background location."],
  ["Account deletion", "In the app and through a web link in Play Console."],
  ["User-generated content", "Moderation, reporting and blocking for posts and chat."],
  ["App access", "Login-gated apps need working credentials in App access; paywalls must be passable."],
  ["Testing (new personal accounts)", "12 testers opted in for 14 continuous days before applying for production. Can't be seen in code: remind only."],
];

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } }

export function mockReview(res, { store = "apple" } = {}) {
  const { project: p, profile: pr, findings } = res;
  const m = appMap(p);
  const forms = privacyForms(p, pr);
  const cases = readJson(path.join(p.root, ".preflight", "cases.json")) || [];
  const L = [];
  const stores = store === "both" ? ["apple", "google"] : [store];

  L.push(`# Mock ${stores.map((s) => (s === "apple" ? "App Store" : "Google Play")).join(" + ")} review: reviewer's brief`);
  L.push(`${describeProfile(pr, p)}`);
  L.push(`Facts gathered on this machine by code (rules dated ${RULES_VERSION}). File paths are relative to ${p.root}.`);
  L.push("");

  const nativeish = p.framework === "flutter" || p.framework === "native";
  if (nativeish) {
    // The screen map reads React Native code; for Flutter and native apps give the agent real starting points instead.
    const nf = nativeFacts(p);
    const kind = p.framework === "flutter" ? "Flutter" : "native";
    L.push("## 1. Screens");
    L.push(`The screen map reads React Native code only, so for this ${kind} app open the screens from where the app starts.`);
    L.push(nf.entries.length ? `App starts in: ${nf.entries.join(", ")}` : "Entry file not found: look for main() in lib/main.dart, @main in Swift, or the LAUNCHER activity in AndroidManifest.xml.");
    L.push("");
    L.push("## 2. The reviewer's first minute");
    L.push("Not traced by code for this app. From the entry file, find the first screen, whether it asks people to sign in, and whether there's a guest or skip option.");
    L.push(`Account deletion code: ${m.accountDeletion || "not found"}`);
    L.push("");
    L.push("## 3. Permission requests");
    if (!nf.permissions.length) L.push("No permission requests found in the code.");
    else {
      L.push("When each is asked and how \"Don't Allow\" is handled isn't checked by code here: open each place and check.");
      nf.permissions.forEach((x) => L.push(`- ${x.what}: ${x.file}:${x.line}`));
    }
    L.push("");
  } else {
  L.push("## 1. Screens");
  L.push(`Navigation: ${m.router}${m.base ? ` in ${m.base}` : ""} · ${m.screens.length} screens`);
  m.screens.slice(0, 40).forEach((s) => L.push(`- ${s.route}${s.roles.length ? ` [${s.roles.join(", ")}]` : ""} → ${s.file}`));
  if (m.screens.length > 40) L.push(`- …and ${m.screens.length - 40} more`);
  L.push("");

  L.push("## 2. The reviewer's first minute");
  if (m.launch.steps.length) m.launch.steps.forEach((s, i) => L.push(`${i + 1}. ${s.step}${s.file ? ` (${s.file})` : ""}`));
  else L.push("Launch path not detected from the code. Open the root component and trace it.");
  L.push(`Login wall: ${m.launch.loginWall ? "yes" : "no"} · guest or skip option: ${m.launch.guest ? "yes" : "no"} · account deletion code: ${m.accountDeletion || "not found"}`);
  L.push("");

  L.push("## 3. Permission requests");
  if (!m.permissions.length) L.push("None found in JS/TS code.");
  else {
    L.push("| What | When it's asked | Handles \"Don't Allow\" | Where |", "| --- | --- | --- | --- |");
    m.permissions.forEach((x) => L.push(`| ${x.what} | ${x.timing} | ${x.handlesDenial ? "yes" : "not seen"} | ${x.file}:${x.line} |`));
  }
  L.push("");
  }

  L.push("## 4. Paywalls");
  if (!m.paywalls.length) L.push(pr.iap ? "Purchase library installed but no paywall screen found." : "No paywall.");
  m.paywalls.filter((w) => w.ui).forEach((w) => L.push(`- ${w.file}: ${w.hosted ? "hosted paywall (content set in the provider's dashboard)" : ["price", "period", "terms", "privacy", "restore", "close"].map((k) => `${k} ${w[k] ? "✓" : "✗"}`).join(" · ")}${w.trial ? " · promotes a trial" : ""}`));
  L.push("");

  L.push("## 5. Data leaving the device");
  L.push(`Tracking SDKs: ${forms.tracking ? "yes" : "no"} · AI features: ${pr.ai ? "yes" : "no"} · user content: ${pr.ugc.likely ? "yes" : "no"}`);
  L.push(`Apple data types: ${forms.apple.map((a) => a.type).join(", ") || "none found"}`);
  L.push(`Google data types: ${forms.google.map((g) => g.type).join(", ") || "none found"}`);
  L.push("");

  L.push("## 6. Code checks already run");
  const plats = new Set(["both", ...stores.map((s) => (s === "apple" ? "ios" : "android"))]);
  const mine = findings.filter((f) => plats.has(f.platform));
  if (!mine.length) L.push("No findings.");
  mine.slice(0, 25).forEach((f) => L.push(`- [${f.severity}/${f.confidence}] ${f.title} (${f.rule}, ${f.guideline})${f.evidence?.[0]?.file ? ` · ${f.evidence[0].file}${f.evidence[0].line ? ":" + f.evidence[0].line : ""}` : ""}`));
  L.push("");

  const listing = listingFor(p.root);
  const answers = readAnswers(p.root);
  L.push("## 7. Store listing and the developer's answers");
  if (listing) {
    const li = checkListing(listing, p, pr);
    L.push(`Listing (${listing.source || "pasted"}): ${[listing.apple?.name, listing.apple?.subtitle].filter(Boolean).join(" — ") || listing.google?.name || "no name"}`);
    if (listing.apple?.description || listing.google?.description) L.push(`Description starts: "${(listing.apple?.description || listing.google?.description).slice(0, 300).replace(/\n/g, " ")}…"`);
    li.filter((i) => i.severity !== "tip").forEach((i) => L.push(`- ${i.guideline}: ${i.message}`));
  } else L.push("No listing yet. Ask the developer for it (or run check_listing) if you need to judge 2.3 metadata or 4.3.");
  const qa = Object.entries(answers);
  if (qa.length) qa.forEach(([k, v]) => L.push(`- ${k}: ${v} (${(QUESTIONS.find((q) => q.id === k)?.text || "").slice(0, 90)}…)`));
  else L.push("No readiness answers saved yet (readiness_report lists the questions).");
  L.push("");

  if (cases.length) {
    L.push("## 8. This app's rejection history");
    cases.forEach((c) => L.push(`- Round ${c.round} (${c.date.slice(0, 10)}): ${(c.ids || []).join(", ") || "unmatched"}`));
    L.push("Treat anything related to these as high risk: the same reviewer team may look again.");
    L.push("");
  }

  L.push("## Your job: review this app as the store reviewer");
  L.push("You are an experienced " + stores.map((s) => (s === "apple" ? "Apple App Review" : "Google Play policy")).join(" and ") + " reviewer. Use the facts above, and open the listed files to confirm before you judge. Don't trust a fact you can verify in seconds; check it.");
  L.push("");
  L.push("For each area below, decide **Pass**, **Risk** or **Reject**, with a confidence from 0 to 100%, one line of reasoning and the file:line evidence. If the code can't show it (store listing, screenshots, server behaviour), say \"can't tell from code\" and what to check on a device or in the console. Never invent evidence.");
  for (const s of stores) {
    L.push("", s === "apple" ? "### App Store areas" : "### Google Play areas");
    (s === "apple" ? APPLE_AREAS : GOOGLE_AREAS).forEach(([a, d]) => L.push(`- **${a}**: ${d}`));
  }
  L.push("");
  L.push("Then answer in this order:");
  L.push("1. **Verdict**: Approve, or Reject with the guideline you'd cite first, and an overall chance of approval as a percentage.");
  L.push("2. **Table** of the areas: area · decision · confidence · reason · evidence.");
  L.push("3. **Fix first**: the three changes that raise the chance of approval most, each with the exact file to change.");
  L.push("4. **Review notes**: a short draft for App Review Information / App access that answers what this reviewer would ask.");
  L.push("Offer to make the fixes, then run verify_fix for each rule id to prove they're done.");
  return L.join("\n");
}

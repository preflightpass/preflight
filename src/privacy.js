// Drafts the store privacy paperwork from the code: Apple's App Privacy answers,
// Google Play's Data safety answers, and the iOS privacy manifest (required-reason APIs).
// Everything is read locally. Drafts are a starting point: the developer confirms each line.
import fs from "node:fs";
import path from "node:path";
import { grep, hasDep } from "./project.js";
import { DEPS } from "./profile.js";

// What common SDKs typically collect. Apple and Google types, with purpose.
// Sources: each SDK's own App Store / Data safety guidance. Always confirm against the SDK's docs for your version.
const SDKS = [
  { name: "Firebase / Google Analytics", deps: ["@react-native-firebase/analytics", "expo-firebase-analytics"],
    apple: [["Product Interaction", "Analytics"], ["Device ID", "Analytics"]],
    google: [["App interactions", "Analytics"], ["Device or other IDs", "Analytics"]] },
  { name: "Crash reporting", deps: ["@react-native-firebase/crashlytics", "@sentry/react-native", "sentry-expo", "@bugsnag/react-native", "@bugsnag/expo"],
    apple: [["Crash Data", "App Functionality"], ["Performance Data", "App Functionality"]],
    google: [["Crash logs", "App functionality"], ["Diagnostics", "App functionality"]] },
  { name: "Google AdMob", deps: ["react-native-google-mobile-ads"], tracking: true,
    apple: [["Device ID", "Third-Party Advertising"], ["Advertising Data", "Third-Party Advertising"], ["Product Interaction", "Third-Party Advertising"], ["Coarse Location", "Third-Party Advertising"], ["Crash Data", "Third-Party Advertising"]],
    google: [["Device or other IDs", "Advertising or marketing", "shared"], ["Approximate location", "Advertising or marketing", "shared"], ["App interactions", "Advertising or marketing", "shared"], ["Diagnostics", "Advertising or marketing", "shared"]] },
  { name: "Meta (Facebook) SDK", deps: ["react-native-fbsdk-next"], tracking: true,
    apple: [["Device ID", "Third-Party Advertising"], ["Product Interaction", "Analytics"], ["Advertising Data", "Third-Party Advertising"]],
    google: [["Device or other IDs", "Advertising or marketing", "shared"], ["App interactions", "Analytics", "shared"]] },
  { name: "Attribution (AppsFlyer, Adjust, Branch)", deps: ["react-native-appsflyer", "react-native-adjust", "react-native-branch"], tracking: true,
    apple: [["Device ID", "Developer's Advertising or Marketing"], ["Product Interaction", "Analytics"]],
    google: [["Device or other IDs", "Advertising or marketing", "shared"], ["App interactions", "Analytics"]] },
  { name: "Product analytics (Mixpanel, Amplitude, PostHog, Segment)", deps: ["mixpanel-react-native", "@amplitude/analytics-react-native", "posthog-react-native", "@segment/analytics-react-native"],
    apple: [["Product Interaction", "Analytics"], ["User ID", "Analytics"], ["Device ID", "Analytics"]],
    google: [["App interactions", "Analytics"], ["User IDs", "Analytics"], ["Device or other IDs", "Analytics"]] },
  { name: "RevenueCat / in-app purchases", deps: ["react-native-purchases", "react-native-purchases-ui", "expo-iap", "react-native-iap", "react-native-adapty", "@superwall/react-native-superwall"],
    apple: [["Purchase History", "App Functionality"], ["User ID", "App Functionality"]],
    google: [["Purchase history", "App functionality"], ["User IDs", "App functionality"]] },
  { name: "Push notifications", deps: ["expo-notifications", "@react-native-firebase/messaging", "react-native-onesignal", "onesignal-expo-plugin"],
    apple: [["Device ID", "App Functionality"]],
    google: [["Device or other IDs", "App functionality"]] },
  { name: "Stripe", deps: ["@stripe/stripe-react-native"],
    apple: [["Payment Info", "App Functionality"]],
    google: [["Payment info", "App functionality"]] },
  { name: "Chat SDK", deps: DEPS.chat,
    apple: [["Emails or Text Messages", "App Functionality"], ["Other User Content", "App Functionality"]],
    google: [["Other in-app messages", "App functionality"], ["Other user-generated content", "App functionality"]] },
  { name: "Health data", deps: DEPS.health,
    apple: [["Health", "App Functionality"], ["Fitness", "App Functionality"]],
    google: [["Health info", "App functionality"], ["Fitness info", "App functionality"]] },
  { name: "Contacts", deps: ["expo-contacts", "react-native-contacts"],
    apple: [["Contacts", "App Functionality"]],
    google: [["Contacts", "App functionality"]] },
];

function ownData(p, pr) {
  const rows = [];
  const ev = (re) => grep(p, re, { limit: 1 })[0] || null;
  if (pr.auth || pr.thirdPartyLogin.length) {
    rows.push({ apple: ["Email Address", "App Functionality"], google: ["Email address", "Account management"], why: "Accounts / sign-in", ev: ev(/signIn|signUp|auth\./) });
    rows.push({ apple: ["User ID", "App Functionality"], google: ["User IDs", "Account management"], why: "Accounts / sign-in", ev: null });
    const name = ev(/(full_?name|displayName|firstName|lastName|givenName|FULL_NAME)/);
    if (name) rows.push({ apple: ["Name", "App Functionality"], google: ["Name", "Account management"], why: "Name collected at sign-up or from Sign in with Apple / Google", ev: name });
    const phone = ev(/signInWithOtp\(\{\s*phone|phoneNumber|signInWithPhoneNumber/);
    if (phone) rows.push({ apple: ["Phone Number", "App Functionality"], google: ["Phone number", "Account management"], why: "Phone sign-in", ev: phone });
  }
  if (pr.location) rows.push({ apple: ["Precise Location", "App Functionality"], google: ["Precise location", "App functionality"], why: "Location library (declare only if location leaves the device)", ev: ev(/Location\.|Geolocation\./) });
  const photos = hasDep(p, "expo-image-picker", "expo-camera", "react-native-image-picker", "react-native-vision-camera", "react-native-image-crop-picker");
  const upload = ev(/FormData|\.upload\(|storage\(\)\.ref|\.storage\.from\(|putFile|uploadAsync|multipart/);
  if (photos.length && (upload || pr.ai)) rows.push({ apple: ["Photos or Videos", "App Functionality"], google: ["Photos", "App functionality"], why: pr.ai ? "Photos may be sent to your server or an AI API" : "Photos are uploaded", ev: upload || { file: "package.json", text: photos.join(", ") } });
  if (pr.ai) rows.push({ apple: ["Other User Content", "App Functionality"], google: ["Other user-generated content", "App functionality"], why: "Text or files sent to an AI model", ev: ev(/api\.openai\.com|api\.anthropic\.com|generativelanguage|openai|anthropic|generateContent|chat\.completions/) });
  if (pr.ugc.likely) rows.push({ apple: ["Other User Content", "App Functionality"], google: ["Other user-generated content", "App functionality"], why: "Posts, comments or messages", ev: pr.ugc.code[0] || null });
  const support = ev(/support@|mailto:|Intercom|zendesk|crisp/i);
  if (support) rows.push({ apple: ["Customer Support", "App Functionality"], google: ["Other user-generated content", "App functionality"], why: "Support messages", ev: support });
  return rows;
}

// ---------- iOS required-reason APIs ----------
export const REASON_APIS = [
  ["NSPrivacyAccessedAPICategoryUserDefaults", /\bNSUserDefaults\b|\bUserDefaults\b/, "CA92.1"],
  ["NSPrivacyAccessedAPICategoryFileTimestamp", /creationDate|modificationDate|fileModificationDate|NSFileCreationDate|NSFileModificationDate|contentModificationDateKey|creationDateKey|getattrlist\(|\bfstat\(|\blstat\(/, "C617.1"],
  ["NSPrivacyAccessedAPICategorySystemBootTime", /systemUptime|mach_absolute_time\(/, "35F9.1"],
  ["NSPrivacyAccessedAPICategoryDiskSpace", /volumeAvailableCapacity|NSFileSystemFreeSize|NSFileSystemSize|statfs\(|statvfs\(/, "E174.1"],
  ["NSPrivacyAccessedAPICategoryActiveKeyboards", /activeInputModes/, null],
];

function walkFiles(dir, exts, out, depth = 0) {
  if (depth > 6 || out.length > 600) return;
  let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { if (!["node_modules", "android", "example", "test", "__tests__", "docs"].includes(e.name)) walkFiles(f, exts, out, depth + 1); }
    else if (exts.some((x) => e.name.endsWith(x))) out.push(f);
  }
}

export function manifestCheck(p) {
  const nm = path.join(p.root, "node_modules");
  const declared = new Set();
  const cfg = p.appConfigText || "";
  for (const [cat] of REASON_APIS) if (cfg.includes(cat)) declared.add(cat);
  if (p.privacyManifest) {
    try { const t = fs.readFileSync(path.join(p.root, p.privacyManifest.file), "utf8"); for (const [cat] of REASON_APIS) if (t.includes(cat)) declared.add(cat); } catch {}
  }
  if (!fs.existsSync(nm)) return { checked: false, declared: [...declared], libs: [] };
  const libs = [];
  for (const dep of Object.keys(p.deps)) {
    const dir = path.join(nm, dep);
    if (!fs.existsSync(dir)) continue;
    const files = []; walkFiles(dir, [".m", ".mm", ".swift", ".h", ".xcprivacy", ".podspec"], files);
    const native = files.filter((f) => /\.(m|mm|swift|h)$/.test(f));
    if (!native.length && !files.some((f) => f.endsWith(".podspec"))) continue;
    const hasManifest = files.some((f) => f.endsWith(".xcprivacy"));
    const uses = new Set();
    for (const f of native) {
      let t; try { t = fs.readFileSync(f, "utf8"); } catch { continue; }
      for (const [cat, re] of REASON_APIS) if (re.test(t)) uses.add(cat);
    }
    if (uses.size) libs.push({ dep, hasManifest, uses: [...uses] });
  }
  return { checked: true, declared: [...declared], libs };
}

// Flutter and native apps: required-reason APIs in the app's own Swift and Objective-C code, and which the
// app's PrivacyInfo.xcprivacy declares. Flutter plugins ship their own manifests; Dart code can't call these directly.
export function appCodeReasons(p) {
  // Every manifest in the project counts: the app's, and its extensions' and local packages'.
  const declared = (p.privacyManifests || []).map((f) => { try { return fs.readFileSync(path.join(p.root, f), "utf8"); } catch { return ""; } }).join("\n");
  const files = p.sources.filter((s) => /\.(swift|m)$/.test(s.file) && (p.framework !== "flutter" || s.file.startsWith("ios/")));
  const uses = [];
  // In app code, "creationDate" is often a model's own property: look for the file APIs themselves.
  const appApis = REASON_APIS.map(([cat, re, reason]) => [cat, cat.endsWith("FileTimestamp") ? /attributesOfItem\(|FileAttributeKey\.(creationDate|modificationDate)|\.(creationDateKey|contentModificationDateKey|attributeModificationDateKey)\b|NSFileCreationDate|NSFileModificationDate|getattrlist\(|\bfstat\(|\blstat\(|\bstat\(/ : re, reason]);
  for (const [cat, re, reason] of appApis) {
    const hits = grep(p, re, { files, limit: 2, code: true });
    if (hits.length) uses.push({ cat, reason, hits, declared: declared.includes(cat) });
  }
  return { manifest: p.privacyManifest?.file || p.privacyManifests?.[0] || null, uses };
}

export function privacyForms(p, pr) {
  const sdkRows = [];
  for (const s of SDKS) {
    const found = hasDep(p, ...s.deps);
    if (found.length) sdkRows.push({ ...s, found });
  }
  const own = ownData(p, pr);
  const tracking = sdkRows.some((s) => s.tracking);
  const L = [];
  L.push("# Privacy forms draft");
  L.push("Built from your code and SDKs on this machine. Confirm each line with each SDK's own privacy guidance before you submit: versions and settings change what they collect.");
  L.push("");

  // Apple
  const apple = new Map();
  const addA = (type, purpose, source, isTracking) => {
    const k = type; const e = apple.get(k) || { type, purposes: new Set(), sources: new Set(), tracking: false };
    e.purposes.add(purpose); e.sources.add(source); if (isTracking) e.tracking = true; apple.set(k, e);
  };
  sdkRows.forEach((s) => s.apple.forEach(([t, pur]) => addA(t, pur, s.name, s.tracking && /Advertising/.test(pur))));
  own.forEach((r) => addA(r.apple[0], r.apple[1], r.why, false));
  L.push("## Apple: App Privacy (App Store Connect > App Privacy)");
  if (!apple.size) L.push("Nothing found that leaves the device. You may be able to answer \"Data Not Collected\" — confirm no SDK or server call sends data.");
  else {
    L.push("| Data type | Purpose | Linked to the user | Used for tracking | Why |", "| --- | --- | --- | --- | --- |");
    for (const e of apple.values()) {
      const linked = /User ID|Email|Name|Phone|Purchase|User Content|Photos|Messages|Contacts|Health|Fitness|Payment|Customer Support/.test(e.type) || pr.auth ? "Yes" : "Usually no";
      L.push(`| ${e.type} | ${[...e.purposes].join(", ")} | ${linked} | ${e.tracking ? "Yes" : "No"} | ${[...e.sources].join("; ")} |`);
    }
  }
  const attHow = p.framework === "flutter" ? "app_tracking_transparency" : p.framework === "native" ? "ATTrackingManager.requestTrackingAuthorization" : "expo-tracking-transparency";
  if (tracking) L.push("", `Tracking: an ad or attribution SDK is present. If any data is used for tracking, the app must show the App Tracking Transparency prompt before it's collected (NSUserTrackingUsageDescription + ${attHow}).`);
  L.push("");

  // Google
  const google = new Map();
  const addG = (type, purpose, source, shared) => {
    const e = google.get(type) || { type, purposes: new Set(), sources: new Set(), shared: false };
    e.purposes.add(purpose); e.sources.add(source); if (shared) e.shared = true; google.set(type, e);
  };
  sdkRows.forEach((s) => s.google.forEach(([t, pur, sh]) => addG(t, pur, s.name, sh === "shared")));
  own.forEach((r) => addG(r.google[0], r.google[1], r.why, false));
  L.push("## Google Play: Data safety (Play Console > App content > Data safety)");
  if (!google.size) L.push("Nothing found that leaves the device. You still need to complete the form and add a privacy policy link.");
  else {
    L.push("| Data type | Collected | Shared | Purpose | Why |", "| --- | --- | --- | --- | --- |");
    for (const e of google.values()) L.push(`| ${e.type} | Yes | ${e.shared ? "Yes" : "No"} | ${[...e.purposes].join(", ")} | ${[...e.sources].join("; ")} |`);
  }
  L.push("", "Security answers: data encrypted in transit → Yes if every request uses HTTPS. " + (pr.auth ? "Deletion: apps with accounts must offer deletion in the app and by web link (add the link in Play Console)." : "Deletion: say whether people can ask you to delete their data."));
  if (pr.ai) L.push("AI: text or images sent to an AI provider are collected by you. If the provider only processes them for you, Google treats it as a service provider (not shared), but your privacy policy must name it, and Apple 5.1.2(i) expects consent before sending personal data to a third-party AI.");
  L.push("");

  // Manifest
  const m = manifestCheck(p);
  L.push("## iOS privacy manifest (required-reason APIs)");
  if (p.framework === "flutter" || p.framework === "native") {
    const r = appCodeReasons(p);
    if (!r.uses.length) L.push(p.framework === "flutter" ? "Your own iOS code doesn't use required-reason APIs. Flutter and its plugins ship their own manifests; keep plugins up to date." : "No required-reason APIs found in your own code. Third-party SDKs need their own manifests: update them to current versions.");
    r.uses.forEach((u) => L.push(`- ${u.cat.replace("NSPrivacyAccessedAPICategory", "")} (${u.hits[0].file}:${u.hits[0].line}) · ${u.declared ? "declared" : `NOT declared${u.reason ? `: add reason ${u.reason} if it fits` : ""}`}`));
    if (r.uses.some((u) => !u.declared)) L.push("", `Add these to ${r.manifest || "a PrivacyInfo.xcprivacy file in the app target (Xcode > New File > App Privacy)"} under NSPrivacyAccessedAPITypes, with the reason codes that are true for your app.`);
  } else if (!m.checked) L.push("Install dependencies (npm install) and run again to check your libraries' native code.");
  else {
    const missingLibs = m.libs.filter((l) => !l.hasManifest);
    const needed = new Set(missingLibs.flatMap((l) => l.uses));
    if (!m.libs.length) L.push("No library native code using required-reason APIs was found.");
    m.libs.forEach((l) => L.push(`- ${l.dep}: uses ${l.uses.map((u) => u.replace("NSPrivacyAccessedAPICategory", "")).join(", ")} · ${l.hasManifest ? "ships its own manifest" : "NO manifest of its own"}`));
    const undeclared = [...needed].filter((c) => !m.declared.includes(c));
    if (undeclared.length) {
      L.push("", "Declare these in app.json (ios.privacyManifests). The reason codes below are the common ones; keep only reasons that are true for your app:", "", "```json", JSON.stringify({ expo: { ios: { privacyManifests: { NSPrivacyAccessedAPITypes: undeclared.map((c) => ({ NSPrivacyAccessedAPIType: c, NSPrivacyAccessedAPITypeReasons: [REASON_APIS.find((r) => r[0] === c)[2] || "CHECK_APPLE_LIST"] })) } } } }, null, 2), "```");
    } else if (m.libs.length) L.push("", "Every category these libraries use is covered by their own manifests or your declarations. Expo notes Apple doesn't always read manifests from static CocoaPods, so if App Store Connect emails ITMS-91053, add the named category to app.json.");
  }
  return { text: L.join("\n"), apple: [...apple.values()], google: [...google.values()], manifest: m, tracking };
}

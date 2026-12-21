// Recall test: start from the clean good-app, add one known problem, and check that the right rule
// fires. Then check the clean app stays quiet for that rule. Run with: node test/recall.js
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scan, formatReport } from "../src/scan.js";
import { RULES } from "../src/rules.js";

const GOOD = new URL("./fixtures/good-app", import.meta.url).pathname;

const write = (d, f, t) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); };
const json = (d, f, fn) => { const p = path.join(d, f); const j = JSON.parse(fs.readFileSync(p, "utf8")); fn(j); fs.writeFileSync(p, JSON.stringify(j)); };
const dep = (d, ...names) => json(d, "package.json", (j) => { for (const n of names) j.dependencies[n] = "*"; });
const expo = (d, fn) => json(d, "app.json", (j) => fn(j.expo));
const screen = (d, f, body) => write(d, `app/${f}`, body);

const CASES = {
  "ios-sdk-26": (d) => json(d, "package.json", (j) => { j.dependencies.expo = "~50.0.0"; }),
  "android-16kb": (d) => json(d, "package.json", (j) => { j.dependencies.expo = "~50.0.0"; }),
  "android-target-sdk": (d) => expo(d, (e) => { e.plugins = [["expo-build-properties", { android: { targetSdkVersion: 34 } }]]; }),
  "android-r8-off": (d) => expo(d, (e) => { delete e.plugins[0][1].android.enableMinifyInReleaseBuilds; }),
  "android-contacts": (d) => { dep(d, "expo-contacts"); write(d, "src/invite.ts", `import * as Contacts from "expo-contacts";\nexport const pick = () => Contacts.presentContactPickerAsync();`); },
  "privacy-manifest": (d) => expo(d, (e) => { delete e.ios.privacyManifests; }),
  "export-compliance": (d) => expo(d, (e) => { delete e.ios.config; }),
  "dev-urls": (d) => write(d, "src/api.ts", `export const API = "http://192.168.1.20:3000/api";`),
  "hardcoded-unlock": (d) => write(d, "src/store.ts", `export const state = { isPremium: true };`),
  "placeholder-content": (d) => screen(d, "about.tsx", `export default () => <Text>Lorem ipsum dolor sit amet</Text>;`),
  "app-name": (d) => expo(d, (e) => { e.name = "my-app"; }),
  "web-wrapper": (d) => { dep(d, "react-native-webview"); screen(d, "index.tsx", `import { WebView } from "react-native-webview";\nexport default () => <WebView source={{ uri: "https://tidylist.app" }} />;`); },
  "ios-purpose-strings": (d) => dep(d, "expo-location"),
  "location-always": (d) => { dep(d, "expo-location"); write(d, "src/track.ts", `import * as Location from "expo-location";\nexport const go = () => Location.startLocationUpdatesAsync("t", {});`); },
  "health-data": (d) => dep(d, "react-native-health"),
  "account-deletion": (d) => fs.rmSync(path.join(d, "app/settings.tsx")),
  "privacy-policy-link": (d) => { write(d, "app/paywall.tsx", fs.readFileSync(path.join(d, "app/paywall.tsx"), "utf8").replace(/privacy/gi, "x")); },
  "ai-data-consent": (d) => { dep(d, "openai"); write(d, "src/ai.ts", `import OpenAI from "openai";\nexport const ask = (img) => new OpenAI().chat.completions.create({ messages: [{ role: "user", content: img }] });`); },
  "tracking-att": (d) => dep(d, "react-native-appsflyer"),
  "android-ad-id": (d) => dep(d, "react-native-google-mobile-ads"),
  "data-safety-sdks": (d) => dep(d, "@sentry/react-native"),
  "exposed-secrets": (d) => write(d, "src/keys.ts", `export const KEY = "sk-proj-${"a1B2c3D4e5F6g7H8i9J0".repeat(2)}";`),
  "ios-ats": (d) => expo(d, (e) => { e.ios.infoPlist.NSAppTransportSecurity = { NSAllowsArbitraryLoads: true }; }),
  "android-cleartext": (d) => expo(d, (e) => { e.android = { usesCleartextTraffic: true }; }),
  "sign-in-with-apple": (d) => { json(d, "package.json", (j) => { delete j.dependencies["expo-apple-authentication"]; j.dependencies["@react-native-google-signin/google-signin"] = "*"; }); },
  "review-demo-account": (d) => screen(d, "login.tsx", `export default () => <Button onPress={() => supabase.auth.signInWithOtp({ email })} title="Send code" />;`),
  "subscription-disclosures": (d) => { write(d, "app/paywall.tsx", fs.readFileSync(path.join(d, "app/paywall.tsx"), "utf8").replace(/Terms of Use|stdeula/g, "x")); },
  "restore-purchases": (d) => { write(d, "app/paywall.tsx", fs.readFileSync(path.join(d, "app/paywall.tsx"), "utf8").replace(/restorePurchases|Restore Purchases/g, "x")); },
  "external-payments": (d) => screen(d, "upgrade.tsx", `export default () => <Button onPress={() => Linking.openURL("https://buy.stripe.com/abc123")} title="Go Pro" />;`),
  "ugc-moderation": (d) => { dep(d, "stream-chat-expo"); },
  "crypto-regulated": (d) => dep(d, "ethers"),
  "android-sensitive-permissions": (d) => expo(d, (e) => { e.android = { permissions: ["android.permission.READ_SMS"] }; }),
  "permission-timing": (d) => { dep(d, "expo-location"); expo(d, (e) => { e.ios.infoPlist.NSLocationWhenInUseUsageDescription = "Show stores near you on the map."; }); screen(d, "stores.tsx", `import * as Location from "expo-location";\nexport default function Stores() {\n  useEffect(() => {\n    Location.requestForegroundPermissionsAsync().then((r) => { if (r.status !== "granted") setOff(true); });\n  }, []);\n  return <View />;\n}`); },
  "permission-denied-path": (d) => { write(d, "app/index.tsx", fs.readFileSync(path.join(d, "app/index.tsx"), "utf8").replace(/if \(status !== "granted"\)[^\n]*\n/, "")); },
  "login-first": (d) => { screen(d, "_layout.tsx", `import { Stack, Redirect } from "expo-router";\nexport default function Root() { const { session } = useAuth(); if (!session) return <Redirect href="/login" />; return <Stack />; }`); screen(d, "login.tsx", `export default () => <Text>Sign in</Text>;`); },
  "paywall-price": (d) => { write(d, "app/paywall.tsx", fs.readFileSync(path.join(d, "app/paywall.tsx"), "utf8").replace("$2.99/month, renews monthly", "Go Pro today" + "</Text><Text>{String(PACKAGE_TYPE.MONTHLY)}")); },
  "paywall-no-exit": (d) => { write(d, "app/paywall.tsx", fs.readFileSync(path.join(d, "app/paywall.tsx"), "utf8").replace(/router\.back\(\)|Not now/g, "x")); },
  "revenuecat-keys": (d) => { write(d, "src/purchases.ts", `import Purchases from "react-native-purchases";\nconst KEYS = { ios: "", android: "goog_AbCdEfGhIjKlMnOp" };\nPurchases.configure({ apiKey: Platform.OS === "ios" ? KEYS.ios : KEYS.android });`); },
  "ipad-review": (d) => expo(d, (e) => { e.ios.supportsTablet = true; }),
};

const ids = RULES.map((r) => r.id);
const missingCases = ids.filter((id) => !CASES[id]);
const baseF = scan(GOOD, { remember: false }).findings;
const base = new Set(baseF.map((f) => f.rule));
let pass = 0; const fails = [];
for (const [id, mutate] of Object.entries(CASES)) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "pf-recall-"));
  fs.cpSync(GOOD, d, { recursive: true });
  fs.rmSync(path.join(d, ".preflight"), { recursive: true, force: true });
  mutate(d);
  const gotF = scan(d, { remember: false }).findings;
  const got = new Set(gotF.map((f) => f.rule));
  fs.rmSync(d, { recursive: true, force: true });
  // Info rules that already speak on the clean app pass when their findings change (new evidence).
  const ok = got.has(id) && (!base.has(id) || JSON.stringify(gotF.filter((f) => f.rule === id)) !== JSON.stringify(baseF.filter((f) => f.rule === id)));
  if (ok) pass++; else fails.push(`${id}: ${base.has(id) ? "fires on the clean app" : "did not fire"}`);
}
// False alarms found on real apps: these must stay quiet.
const faceId = (d, text) => { dep(d, "expo-local-authentication"); expo(d, (e) => { (e.ios.infoPlist ||= {}).NSFaceIDUsageDescription = text; }); };
// A bare Android project: the release build type and gradle.properties decide whether R8 is on.
const gradle = (d, release, { top = "", props = "" } = {}) => {
  expo(d, (e) => { delete e.plugins; });
  write(d, "android/app/build.gradle", `${top}\nandroid {\n  signingConfigs { release { storeFile file("x") } }\n  buildTypes {\n    debug { minifyEnabled false }\n    release {\n      ${release}\n    }\n  }\n}\n`);
  write(d, "android/gradle.properties", props);
};
const TEMPLATE = `def enableMinifyInReleaseBuilds = (findProperty('android.enableMinifyInReleaseBuilds') ?: false).toBoolean()`;
const OPT = `proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"`;
const QUIET = {
  "R8 on through the template's property": ["android-r8-off", (d) => gradle(d, `minifyEnabled enableMinifyInReleaseBuilds\n      ${OPT}`, { top: TEMPLATE, props: "android.enableMinifyInReleaseBuilds=true\n" })],
  "R8 on through a variable": ["android-r8-off", (d) => gradle(d, `minifyEnabled enableProguardInReleaseBuilds\n      ${OPT}`, { top: "def enableProguardInReleaseBuilds = true" })],
  "R8 decided by something the scan can't read": ["android-r8-off", (d) => gradle(d, `minifyEnabled isProductionBuild()`)],
  "R8 set from an environment variable in app.config": ["android-r8-off", (d) => { const e = JSON.parse(fs.readFileSync(path.join(d, "app.json"), "utf8")).expo; fs.rmSync(path.join(d, "app.json")); write(d, "app.config.js", `export default { expo: ${JSON.stringify(e).replace('"enableMinifyInReleaseBuilds":true', '"enableMinifyInReleaseBuilds":process.env.PROD === "1"')} };`); }],
  "R8 set next to file patterns that look like comments": ["android-r8-off", (d) => expo(d, (e) => { e.assetBundlePatterns = ["**/*"]; e.plugins.push(["x", { files: ["**/*"] }]); })],
  "a named AI consent screen": ["ai-data-consent", (d) => { CASES["ai-data-consent"](d); write(d, "src/AIConsent.tsx", `export const aiConsent = true;`); }],
  "https://localhost as a WebView origin": ["dev-urls", (d) => write(d, "src/w.tsx", `export const o = "https://localhost";`)],
  "a private address as example text": ["dev-urls", (d) => write(d, "src/w.tsx", `export default () => <TextInput placeholder={t("uri", { example: "https://10.20.30.40:3000" })} />;`)],
  "a fallback for a dev setting": ["dev-urls", (d) => write(d, "src/w.ts", `export const A = process.env.EXPO_PUBLIC_DEV_ENV_URL || "http://localhost:2584";`)],
  "a server project next to the app": ["dev-urls", (d) => { write(d, "links/package.json", `{"name":"links"}`); write(d, "links/src/a.ts", `export const U = "http://localhost:4000/x";`); }],
  "a localhost sign-in redirect": ["dev-urls", (d) => write(d, "src/w.ts", `body["redirect_uri"] = "http://localhost:1917";`)],
  "a local address in help text": ["dev-urls", (d) => write(d, "src/w.ts", `export const help = "The endpoint. For example, http://localhost:11434/v1 for Ollama.";`)],
  "a local address named as dev": ["dev-urls", (d) => write(d, "src/w.ts", `export const DEV_API = "http://localhost:3000";`)],
  "a Firebase config key": ["exposed-secrets", (d) => write(d, "src/fb.ts", `export const firebaseConfig = { apiKey: "AIzaSyA1234567890abcdefghijklmnopqrstuvw" };`)],
  "commented-out -dontobfuscate": ["android-r8-off", (d) => { gradle(d, `minifyEnabled true\n      ${OPT}`); write(d, "android/app/proguard-rules.pro", "# -dontobfuscate\n"); }],
  "expo-contacts with READ_CONTACTS blocked": ["android-contacts", (d) => { dep(d, "expo-contacts"); expo(d, (e) => { e.android = { blockedPermissions: ["android.permission.READ_CONTACTS"] }; }); }],
  "expo-contacts with readContactsAndroid off": ["android-contacts", (d) => { dep(d, "expo-contacts"); expo(d, (e) => { e.plugins.push(["expo-contacts", { readContactsAndroid: false }]); }); }],
  "apostrophe in a purpose string": ["ios-purpose-strings", (d) => faceId(d, "You'll use Face ID to unlock your saved outfits without typing a password.")],
  "escaped apostrophe in app.config": ["ios-purpose-strings", (d) => { dep(d, "expo-local-authentication"); const e = JSON.parse(fs.readFileSync(path.join(d, "app.json"), "utf8")).expo; const s = JSON.stringify(e).replace(/}$/, ""); fs.rmSync(path.join(d, "app.json")); write(d, "app.config.js", `export default { expo: ${s}, extra: { infoPlist: { NSFaceIDUsageDescription: 'You\\'ll use Face ID to unlock your saved outfits without typing a password.' } } } };`); }],
  "isSubscribed as a listener flag": ["hardcoded-unlock", (d) => write(d, "src/listen.ts", `// purchase events\nexport function listen(bus) {\n  let isSubscribed = true;\n  return () => { isSubscribed = false; bus.unsubscribe(); };\n}`)],
};
for (const [name, [id, mutate]] of Object.entries(QUIET)) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "pf-quiet-"));
  fs.cpSync(GOOD, d, { recursive: true }); fs.rmSync(path.join(d, ".preflight"), { recursive: true, force: true });
  mutate(d);
  const hit = scan(d, { remember: false }).findings.find((f) => f.rule === id);
  fs.rmSync(d, { recursive: true, force: true });
  if (hit) fails.push(`${name}: false alarm (${hit.message})`);
}
// A short text must still be caught.
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), "pf-vague-")); fs.cpSync(GOOD, d, { recursive: true }); faceId(d, "You'll need it.");
  if (!scan(d, { remember: false }).findings.some((f) => f.rule === "ios-purpose-strings" && /You'll need it/.test(f.message))) fails.push("vague purpose string with an apostrophe was missed");
  fs.rmSync(d, { recursive: true, force: true }); }
// What the Android checks should say, not only that they speak.
const says = (name, id, mutate, want) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "pf-says-")); fs.cpSync(GOOD, d, { recursive: true }); mutate(d);
  const got = scan(d, { remember: false }).findings.filter((f) => f.rule === id); fs.rmSync(d, { recursive: true, force: true });
  if (!want(got)) fails.push(`${name}: got ${JSON.stringify(got.map((f) => [f.severity, f.message, f.evidence]))}`);
};
says("R8 off in the bare template", "android-r8-off", (d) => gradle(d, `minifyEnabled enableProguardInReleaseBuilds`, { top: "def enableProguardInReleaseBuilds = false" }), (f) => f.length === 1 && /R8 is off/.test(f[0].message) && f[0].evidence[0].line > 0);
says("R8 off when the Expo property isn't set", "android-r8-off", (d) => gradle(d, `minifyEnabled enableMinifyInReleaseBuilds`, { top: TEMPLATE }), (f) => /R8 is off/.test(f[0]?.message));
says("R8 off in a Kotlin Gradle file", "android-r8-off", (d) => { gradle(d, ""); fs.rmSync(path.join(d, "android/app/build.gradle")); write(d, "android/app/build.gradle.kts", `android {\n  buildTypes {\n    getByName("release") {\n      isMinifyEnabled = false\n    }\n  }\n}`); }, (f) => /R8 is off/.test(f[0]?.message));
says("R8 off when the option is only a comment", "android-r8-off", (d) => { const e = JSON.parse(fs.readFileSync(path.join(d, "app.json"), "utf8")).expo; delete e.plugins; fs.rmSync(path.join(d, "app.json")); write(d, "app.config.js", `// enableMinifyInReleaseBuilds: true\nexport default { expo: ${JSON.stringify(e)} };`); }, (f) => /R8 is off/.test(f[0]?.message));
says("R8 on without the optimization step", "android-r8-off", (d) => gradle(d, `minifyEnabled true\n      proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"`), (f) => f.length === 1 && /proguard-android\.txt/.test(f[0].message));
says("R8 on with -dontobfuscate", "android-r8-off", (d) => { gradle(d, `minifyEnabled true\n      ${OPT}`); write(d, "android/app/proguard-rules.pro", "# keep\n-dontobfuscate\n"); }, (f) => f.length === 1 && f[0].evidence[0].line === 2);
says("contacts on API 36 is a note", "android-contacts", (d) => dep(d, "expo-contacts"), (f) => f[0]?.severity === "info" && /36 now/.test(f[0].message));
says("contacts on API 37 is a warning", "android-contacts", (d) => { dep(d, "expo-contacts"); expo(d, (e) => { e.plugins[0][1].android.targetSdkVersion = 37; }); write(d, "src/c.ts", `import * as Contacts from "expo-contacts";\nexport const all = () => Contacts.getContactsAsync();`); }, (f) => f[0]?.severity === "warning" && /reads the address book/.test(f[0].message));
// Problems that used to be missed.
const fires = (name, id, mutate) => says(name, id, mutate, (f) => f.length > 0);
for (const url of ["http://localhost:3000/users", "http://127.0.0.1:3000", "http://10.0.0.5:3000", "https://abc.ngrok.io/x"]) fires(`dev address ${url}`, "dev-urls", (d) => write(d, "src/api.ts", `export const API_URL = "${url}";`));
fires("axios baseURL on localhost", "dev-urls", (d) => write(d, "src/api.ts", `export default axios.create({ baseURL: "http://localhost:3000" });`));
fires("account deletion only in a TODO", "account-deletion", (d) => { CASES["account-deletion"](d); write(d, "src/todo.ts", `// TODO: delete account\nexport const x = 1;`); });
fires("AI consent only in a TODO", "ai-data-consent", (d) => { CASES["ai-data-consent"](d); write(d, "src/todo.ts", `// TODO consent screen\nexport const x = 1;`); });
fires("cookie consent isn't AI consent", "ai-data-consent", (d) => { CASES["ai-data-consent"](d); write(d, "src/c.ts", `export const cookieConsent = true;`); });
fires("restore only in a comment", "restore-purchases", (d) => { CASES["restore-purchases"](d); write(d, "src/todo.ts", `// restorePurchases later\nexport const x = 1;`); });
fires("privacy only in a comment", "privacy-policy-link", (d) => { CASES["privacy-policy-link"](d); write(d, "src/todo.ts", `// privacy later\nexport const x = 1;`); });
fires("Expo 53 with its default target", "android-target-sdk", (d) => { json(d, "package.json", (j) => { j.dependencies.expo = "~53.0.20"; }); expo(d, (e) => { delete e.plugins; }); });
fires("Gemini key in code", "exposed-secrets", (d) => write(d, "src/g.ts", `const u = "https://generativelanguage.googleapis.com/v1?key=AIzaSyA1234567890abcdefghijklmnopqrstuvw";`));
fires("key in a root api/ client", "exposed-secrets", (d) => write(d, "api/client.ts", `export const KEY = "sk-proj-${"a1B2c3D4".repeat(5)}";`));
says("a key in a root api/ server handler stays quiet", "exposed-secrets", (d) => write(d, "api/chat.ts", `export async function POST(r) { return "sk-proj-${"a1B2c3D4".repeat(5)}"; }`), (f) => !f.length);
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), "pf-redact-")); fs.cpSync(GOOD, d, { recursive: true }); CASES["exposed-secrets"](d);
  const out = formatReport(scan(d, { remember: false })); if (/a1B2c3D4/.test(out) || !/sk-proj-…\(hidden\)/.test(out)) fails.push("the report shows a secret key in full"); fs.rmSync(d, { recursive: true, force: true }); }
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), "pf-flutter-")); write(d, "pubspec.yaml", "name: x\n"); write(d, "lib/main.dart", "void main() {}");
  if (Object.values(scan(d, { remember: false }).verdict).some((v) => /ready/i.test(v))) fails.push("a Flutter app was called ready"); fs.rmSync(d, { recursive: true, force: true }); }
console.log(`FALSE ALARMS: ${Object.keys(QUIET).length} known cases checked`);
console.log(`RECALL: ${pass}/${Object.keys(CASES).length} rules caught their planted problem`);
if (missingCases.length) console.log("No recall case for:", missingCases.join(", "));
if (fails.length) { console.log("FAILED:\n- " + fails.join("\n- ")); process.exitCode = 1; }

// Recall test: start from the clean good-app, add one known problem, and check that the right rule
// fires. Then check the clean app stays quiet for that rule. Run with: node test/recall.js
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scan, formatReport } from "../src/scan.js";
import { mockReview } from "../src/review.js";
import { formatReadiness } from "../src/guidelines.js";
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
  "android-debug-signing": (d) => write(d, "android/app/build.gradle", "android {\n  buildTypes {\n    release {\n      signingConfig signingConfigs.debug\n    }\n  }\n}\n"),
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
  "EAS signs the release build": ["android-debug-signing", (d) => { gradle(d, "signingConfig signingConfigs.debug"); write(d, "eas.json", JSON.stringify({ build: { production: {} } })); }],
  "debug key only as a fallback when the upload key is missing": ["android-debug-signing", (d) => gradle(d, "signingConfig project.hasProperty('MYAPP_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug")],
  "debug key chosen in an if block": ["android-debug-signing", (d) => gradle(d, "if (System.getenv('CI')) {\n        signingConfig signingConfigs.release\n      } else {\n        signingConfig signingConfigs.debug\n      }")],
  "debug signing config pointed at the upload keystore": ["android-debug-signing", (d) => { gradle(d, "signingConfig signingConfigs.debug"); const f = path.join(d, "android/app/build.gradle"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace('signingConfigs { release { storeFile file("x") } }', 'signingConfigs { debug { storeFile file(MYAPP_UPLOAD_STORE_FILE) } }')); }],
  "image picker used for the gallery only": ["ios-purpose-strings", (d) => { json(d, "package.json", (j) => { delete j.dependencies["expo-camera"]; j.dependencies["expo-image-picker"] = "*"; }); expo(d, (e) => { delete e.ios.infoPlist.NSCameraUsageDescription; e.ios.infoPlist.NSPhotoLibraryUsageDescription = "Pick a photo of a product to add it to your shopping list."; }); write(d, "app/index.tsx", 'import * as ImagePicker from "expo-image-picker";\nexport default function Home() { return <Button onPress={() => ImagePicker.launchImageLibraryAsync()} />; }\n'); }],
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
says("release signed with the debug key", "android-debug-signing", (d) => gradle(d, "signingConfig signingConfigs.debug"), (f) => f.length === 1 && f[0].severity === "blocker" && f[0].evidence[0].line > 0);
says("debug-signed release that CI signs again is a warning", "android-debug-signing", (d) => { gradle(d, "signingConfig signingConfigs.debug"); write(d, ".github/workflows/release.yml", "steps:\n  - uses: r0adkll/sign-android-release@v1\n"); }, (f) => f.length === 1 && f[0].severity === "warning");
const pickerCam = (d, lib, call, text) => { json(d, "package.json", (j) => { delete j.dependencies["expo-camera"]; j.dependencies[lib] = "*"; }); expo(d, (e) => { delete e.ios.infoPlist.NSCameraUsageDescription; if (text) e.ios.infoPlist.NSCameraUsageDescription = text; e.ios.infoPlist.NSPhotoLibraryUsageDescription = "Pick a photo of a product to add it to your shopping list."; }); write(d, "app/index.tsx", `import x from "${lib}";\nexport default function Home() { return <Button onPress={() => ${call}} />; }\n`); };
says("expo-image-picker camera with no camera text", "ios-purpose-strings", (d) => pickerCam(d, "expo-image-picker", "ImagePicker.launchCameraAsync()"), (f) => f.some((x) => /opens the camera through expo-image-picker/.test(x.message)));
says("react-native-image-picker camera with vague text", "ios-purpose-strings", (d) => pickerCam(d, "react-native-image-picker", "launchCamera({ mediaType: 'photo' })", "This app needs camera access."), (f) => f.some((x) => /NSCameraUsageDescription is too vague/.test(x.message)));
says("crop picker camera with no camera text", "ios-purpose-strings", (d) => pickerCam(d, "react-native-image-crop-picker", "ImageCropPicker.openCamera({})"), (f) => f.some((x) => /opens the camera through react-native-image-crop-picker/.test(x.message)));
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
  if (Object.values(scan(d, { remember: false }).verdict).some((v) => /ready/i.test(v))) fails.push("a plain Dart package was called ready"); fs.rmSync(d, { recursive: true, force: true }); }
// ---------- Flutter and native apps ----------
const FLUTTER = new URL("./fixtures/flutter-app", import.meta.url).pathname;
const NATIVE = new URL("./fixtures/native-app", import.meta.url).pathname;
const edit = (d, f, fn) => write(d, f, fn(fs.readFileSync(path.join(d, f), "utf8")));
const read = (d, f) => fs.readFileSync(path.join(d, f), "utf8");
const pub = (d, ...names) => edit(d, "pubspec.yaml", (t) => t.replace("dependencies:\n", `dependencies:\n${names.map((n) => `  ${n}: ^1.0.0\n`).join("")}`));
const on = (fixture, name, id, mutate, want = (f) => f.length > 0) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "pf-fw-")); fs.cpSync(fixture, d, { recursive: true }); mutate(d);
  const got = scan(d, { remember: false }).findings.filter((f) => f.rule === id); fs.rmSync(d, { recursive: true, force: true });
  if (!want(got)) fails.push(`${name}: got ${JSON.stringify(got.map((f) => [f.severity, f.message]))}`);
};
const quiet = (fixture, name, id, mutate) => on(fixture, name, id, mutate, (f) => !f.length);
let fwCases = 0;
const F = (name, id, mutate) => { fwCases++; on(FLUTTER, `Flutter: ${name}`, id, mutate); };
const N = (name, id, mutate) => { fwCases++; on(NATIVE, `native: ${name}`, id, mutate); };
for (const [fx, label] of [[FLUTTER, "Flutter"], [NATIVE, "native"]]) {
  const r = scan(fx, { remember: false });
  const loud = r.findings.filter((f) => f.severity !== "info");
  if (loud.length) fails.push(`clean ${label} app isn't quiet: ${loud.map((f) => f.rule).join(", ")}`);
  if (!Object.values(r.verdict).every((v) => /^Ready/.test(v))) fails.push(`clean ${label} app verdict: ${JSON.stringify(r.verdict)}`);
}
F("camera plugin without a purpose string", "ios-purpose-strings", (d) => { pub(d, "camera"); edit(d, "ios/Runner/Info.plist", (t) => t.replace(/\s*<key>NSCameraUsageDescription<\/key>\s*<string>[^<]*<\/string>/, "")); });
F("permission_handler asks for contacts", "ios-purpose-strings", (d) => write(d, "lib/invite.dart", "import 'package:permission_handler/permission_handler.dart';\nFuture<void> ask() => Permission.contacts.request();"));
F("no restore button", "restore-purchases", (d) => edit(d, "lib/paywall_screen.dart", (t) => t.replace(/restorePurchases|Restore Purchases/g, "x")));
F("Google login without Apple", "sign-in-with-apple", (d) => { edit(d, "pubspec.yaml", (t) => t.replace(/ {2}sign_in_with_apple.*\n/, "")); edit(d, "lib/login_page.dart", (t) => t.replace(/.*SignInWithApple.*\n/g, "")); });
F("ads without ATT", "tracking-att", (d) => pub(d, "google_mobile_ads"));
F("ads need the Advertising ID declaration", "android-ad-id", (d) => pub(d, "google_mobile_ads"));
F("sign-up without deletion", "account-deletion", (d) => edit(d, "lib/settings_page.dart", (t) => t.replace(/.*Delete account.*\n/, "")));
F("unguarded local address", "dev-urls", (d) => write(d, "lib/api.dart", "const apiUrl = 'http://192.168.1.20:8080/api';"));
F("R8 turned off", "android-r8-off", (d) => edit(d, "android/app/build.gradle", (t) => t.replace("signingConfig signingConfigs.release", "signingConfig signingConfigs.release\n            minifyEnabled false")));
F("no encryption declaration", "export-compliance", (d) => edit(d, "ios/Runner/Info.plist", (t) => t.replace(/\s*<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/, "")));
F("offered on iPad", "ipad-review", (d) => edit(d, "ios/Runner.xcodeproj/project.pbxproj", (t) => t.replace("TARGETED_DEVICE_FAMILY = 1;", 'TARGETED_DEVICE_FAMILY = "1,2";')));
F("template app name", "app-name", (d) => edit(d, "ios/Runner/Info.plist", (t) => t.replace("<string>TidyList</string>", "<string>flutter_application_1</string>")));
F("UserDefaults in Swift without a manifest", "privacy-manifest", (d) => edit(d, "ios/Runner/AppDelegate.swift", (t) => t.replace("GeneratedPluginRegistrant", 'UserDefaults.standard.set(true, forKey: "seen")\n    GeneratedPluginRegistrant')));
F("target SDK too low", "android-target-sdk", (d) => edit(d, "android/app/build.gradle", (t) => t.replace("targetSdk 36", "targetSdk 34")));
F("Gemini without consent", "ai-data-consent", (d) => pub(d, "google_generative_ai"));
F("paywall without the price", "paywall-price", (d) => edit(d, "lib/paywall_screen.dart", (t) => t.replace("${package.storeProduct.priceString} per month, renews monthly", "Monthly plan")));
F("paywall without Terms", "subscription-disclosures", (d) => edit(d, "lib/paywall_screen.dart", (t) => t.replace(/.*Terms of Use.*\n/, "")));
F("premium switched on by hand", "hardcoded-unlock", (d) => write(d, "lib/state.dart", "bool isPro = true;"));
N("camera without a purpose string", "ios-purpose-strings", (d) => edit(d, "TidyList.xcodeproj/project.pbxproj", (t) => t.replace(/.*NSCameraUsageDescription.*\n/, "")));
N("no privacy manifest", "privacy-manifest", (d) => fs.rmSync(path.join(d, "TidyList/PrivacyInfo.xcprivacy")));
N("target SDK too low in the version catalog", "android-target-sdk", (d) => edit(d, "android/gradle/libs.versions.toml", (t) => t.replace('targetSdk = "36"', 'targetSdk = "34"')));
N("R8 turned off", "android-r8-off", (d) => edit(d, "android/app/build.gradle.kts", (t) => t.replace("isMinifyEnabled = true", "isMinifyEnabled = false")));
N("no restore button", "restore-purchases", (d) => edit(d, "TidyList/PaywallView.swift", (t) => t.replace(/.*Restore Purchases.*\n/, "")));
N("premium switched on by hand", "hardcoded-unlock", (d) => write(d, "TidyList/Store.swift", "final class Store { var isPro = true }"));
N("no encryption declaration", "export-compliance", (d) => edit(d, "TidyList.xcodeproj/project.pbxproj", (t) => t.replace(/.*ITSAppUsesNonExemptEncryption.*\n/, "")));
N("local address outside a preview", "dev-urls", (d) => write(d, "TidyList/API.swift", 'let apiBase = URL(string: "http://192.168.1.20:8080")!'));
N("empty Android RevenueCat key", "revenuecat-keys", (d) => edit(d, "android/app/src/main/java/app/tidylist/MainActivity.kt", (t) => t.replace('"goog_AbCdEfGhIjKlMnOp"', '""')));
N("location in Swift without a purpose string", "ios-purpose-strings", (d) => write(d, "TidyList/Nearby.swift", "import CoreLocation\nlet manager = CLLocationManager()\nfunc ask() { manager.requestWhenInUseAuthorization() }"));
// False alarms seen in real Flutter and native apps.
quiet(NATIVE, "native: \"Mastodon\" and UIApplication aren't a purchase TODO", "hardcoded-unlock", (d) => write(d, "TidyList/About.swift", 'struct About: View { var body: some View { Text("Mastodon for iOS v\\(UIApplication.appVersion())") } }'));
quiet(NATIVE, "native: saving photos needs only the add-only key", "ios-purpose-strings", (d) => { write(d, "TidyList/Save.swift", "import Photos\nlet ok = PHPhotoLibrary.authorizationStatus(for: .addOnly) != .denied"); edit(d, "TidyList.xcodeproj/project.pbxproj", (t) => t.replace("INFOPLIST_KEY_ITSApp", 'INFOPLIST_KEY_NSPhotoLibraryAddUsageDescription = "Save your list as an image to Photos.";\n\t\t\t\tINFOPLIST_KEY_ITSApp')); });
quiet(NATIVE, "native: purpose string kept in InfoPlist.strings", "ios-purpose-strings", (d) => { edit(d, "TidyList.xcodeproj/project.pbxproj", (t) => t.replace(/.*NSCameraUsageDescription.*\n/, "")); write(d, "TidyList/Base.lproj/InfoPlist.strings", '"NSCameraUsageDescription" = "Take a photo of a product to add it to your shopping list.";'); });
quiet(NATIVE, "native: reminders access with the reminders key", "ios-purpose-strings", (d) => { write(d, "TidyList/Remind.swift", "import EventKit\nlet store = EKEventStore()"); edit(d, "TidyList.xcodeproj/project.pbxproj", (t) => t.replace("INFOPLIST_KEY_ITSApp", 'INFOPLIST_KEY_NSRemindersFullAccessUsageDescription = "Add list items to your Reminders.";\n\t\t\t\tINFOPLIST_KEY_ITSApp')); });
quiet(NATIVE, "native: a model's creationDate isn't a file timestamp", "privacy-manifest", (d) => write(d, "TidyList/Item.swift", "struct Item { var creationDate: Date }"));
quiet(NATIVE, "native: a server the app starts on the device", "dev-urls", (d) => write(d, "TidyList/Local.swift", 'let url = URL(string: "http://127.0.0.1:\\(port)/health")'));
quiet(FLUTTER, "Flutter: OAuth to the app's own accounts needs no Sign in with Apple", "sign-in-with-apple", (d) => { edit(d, "pubspec.yaml", (t) => t.replace(/ {2}(google_sign_in|sign_in_with_apple).*\n/g, "")); pub(d, "flutter_appauth"); edit(d, "lib/login_page.dart", (t) => t.replace(/.*(GoogleSignIn|SignInWithApple).*\n/g, "")); });
quiet(FLUTTER, "Flutter: R8 is on by default", "android-r8-off", () => {});
quiet(FLUTTER, "Flutter: a desktop-only fallback address", "dev-urls", (d) => write(d, "lib/redirect.dart", "final scheme = PlatformInfos.isMobile ? 'app' : 'http://localhost:3001';"));
quiet(FLUTTER, "Flutter: \"This app needs X to Y\" says why", "ios-purpose-strings", (d) => edit(d, "ios/Runner/Info.plist", (t) => t.replace("Take a photo of a product to add it to your shopping list.", "This app needs camera access to scan barcodes of products")));
// Odd project files seen in real Flutter and native apps.
const tmpOf = (fixture, mutate) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "pf-odd-")); fs.cpSync(fixture, d, { recursive: true }); mutate(d); return d; };
const odd = (name, fixture, mutate, check) => { fwCases++; const d = tmpOf(fixture, mutate); try { const why = check(scan(d, { remember: false }), d); if (why) fails.push(`${name}: ${why}`); } catch (e) { fails.push(`${name}: threw ${e.message}`); } fs.rmSync(d, { recursive: true, force: true }); };
const rule = (res, id) => res.findings.filter((f) => f.rule === id);
odd("binary Info.plist is read", FLUTTER, (d) => fs.copyFileSync(new URL("./fixtures/binary-Info.plist", import.meta.url), path.join(d, "ios/Runner/Info.plist")), (r) => rule(r, "ios-purpose-strings").length || rule(r, "export-compliance").length ? "purpose strings or encryption key not read from a binary plist" : null);
odd("UTF-16 InfoPlist.strings is read", NATIVE, (d) => { edit(d, "TidyList.xcodeproj/project.pbxproj", (t) => t.replace(/.*NSCameraUsageDescription.*\n/, "")); fs.mkdirSync(path.join(d, "TidyList/Base.lproj")); fs.writeFileSync(path.join(d, "TidyList/Base.lproj/InfoPlist.strings"), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('"NSCameraUsageDescription" = "Take a photo of a product to add it to your list.";\n', "utf16le")])); }, (r) => (rule(r, "ios-purpose-strings").length ? "camera text in a UTF-16 strings file not read" : null));
odd("Capacitor app isn't called ready", NATIVE, (d) => write(d, "package.json", JSON.stringify({ name: "cap", dependencies: { "@capacitor/core": "7.0.0", "@capacitor/ios": "7.0.0" } })), (r) => (r.project.framework !== "capacitor" || Object.values(r.verdict).some((v) => /ready/i.test(v)) || r.findings.length ? `framework ${r.project.framework}, ${JSON.stringify(r.verdict)}` : null));
odd("Kotlin Multiplatform Android module is found", NATIVE, (d) => { fs.renameSync(path.join(d, "android"), path.join(d, "composeApp")); fs.renameSync(path.join(d, "composeApp/app/src/main"), path.join(d, "composeApp/app/src/androidMain")); fs.rmSync(path.join(d, "composeApp/settings.gradle.kts")); write(d, "settings.gradle.kts", 'include(":composeApp:app")'); }, (r) => (!r.project.manifest || !r.profile.android ? "no Android manifest or Google Play target" : null));
odd("Flutter app without ios/ or android/ isn't called ready", FLUTTER, (d) => { fs.rmSync(path.join(d, "ios"), { recursive: true }); fs.rmSync(path.join(d, "android"), { recursive: true }); }, (r) => (Object.values(r.verdict).some((v) => /ready/i.test(v)) ? JSON.stringify(r.verdict) : null));
odd("Flutter app with a pubspec that doesn't parse is still Flutter", FLUTTER, (d) => write(d, "pubspec.yaml", "name: [unclosed\n\t:"), (r) => (r.project.framework !== "flutter" ? r.project.framework : null));
odd("app-only screen called PaywallView isn't a hosted paywall", NATIVE, (d) => edit(d, "TidyList/PaywallView.swift", (t) => t.replace("\\(package.storeProduct.localizedPriceString) per month, renews monthly", "Monthly plan, renews monthly")), (r) => (!rule(r, "paywall-price").length ? "price check skipped" : null));
odd("audio capture isn't the camera", NATIVE, (d) => { edit(d, "TidyList.xcodeproj/project.pbxproj", (t) => t.replace(/.*NSCameraUsageDescription.*\n/, "")); edit(d, "TidyList/ScanView.swift", (t) => t.replace("requestAccess(for: .video)", "requestAccess(for: .audio)")); }, (r) => { const m = rule(r, "ios-purpose-strings").map((f) => f.message).join(" "); return /camera/i.test(m) || !/microphone/i.test(m) ? `got: ${m || "nothing"}` : null; });
odd("deleteAccountFromList isn't account deletion", FLUTTER, (d) => edit(d, "lib/settings_page.dart", (t) => t.replace(/.*Delete account.*\n/, "      ListTile(title: const Text('Remove from list'), onTap: () => deleteAccountFromList(1)),\n")), (r) => (!rule(r, "account-deletion").length ? "counted as deletion" : null));
odd("readiness doesn't pass checks that didn't run", FLUTTER, () => {}, (r) => { const out = formatReadiness(r, null, {}); return /Code checks passed:[^|]*permission-timing/.test(out) || !/Not checked by code for Flutter apps/.test(out) ? "permission-timing shown as passed" : null; });
// From the 0.9 sweep of 18 more open-source apps (Nextcloud, Element X, WordPress, Bitwarden, Thunderbird, Immich, AppFlowy, Signal and others).
const PBX = "TidyList.xcodeproj/project.pbxproj";
const toBrand = (d) => { fs.mkdirSync(path.join(d, "Brand")); fs.renameSync(path.join(d, "TidyList/Info.plist"), path.join(d, "Brand/TidyList.plist")); edit(d, PBX, (t) => t.replace("INFOPLIST_FILE = TidyList/Info.plist;", "INFOPLIST_FILE = Brand/TidyList.plist;")); };
odd("Info.plist named by INFOPLIST_FILE is found", NATIVE, toBrand, (r) => (r.project.infoPlist?.file !== "Brand/TidyList.plist" ? `picked ${r.project.infoPlist?.file}` : null));
odd("a demo Xcode project doesn't stand in for the app's", NATIVE, (d) => { fs.mkdirSync(path.join(d, "Demo/Demo.xcodeproj"), { recursive: true }); write(d, "Demo/Demo.xcodeproj/project.pbxproj", "// !$*UTF8*$!\n{ buildSettings = { INFOPLIST_FILE = Demo/Info.plist; }; }"); }, (r) => (r.project.pbxproj?.file !== PBX ? `picked ${r.project.pbxproj?.file}` : null));
odd("XcodeGen project.yml is read", NATIVE, (d) => { const keys = (read(d, PBX).match(/^\s*INFOPLIST_KEY_\w+ = .*$/gm) || []).map((l) => "        " + l.trim().replace(" = ", ": ").replace(/;$/, "")); fs.rmSync(path.join(d, "TidyList.xcodeproj"), { recursive: true }); fs.renameSync(path.join(d, "TidyList/Info.plist"), path.join(d, "TidyList/App.plist")); write(d, "project.yml", `name: TidyList\ntargets:\n  TidyList:\n    type: application\n    info:\n      path: TidyList/App.plist\n    settings:\n      base:\n        PRODUCT_BUNDLE_IDENTIFIER: app.tidylist\n${keys.join("\n")}\n`); write(d, "Vendor/project-demo.yml", "targets:\n  Demo:\n    type: application\n"); }, (r) => (r.project.pbxproj?.file !== "project.yml" || r.project.infoPlist?.file !== "TidyList/App.plist" || rule(r, "ios-purpose-strings").length ? `pbx ${r.project.pbxproj?.file}, plist ${r.project.infoPlist?.file}, ${rule(r, "ios-purpose-strings").map((f) => f.message)}` : null));
odd("app project inside a folder beside a root workspace is found", NATIVE, (d) => { fs.mkdirSync(path.join(d, "App")); fs.renameSync(path.join(d, "TidyList.xcodeproj"), path.join(d, "App/TidyList.xcodeproj")); edit(d, "App/" + PBX, (t) => t.replace("INFOPLIST_FILE = TidyList/Info.plist;", "INFOPLIST_FILE = ../TidyList/Info.plist;")); fs.rmSync(path.join(d, "android"), { recursive: true }); fs.mkdirSync(path.join(d, "TidyList.xcworkspace")); write(d, "TidyList.xcworkspace/contents.xcworkspacedata", '<Workspace version = "1.0"><FileRef location = "group:App/TidyList.xcodeproj"></FileRef></Workspace>'); }, (r) => (r.project.infoPlist?.file !== "TidyList/Info.plist" || r.project.pbxproj?.file !== "App/" + PBX ? `plist ${r.project.infoPlist?.file}, pbx ${r.project.pbxproj?.file}` : null));
odd("Android app module behind a convention plugin is found", NATIVE, (d) => edit(d, "android/app/build.gradle.kts", (t) => t.replace("alias(libs.plugins.android.application)", 'id("io.tidylist.android-compose-application")')), (r) => (!r.project.manifest || !r.profile.android ? "no Android app found" : null));
odd("AGP 9 optimization { enable = true } is R8 on", NATIVE, (d) => edit(d, "android/app/build.gradle.kts", (t) => t.replace(/isMinifyEnabled = true\n\s*proguardFiles\([^\n]*\)/, "optimization {\n                enable = true\n            }")), (r) => (rule(r, "android-r8-off").length ? "R8 called off" : null));
odd("Lorem ipsum in a preview inside a helper is sample data", NATIVE, (d) => write(d, "TidyList/ListPreviews.swift", 'import SwiftUI\n\nstruct ListView_Previews: PreviewProvider {\n    static var previews: some View { ListView(model: makeModel()) }\n\n    private static func makeModel() -> ListModel {\n        ListModel(title: "Lorem ipsum dolor sit amet")\n    }\n}\n\nextension ListModel {\n    static var example = ListModel(title: "Coming soon")\n    func loadDummyData() {\n        title = "Lorem ipsum"\n    }\n}\n'), (r) => (rule(r, "placeholder-content").length ? rule(r, "placeholder-content")[0].evidence.map((e) => e.file + ":" + e.line).join(", ") : null));
odd("Lorem ipsum in real screen code is still caught", NATIVE, (d) => write(d, "TidyList/AboutView.swift", 'import SwiftUI\n\nstruct AboutView: View {\n    var body: some View {\n        Text("Lorem ipsum dolor sit amet")\n    }\n}\n'), (r) => (!rule(r, "placeholder-content").length ? "missed" : null));
odd("code that writes a PEM header isn't a leaked key", NATIVE, (d) => write(d, "TidyList/Keys.swift", 'func pem(_ body: String) -> String {\n    var result = body\n    result.insert(contentsOf: "-----BEGIN PRIVATE KEY-----\\n", at: result.startIndex)\n    return result\n}\n'), (r) => (rule(r, "exposed-secrets").length ? "flagged" : null));
odd("a real private key in the app is still caught", NATIVE, (d) => write(d, "TidyList/Keys.swift", `let key = """\n-----BEGIN PRIVATE KEY-----\n${"MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7".repeat(2)}\n-----END PRIVATE KEY-----\n"""\n`), (r) => (!rule(r, "exposed-secrets").length ? "missed" : null));
odd("local addresses that aren't dev servers stay quiet", FLUTTER, (d) => write(d, "lib/servers.dart", "const referrer = 'http://localhost';\nfinal field = TextField(decoration: InputDecoration(hintText: 'http://localhost:11434'));\nvoid populateTestLoginInfo() {\n  server.text = 'http://10.1.15.216:2283/api';\n}\n"), (r) => (rule(r, "dev-urls").length ? rule(r, "dev-urls")[0].evidence.map((e) => e.text).join(" | ") : null));
odd("a dev server the app calls is still caught", FLUTTER, (d) => write(d, "lib/api.dart", "final api = Dio(BaseOptions(baseUrl: 'http://192.168.1.20:8080/api'));\n"), (r) => (!rule(r, "dev-urls").length ? "missed" : null));
odd("premium flags in Swift previews aren't unlocks", NATIVE, (d) => write(d, "TidyList/ItemPreviews.swift", "#if DEBUG\nprivate enum ItemPreviewData {\n    static var state: ItemState {\n        ItemState(\n            name: \"Milk\",\n            hasPremium: true,\n        )\n    }\n}\n#endif\n"), (r) => (rule(r, "hardcoded-unlock").length ? "flagged" : null));
odd("a purchase TODO next to real StoreKit handling is an old note", NATIVE, (d) => write(d, "TidyList/Store.swift", "// TODO: support pending purchases\nfunc listen() async {\n    for await result in Transaction.updates {\n        if case .verified(let t) = result { await t.finish() }\n    }\n}\n"), (r) => (rule(r, "hardcoded-unlock").some((f) => f.severity === "blocker") ? "called a blocker" : null));
const flutterCam = (d, source, text) => { write(d, "lib/scan.dart", `import 'package:image_picker/image_picker.dart';\nFuture<void> scan() async {\n  final photo = await ImagePicker().pickImage(source: ImageSource.${source});\n}\n`); edit(d, "ios/Runner/Info.plist", (s) => s.replace(/(<key>NSCameraUsageDescription<\/key>\s*<string>)[^<]*(<\/string>)/, text == null ? "" : `$1${text}$2`)); };
odd("image_picker camera with vague text", FLUTTER, (d) => flutterCam(d, "camera", "This app needs camera access."), (r) => (!rule(r, "ios-purpose-strings").some((f) => /NSCameraUsageDescription is too vague/.test(f.message)) ? "vague camera text missed" : null));
odd("image_picker camera with no camera text", FLUTTER, (d) => flutterCam(d, "camera", null), (r) => (!rule(r, "ios-purpose-strings").some((f) => /opens the camera through/.test(f.message)) ? `got: ${rule(r, "ios-purpose-strings").map((f) => f.message)}` : null));
odd("image_picker gallery only doesn't need camera text", FLUTTER, (d) => flutterCam(d, "gallery", null), (r) => (rule(r, "ios-purpose-strings").length ? rule(r, "ios-purpose-strings")[0].message : null));
const FG = "android/app/build.gradle";
odd("Flutter release signed with the debug key", FLUTTER, (d) => edit(d, FG, (s) => s.replace("signingConfig signingConfigs.release", "signingConfig signingConfigs.debug")), (r) => { const f = rule(r, "android-debug-signing"); return f.length !== 1 || f[0].severity !== "blocker" ? `got ${f.map((x) => x.severity)}` : null; });
const kts = (sign) => `plugins {\n    id("com.android.application")\n    id("dev.flutter.flutter-gradle-plugin")\n}\nandroid {\n    namespace = "app.tidylist"\n    defaultConfig {\n        targetSdk = 36\n    }\n    buildTypes {\n        release {\n            // TODO: Add your own signing config for the release build.\n            ${sign}\n        }\n    }\n}\n`;
odd("Flutter template's Kotlin debug signing is caught", FLUTTER, (d) => { fs.rmSync(path.join(d, FG)); write(d, FG + ".kts", kts('signingConfig = signingConfigs.getByName("debug")')); }, (r) => (rule(r, "android-debug-signing").length !== 1 ? "missed" : null));
odd("Kotlin fallback to the debug key stays quiet", FLUTTER, (d) => { fs.rmSync(path.join(d, FG)); write(d, FG + ".kts", kts('signingConfig = if (keystorePropertiesFile.exists()) signingConfigs.getByName("release") else signingConfigs.getByName("debug")')); }, (r) => (rule(r, "android-debug-signing").length ? "flagged" : null));
odd("StoreKit 2 entitlements without a restore button is a warning, not a blocker", NATIVE, (d) => { edit(d, "TidyList/PaywallView.swift", (t) => t.replace(/.*[Rr]estore.*\n/g, "")); write(d, "TidyList/Entitlements.swift", "func refresh() async {\n    for await result in Transaction.currentEntitlements { _ = result }\n}\n"); }, (r) => { const f = rule(r, "restore-purchases"); return f.length !== 1 || f[0].severity !== "warning" ? `got ${f.map((x) => x.severity).join(",") || "nothing"}` : null; });
odd("mock review gives Flutter starting points", FLUTTER, (d) => write(d, "lib/cam.dart", "Future<void> f() => Permission.camera.request();"), (r) => { const out = mockReview(r, { store: "apple" }); return !/App starts in: lib\/main\.dart/.test(out) || !/camera: lib\/cam\.dart:1/.test(out) || /JS\/TS/.test(out) ? "missing entry or permission line" : null; });
console.log(`FLUTTER AND NATIVE: ${fwCases} planted problems and the clean apps checked`);
console.log(`FALSE ALARMS: ${Object.keys(QUIET).length} known cases checked`);
console.log(`RECALL: ${pass}/${Object.keys(CASES).length} rules caught their planted problem`);
if (missingCases.length) console.log("No recall case for:", missingCases.join(", "));
if (fails.length) { console.log("FAILED:\n- " + fails.join("\n- ")); process.exitCode = 1; }

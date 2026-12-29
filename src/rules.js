// The rulebook. Plain code checks, so results are repeatable and run offline.
// Each rule: id, platform (ios | android | both), guideline, title, severity (blocker | warning | info),
// confidence (high | medium | low: how sure the code signal is), why (what happens if ignored),
// ignoreIf (when it is genuinely fine), verified date, and run(project, profile) -> findings.
import fs from "node:fs";
import path from "node:path";
import { grep, hasDep, depFile } from "./project.js";
import { DEPS } from "./profile.js";
import { buildAppMap } from "./appmap.js";
import { manifestCheck, appCodeReasons } from "./privacy.js";

// The app map is built once per scan and shared by the rules that need it.
export const appMap = (p) => (p._appmap ||= buildAppMap(p));

const DEMO_FILES = /(design-?system|designer-?mode|playground|showcase|style-?demo|storybook|sandbox|catalog|dev-?api|dev-?server|mock-?server|debug-?menu|dev-?menu)/i;
export const RULES_VERSION = "2026-12-29";
const V = "2026-12-15";

// ---------- helpers ----------
const PERMISSION_MAP = [
  // code: the same access in Swift or Objective-C, or through Flutter's permission_handler (Flutter and native apps only).
  { deps: ["expo-camera", "react-native-vision-camera", "react-native-camera"], key: "NSCameraUsageDescription", plugin: "cameraPermission", what: "camera",
    // Image pickers open the camera too, and need the same text: Flutter image_picker, expo-image-picker, react-native-image-picker and crop-picker.
    pickers: ["expo-image-picker", "react-native-image-picker", "react-native-image-crop-picker"], via: /ImageSource\.camera\b|launchCameraAsync\s*\(|requestCameraPermissionsAsync\s*\(|useCameraPermissions\s*\(|\blaunchCamera\s*\(|\bopenCamera\s*\(/, code: /AVCaptureDevice\.(requestAccess|default|authorizationStatus)\(\s*(for:\s*)?(\.video|AVMediaType(Video|\.video))|AVCaptureDevice\.default\(\s*\.builtIn\w*Camera|sourceType\s*=\s*\.camera|Permission\.camera\b/ },
  { deps: ["expo-image-picker", "react-native-image-picker", "react-native-image-crop-picker", "expo-media-library"], key: "NSPhotoLibraryUsageDescription", plugin: "photosPermission", what: "photo library", code: /PHPhotoLibrary\.(requestAuthorization|authorizationStatus)|PHAsset\.fetchAssets|Permission\.photos\b/ },
  { deps: ["expo-location", "react-native-geolocation-service", "@react-native-community/geolocation"], key: "NSLocationWhenInUseUsageDescription", plugin: "locationWhenInUsePermission", what: "location", code: /\.requestWhenInUseAuthorization\(\)|\.requestAlwaysAuthorization\(\)|CLLocationButton|Permission\.location(WhenInUse|Always)?\b/ },
  { deps: ["expo-contacts", "react-native-contacts"], key: "NSContactsUsageDescription", plugin: "contactsPermission", what: "contacts", code: /CNContactStore\(\)|Permission\.contacts\b/ },
  { deps: ["expo-audio", "expo-av", "react-native-audio-recorder-player", "@react-native-voice/voice"], key: "NSMicrophoneUsageDescription", plugin: "microphonePermission", what: "microphone", use: /useAudioRecorder|Audio\.Recording|requestRecordingPermissionsAsync|startRecording|AudioRecorder|Voice\.start|getUserMedia|startRecorder|SpeechToText\(\)/, code: /AVAudioRecorder\(|requestRecordPermission|AVAudioApplication\.requestRecordPermission|AVCaptureDevice\.(requestAccess|authorizationStatus)\(\s*(for:\s*)?(\.audio|AVMediaType(Audio|\.audio))|SFSpeechRecognizer\(|Permission\.microphone\b/ },
  { deps: ["expo-calendar", "react-native-calendar-events"], key: "NSCalendarsUsageDescription", plugin: "calendarPermission", what: "calendar", also: /^NS(Calendars|Reminders)\w*UsageDescription$/, code: /EKEventStore\(\)|Permission\.calendar(FullAccess)?\b/ },
  { deps: ["expo-local-authentication", "react-native-biometrics"], key: "NSFaceIDUsageDescription", plugin: "faceIDPermission", what: "Face ID", code: /LAContext\(\)/ },
  { deps: ["expo-tracking-transparency", "react-native-tracking-transparency"], key: "NSUserTrackingUsageDescription", plugin: "userTrackingPermission", what: "tracking", code: /ATTrackingManager\.requestTrackingAuthorization|Permission\.appTrackingTransparency\b/ },
  { deps: ["react-native-health", "@kingstinct/react-native-healthkit"], key: "NSHealthShareUsageDescription", plugin: "healthSharePermission", what: "health data", code: /HKHealthStore\(\)/ },
];
const VAGUE = [/allow \$\(PRODUCT_NAME\) to access/i, /^this app (needs|requires|uses)/i, /^(needed|required|access|permission)\.?$/i, /for (app )?functionality/i];
// "This app needs your camera" is vague; "This app needs your camera to scan barcodes" says why.
const isVague = (s) => !s || s.length < 25 || VAGUE.some((r) => r.test(s) && !(r === VAGUE[1] && /\b(to|so|for)\s+\w+\s+\w+/i.test(s.replace(VAGUE[1], ""))));

function permissionTexts(p) {
  const found = {};
  const add = (k, v, file) => { if (!found[k]) found[k] = { value: v, file }; };
  if (p.infoPlist?.text) {
    const re = /<key>(NS\w+UsageDescription)<\/key>\s*<string>([\s\S]*?)<\/string>/g;
    let m; while ((m = re.exec(p.infoPlist.text))) add(m[1], m[2].trim(), p.infoPlist.file);
  }
  // Localized texts: "NSCameraUsageDescription" = "…"; in InfoPlist.strings.
  if (p.infoPlistStrings?.text) {
    const re = /"?(NS\w+UsageDescription)"?\s*=\s*"((?:\\.|[^"\\])*)"\s*;/g;
    let m; while ((m = re.exec(p.infoPlistStrings.text))) add(m[1], m[2].trim(), p.infoPlistStrings.file);
  }
  // Generated Info.plist: INFOPLIST_KEY_NSCameraUsageDescription = "…"; in the Xcode project.
  if (p.pbxproj?.text) {
    const re = /INFOPLIST_KEY_(NS\w+UsageDescription) = ("((?:\\.|[^"\\])*)"|[^;\s]+);/g;
    let m; while ((m = re.exec(p.pbxproj.text))) add(m[1], (m[3] ?? m[2]).replace(/\\"/g, '"').trim(), p.pbxproj.file);
  }
  const cfg = p.appConfigText || ""; let m;
  // Read to the matching quote, so an apostrophe ("You'll use...") doesn't cut the text short.
  const clean = (t) => t.replace(/\\n/g, " ").replace(/\\(.)/g, "$1").trim();
  const re1 = /["']?(NS\w+UsageDescription)["']?\s*:\s*(["'`])((?:\\.|(?!\2)[^\\])*)\2/g;
  while ((m = re1.exec(cfg))) add(m[1], clean(m[3]), p.appConfigFile);
  const re2 = /["']?(\w+Permission)["']?\s*:\s*(["'`])((?:\\.|(?!\2)[^\\])*)\2/g;
  while ((m = re2.exec(cfg))) add(`plugin:${m[1]}`, clean(m[3]), p.appConfigFile);
  return found;
}

const SENSITIVE_ANDROID = {
  "android.permission.READ_SMS": "SMS and Call Log policy: needs a declaration form and is rarely approved",
  "android.permission.RECEIVE_SMS": "SMS and Call Log policy: needs a declaration form",
  "android.permission.SEND_SMS": "SMS and Call Log policy: needs a declaration form",
  "android.permission.READ_CALL_LOG": "SMS and Call Log policy: needs a declaration form",
  "android.permission.ACCESS_BACKGROUND_LOCATION": "Background location: needs a declaration, an in-app prominent disclosure and a review video",
  "android.permission.QUERY_ALL_PACKAGES": "Package visibility policy: needs a declaration and a core use case",
  "android.permission.MANAGE_EXTERNAL_STORAGE": "All files access: needs a declaration and is rarely approved",
  "android.permission.REQUEST_INSTALL_PACKAGES": "Request install packages policy: needs a declaration",
  "android.permission.SYSTEM_ALERT_WINDOW": "Draws over other apps: reviewers look for a clear core use",
  "android.permission.USE_EXACT_ALARM": "Exact alarm policy: only for alarm, timer and calendar apps",
  "android.permission.SCHEDULE_EXACT_ALARM": "Exact alarms: declare the use in Play Console; most apps should use inexact alarms",
  "android.permission.FOREGROUND_SERVICE_LOCATION": "Foreground service type: declare it in Play Console with a video",
  "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK": "Foreground service type: declare it in Play Console",
  "android.permission.FOREGROUND_SERVICE_DATA_SYNC": "Foreground service type: declare it in Play Console",
  "android.permission.READ_MEDIA_IMAGES": "Photo and video permissions policy: use the photo picker unless broad media access is core",
  "android.permission.READ_MEDIA_VIDEO": "Photo and video permissions policy: use the photo picker unless broad media access is core",
  "android.permission.BIND_ACCESSIBILITY_SERVICE": "Accessibility API policy: needs a declaration and a strict core use",
};
function androidPermissions(p) {
  const set = new Map();
  const add = (perm, file) => { if (!set.has(perm)) set.set(perm, file); };
  const removed = new Set();
  const norm = (s) => (s.includes(".") ? s : `android.permission.${s}`);
  if (p.manifest?.text) {
    // <uses-permission android:name="…" tools:node="remove" /> strips a permission a library added.
    for (const tag of p.manifest.text.match(/<uses-permission(-sdk-23)?\b[^>]*>/g) || []) {
      const name = tag.match(/android:name="(android\.permission\.[A-Z_.]+|com\.google\.android\.gms\.permission\.AD_ID)"/)?.[1];
      if (!name) continue;
      if (/tools:node="remove"/.test(tag)) removed.add(name); else add(name, p.manifest.file);
    }
  }
  const block = (p.appConfigText.match(/["']?android["']?\s*:\s*\{[\s\S]*?["']?permissions["']?\s*:\s*\[([\s\S]*?)\]/) || [])[1] || "";
  const re2 = /["']((?:android\.permission\.)?[A-Z][A-Z_]{5,}|com\.google\.android\.gms\.permission\.AD_ID)["']/g;
  let m; while ((m = re2.exec(block))) add(norm(m[1]), p.appConfigFile);
  // Expo: android.blockedPermissions removes them at build time.
  const blocked = (p.appConfigText.match(/["']?blockedPermissions["']?\s*:\s*\[([\s\S]*?)\]/) || [])[1] || "";
  while ((m = re2.exec(blocked))) removed.add(norm(m[1]));
  for (const r of removed) set.delete(r);
  return set;
}
function targetSdk(p) {
  for (const g of p.gradle) { const m = g.text.match(/targetSdk(?:Version)?\s*[=:]?\s*(\d{2})/); if (m) return { value: +m[1], file: g.file }; }
  // targetSdk = libs.versions.targetSdk.get().toInt(): the number is in gradle/libs.versions.toml.
  const ref = p.gradle.map((g) => g.text.match(/targetSdk(?:Version)?\s*[=:(]?\s*libs\.versions\.([\w.]+?)\.get\(\)/)?.[1]).find(Boolean);
  if (ref && p.versionCatalog) {
    const key = ref.replace(/[._-]/g, "[._-]");
    const m = p.versionCatalog.text.match(new RegExp(`^\\s*${key}\\s*=\\s*"(\\d{2})"`, "m"));
    if (m) return { value: +m[1], file: p.versionCatalog.file };
  }
  const m = p.appConfigText.match(/targetSdkVersion["']?\s*:\s*(\d{2})/);
  return m ? { value: +m[1], file: p.appConfigFile } : null;
}

// ---------- R8 (code shrinking) in Android release builds ----------
// Globs such as "assets/*" aren't comments, so a block comment must follow a space or start the text.
const noComments = (t) => t.replace(/(^|\s)\/\*[\s\S]*?\*\//g, "$1").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
const lineWith = (text, re) => { const i = text.split("\n").findIndex((l) => re.test(l)); return i < 0 ? {} : { line: i + 1, text: text.split("\n")[i].trim().slice(0, 160) }; };
// The text inside name { ... }, matched to its closing brace.
function gradleBlock(text, name) {
  const m = new RegExp(`(?:^|[\\s("'])${name}["')]*\\s*\\{`).exec(text); if (!m) return null;
  let depth = 1, i = m.index + m[0].length; const from = i;
  for (; i < text.length && depth; i++) { if (text[i] === "{") depth++; else if (text[i] === "}") depth--; }
  return text.slice(from, i - 1);
}
const gradleProp = (p, key) => { const m = (p.gradleProps?.text || "").match(new RegExp(`^\\s*${key.replace(/\./g, "\\.")}\\s*[=:]\\s*(true|false)\\s*$`, "m")); return m ? m[1] === "true" : null; };
// true, false, or null when the value can't be worked out from the files.
function gradleBool(p, text, expr, depth = 0) {
  expr = expr.trim();
  if (/^\(?\s*(true|false)\s*\)?$/.test(expr)) return /true/.test(expr);
  const prop = expr.match(/(?:findProperty|property|hasProperty|gradleProperty)\(\s*["']([\w.]+)["']\s*\)/)?.[1];
  if (prop) {
    const set = gradleProp(p, prop); if (set != null) return set;
    const fallback = expr.match(/\?:\s*["']?(true|false)/)?.[1];
    return fallback ? fallback === "true" : null;
  }
  const name = expr.match(/^(?:project\.)?(?:ext\.)?([A-Za-z_]\w*)$/)?.[1];
  if (!name || depth > 2) return null;
  const def = text.match(new RegExp(`(?:def|val|var|ext\\.|boolean|Boolean)\\s*${name}\\s*(?::\\s*Boolean\\s*)?=\\s*(.+)`))?.[1];
  return def ? gradleBool(p, text, def, depth + 1) : null;
}
// { on: true | false | null, ev } where ev is the line that decides it.
function r8State(p) {
  const g = p.gradle.find((x) => x.app);
  const cfg = noComments(p.appConfigText || "");
  const opt = cfg.match(/["']?enable(?:Minify|Proguard)InReleaseBuilds["']?\s*:\s*([^,}\n]+)/);
  if (opt && !/^false\b/.test(opt[1].trim())) return { on: /^true\b/.test(opt[1].trim()) ? true : null };
  // The app's own config plugins can switch it on too.
  if (p.sources.some((s) => !s.pkg && !/^(ios|android)\//.test(s.file) && /enable(Minify|Proguard)InReleaseBuilds|minifyEnabled/.test(s.text) && s.file !== p.appConfigFile)) return { on: null };
  if (!g) {
    if (p.framework !== "expo") return { on: null };
    return { on: false, ev: opt ? { file: p.appConfigFile, ...lineWith(p.appConfigText, /enable(Minify|Proguard)InReleaseBuilds/) } : { file: p.appConfigFile || "package.json", text: "enableMinifyInReleaseBuilds isn't set" } };
  }
  const text = noComments(g.text);
  const types = gradleBlock(text, "buildTypes");
  const rel = types && gradleBlock(types, "release");
  const at = { file: g.file, ...lineWith(g.text, /^\s*(minifyEnabled|isMinifyEnabled)\b/) };
  if (rel == null) return { on: p.framework === "flutter" ? true : null };
  // Android Gradle Plugin 9: optimization { enable = true } in the release block.
  const agp9 = gradleBlock(rel, "optimization")?.match(/\benable\s*=\s*(\w+)/)?.[1];
  if (agp9 === "true") return { on: true, release: rel };
  const set = rel.match(/(?:\bminifyEnabled|\bisMinifyEnabled)\s*=?\s*(.+)/)?.[1];
  if (set == null) {
    // Not set: Android's default is off, unless another Gradle file of the app's own could set it.
    const own = [...text.matchAll(/apply\s*\(?\s*from\s*[:=]\s*(.+)/g)].some((m) => !/node_modules|\.\.\/\.\.\/node|react|sentry|codepush|fonts\.gradle/i.test(m[1]));
    // Flutter's Gradle plugin turns R8 on for release builds unless the app says otherwise.
    if (p.framework === "flutter") return { on: true, release: rel };
    return own || /minifyEnabled|isMinifyEnabled/.test(text) ? { on: null } : { on: false, ev: { file: g.file, ...lineWith(g.text, /^\s*buildTypes\b/), text: "no minifyEnabled in the release build type" } };
  }
  return { on: gradleBool(p, text, set), ev: at, release: rel };
}

// Consent for cookies, ads or tracking isn't consent to send data to an AI provider.
const OTHER_CONSENT = /cookie|gdpr|AdsConsent|\bUMP\b|(ads?|analytics|tracking|marketing)[-_ ]?consent|consent[-_ ]?(for )?(ads?|analytics|tracking|marketing)/i;

const infoText = (p) => (p.appConfigText || "") + "\n" + (p.infoPlist?.text || "") + "\n" + (p.pbxproj?.text || "");
const pkgEv = (list, p) => (p ? [...new Set(list.map((d) => depFile(p, d)))].map((file) => ({ file, text: list.filter((d) => depFile(p, d) === file).join(", ") })) : [{ file: "package.json", text: list.join(", ") }]);
// Fix text by kind of project: expo (also the default), rn, flutter, native.
const isNativeish = (p) => p.framework === "flutter" || p.framework === "native";
const by = (p, o) => (p.framework === "flutter" ? o.flutter : p.framework === "native" ? o.native : p.framework === "react-native" ? o.rn : null) ?? o.expo;
const plistName = (p) => p.infoPlist?.file || (p.framework === "flutter" ? "ios/Runner/Info.plist" : "Info.plist");

// SwiftUI #Preview / PreviewProvider and Compose @Preview blocks hold sample data that never ships.
function inPreview(p, hit) {
  const lines = (p.sources.find((s) => s.file === hit.file)?.text || "").split("\n");
  const indent = (l) => l.match(/^\s*/)[0].replace(/\t/g, "    ").length;
  let level = indent(lines[hit.line - 1] || "");
  // Walk out through the enclosing scopes (each less indented than the last): a preview, or sample data, if any of them is one.
  for (let i = hit.line - 2; i >= 0; i--) {
    const l = lines[i]; if (!l.trim()) continue;
    const ind = indent(l);
    if (ind >= level) continue;
    if (/^\s*#Preview\b|PreviewProvider\b/.test(l) || lines.slice(Math.max(0, i - 3), i + 1).some((x) => /^\s*@(\w+)?Previews?\b/.test(x))) return true;
    if (/^\s*(@\w+(\([^)]*\))?\s+)*((public|private|internal|fileprivate|final|open|static|override|lazy|const)\s+)*(struct|class|enum|extension|func|fun|actor|object|var|let|val)\b/.test(l)
      && /\b(func|fun|var|let|val|struct|class|object|enum|extension|actor)\s+\w*([Pp]review|[Ss]ample|[Ee]xample|[Mm]ock|[Dd]emo|[Dd]ummy|[Ff]ake|[Ss]tub|[Pp]laceholder)\w*/.test(l)) return true;
    level = ind;
    if (ind === 0) return false;
  }
  return false;
}

// Flutter and native apps: where the app starts, and where the code asks for each permission.
export function nativeFacts(p) {
  const code = p.sources.filter((s) => !s.server && !s.mock);
  const entries = [];
  const dartMain = code.find((s) => /(^|\/)lib\/main\.dart$/.test(s.file)) || code.find((s) => /\.dart$/.test(s.file) && /\bvoid\s+main\s*\(/.test(s.text));
  if (dartMain) entries.push(dartMain.file);
  if (p.framework === "native") {
    const ios = code.find((s) => /\.swift$/.test(s.file) && /^\s*@main\b|@UIApplicationMain/m.test(s.text)) || code.find((s) => /\.(m|swift)$/.test(s.file) && /UIApplicationMain\(/.test(s.text));
    if (ios) entries.push(ios.file);
    const blocks = (p.manifest?.text || "").split(/(?=<activity(?:-alias)?\b)/).filter((b) => /^<activity/.test(b) && /android\.intent\.category\.LAUNCHER/.test(b.split(/<\/activity(?:-alias)?>/)[0]));
    const head = blocks[0]?.match(/^<activity(?:-alias)?\b[^>]*>/)?.[0] || "";
    const cls = (head.match(/android:targetActivity="([^"]+)"/) || head.match(/android:name="([^"]+)"/))?.[1].split(".").pop();
    const file = cls && code.find((s) => new RegExp(`(^|/)${cls}\\.(kt|java)$`).test(s.file));
    if (file) entries.push(file.file);
  }
  const permissions = [];
  for (const m of PERMISSION_MAP) {
    if (!m.code) continue;
    for (const h of grep(p, m.code, { limit: 2, code: true })) permissions.push({ what: m.what, file: h.file, line: h.line });
  }
  return { entries, permissions };
}

// ---------- rules ----------
export const RULES = [
  // ===== Build and upload requirements =====
  {
    id: "ios-sdk-26", platform: "ios", guideline: "App Store Connect upload requirement (iOS 26 SDK, April 2026)",
    title: "Expo SDK too old to build with the required iOS 26 SDK", severity: "blocker", confidence: "medium", verified: V,
    why: "Since April 2026, uploads must be built with Xcode 26 and the iOS 26 SDK. Older Expo SDKs often fail to build there or are refused at upload.",
    ignoreIf: "you already build with Xcode 26 (for example a custom EAS image) and the upload succeeds.",
    run(p, pr) {
      if (p.framework !== "expo" || !pr.expoSdk || pr.expoSdk.major >= 54) return [];
      return [{ message: `This project uses Expo SDK ${pr.expoSdk.major}. Expo recommends SDK 54 or later for the iOS 26 SDK requirement.`, evidence: [{ file: "package.json", text: `expo ${pr.expoSdk.raw}` }], fix: "Upgrade to Expo SDK 54 or later (npx expo install expo@latest && npx expo install --fix), then rebuild with EAS." }];
    },
  },
  {
    id: "android-16kb", platform: "android", guideline: "Google Play 16 KB page size requirement",
    title: "Native libraries may not support 16 KB memory pages", severity: "blocker", confidence: "medium", verified: V,
    why: "Apps targeting Android 15+ must support 16 KB page sizes on 64-bit devices. Play Console already warns, and from 1 February 2027 updates that don't support them can't be released.",
    ignoreIf: "Play Console's App bundle explorer shows your bundle as 16 KB compatible.",
    run(p, pr) {
      const out = [];
      if (p.framework === "expo" && pr.expoSdk) {
        const e = pr.expoSdk;
        if (e.major < 53 || (e.major === 53 && e.minor === 0 && e.patch < 14)) out.push({ message: `Expo ${e.raw} is older than the first version with 16 KB support (expo 53.0.14).`, evidence: [{ file: "package.json", text: `expo ${e.raw}` }], fix: "Upgrade to Expo SDK 53 (53.0.14+) or later and run npx expo install --fix. Check other native libraries too." });
      } else if (pr.reactNative && pr.reactNative.major === 0 && pr.reactNative.minor < 77) {
        out.push({ message: `React Native ${pr.reactNative.raw} predates built-in 16 KB support.`, evidence: [{ file: "package.json", text: `react-native ${pr.reactNative.raw}` }], fix: "Upgrade React Native (0.77 or later) and update native libraries, then check the bundle in Play Console." });
      }
      return out;
    },
  },
  {
    id: "android-target-sdk", platform: "android", guideline: "Google Play target API level",
    title: "Target SDK below what Google Play requires", severity: "blocker", confidence: "high", verified: V,
    why: "Since 31 August 2026, new apps and updates must target Android 16 (API 36) or Play won't accept them.",
    ignoreIf: "you were granted an extension in Play Console and it hasn't expired.",
    run(p, pr) {
      const t = targetSdk(p);
      // Nothing set and no android folder: Expo's own default applies, and before SDK 54 that is below API 36.
      if (!t && p.framework === "expo" && !p.gradle.length && pr.expoSdk && pr.expoSdk.major < 54 && !/targetSdkVersion/.test(noComments(p.appConfigText || ""))) {
        return [{ message: `Expo SDK ${pr.expoSdk.major} targets an API level below 36 by default, and this project doesn't set its own.`, evidence: [{ file: "package.json", text: `expo ${pr.expoSdk.raw}` }], fix: "Upgrade to Expo SDK 54 or later, which targets API 36, then run npx expo install --fix and test edge-to-edge and permission changes." }];
      }
      if (!t || t.value >= 36) return [];
      return [{ message: `targetSdk is ${t.value}; Google Play requires 36 or higher.`, evidence: [{ file: t.file, text: `targetSdk ${t.value}` }], fix: by(p, { expo: "Raise targetSdk to 36 (Expo: a current SDK or expo-build-properties android.targetSdkVersion) and test edge-to-edge and permission changes.", flutter: "Set targetSdk = 36 in android/app/build.gradle (or upgrade Flutter, whose flutter.targetSdkVersion follows Play's minimum), then test edge-to-edge and permission changes.", native: "Raise targetSdk to 36 in the app module's Gradle file, then test edge-to-edge and permission changes." }) }];
    },
  },
  {
    id: "android-debug-signing", platform: "android", guideline: "Google Play app signing: uploads signed in debug mode are rejected",
    title: "Release build signed with the debug key", severity: "blocker", confidence: "high", verified: "2026-12-29",
    why: "Google Play refuses an app bundle or APK signed with the debug key, so the upload fails before review starts.",
    ignoreIf: "your release builds are signed somewhere else, for example by EAS Build, fastlane or a CI step that signs the bundle with your upload key.",
    run(p) {
      const g = p.gradle.find((x) => x.app); if (!g) return [];
      // EAS Build signs with the credentials it holds, whatever the Gradle file says.
      if (["expo", "react-native"].includes(p.framework) && fs.existsSync(path.join(p.root, "eas.json"))) return [];
      const text = noComments(g.text);
      const rel = gradleBlock(gradleBlock(text, "buildTypes") || "", "release");
      if (!rel) return [];
      const DEBUG = /signingConfigs\s*(\.\s*debug\b|\.(getByName|named|getAt)\(\s*["']debug["']\s*\)|\[\s*["']debug["']\s*\])/;
      const sets = [...rel.matchAll(/\bsigningConfig\s*=?\s*([^\n]+)/g)].map((m) => m[1].trim());
      // Only when every release signing line is the debug key, with no condition: "use the real key if it's there, else debug" is a fallback.
      if (!sets.length || !sets.every((v) => DEBUG.test(v))) return [];
      if (sets.some((v) => /\?|\bif\b|\belse\b|takeIf|takeUnless/.test(v)) || /\bif\s*\(|\belse\b|\bwhen\s*[({]/.test(rel)) return [];
      // A "debug" signing config pointed at another keystore isn't the debug key.
      const dbg = gradleBlock(gradleBlock(text, "signingConfigs") || "", "debug");
      const store = dbg?.match(/storeFile\s*=?\s*[^\n]*/)?.[0];
      if (store && !/debug/i.test(store)) return [];
      // The line in the release build type (the debug build type usually has the same line first).
      const lines = g.text.split("\n"); let inRel = false, at = -1;
      for (let i = 0; i < lines.length; i++) {
        if (/^\s*(release|getByName\(\s*["']release["']\s*\)|named\(\s*["']release["']\s*\))\s*\{/.test(lines[i])) inRel = true;
        if (inRel && /\bsigningConfig\b/.test(lines[i]) && DEBUG.test(lines[i])) { at = i; break; }
      }
      const ev = [{ file: g.file, ...(at >= 0 ? { line: at + 1, text: lines[at].trim() } : { text: "release build type uses signingConfigs.debug" }) }];
      const fix = by(p, {
        flutter: "Create an upload keystore, keep its passwords in android/key.properties (out of git), add a release signingConfig that reads it and use signingConfigs.release in buildTypes.release (docs.flutter.dev/deployment/android).",
        rn: "Generate an upload keystore, add a release signingConfig (the template's MYAPP_UPLOAD_* properties in ~/.gradle/gradle.properties) and use it in buildTypes.release, or build with EAS, which signs for you.",
        native: "Add a release signingConfig with your upload key, read from local properties or environment variables that aren't committed, and use it in buildTypes.release.",
        expo: "Build with EAS (it signs with your upload key), or add a release signingConfig if you build locally.",
      });
      // CI or fastlane that signs the bundle afterwards (or injects the key into Gradle) makes this a check, not a fault.
      const SIGNS = /android\.injected\.signing|apksigner|jarsigner|sign-android-release|signingKeyBase64|android_signing|upload[-_ ]?keystore/i;
      // Looks in CI files, fastlane and release or signing scripts, from the app up to the repository's top folder.
      const ci = [];
      const SCRIPT = /^(Fastfile|codemagic\.ya?ml|bitrise\.ya?ml|\.gitlab-ci\.ya?ml|Jenkinsfile|[\w.-]*(release|sign|deploy|publish|upload|build)[\w.-]*\.(sh|py|rb|ya?ml|gradle|kts))$/i;
      const SKIP = /^(node_modules|build|\.gradle|Pods|\.dart_tool|\.git|DerivedData|vendor)$/;
      const look = (dir, depth) => {
        let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of ents) {
          if (ci.length) return;
          const f = path.join(dir, e.name);
          if (e.isDirectory()) { if (depth < 4 && !SKIP.test(e.name)) look(f, depth + 1); continue; }
          if (!SCRIPT.test(e.name) && !/[\\/]\.github[\\/]workflows$/.test(dir)) continue;
          let t = ""; try { t = fs.statSync(f).size < 500000 ? fs.readFileSync(f, "utf8") : ""; } catch {}
          if (SIGNS.test(t)) ci.push(path.relative(p.root, f));
        }
      };
      // The repository's top folder, if it's within a few levels; otherwise just the app folder.
      let top = p.root;
      for (let dir = p.root, i = 0; i < 4; i++, dir = path.dirname(dir)) if (fs.existsSync(path.join(dir, ".git"))) { top = dir; break; }
      look(top, 0);
      if (ci.length) return [{ severity: "warning", confidence: "medium", message: `The release build type is signed with the debug key, but ${ci[0]} seems to sign the build separately. Make sure the bundle you upload carries your upload key.`, evidence: ev, fix }];
      return [{ message: "The release build is signed with the debug key. Google Play rejects the upload.", evidence: ev, fix }];
    },
  },
  {
    id: "android-r8-off", platform: "android", guideline: "Google Play memory and DEX code optimization (15 February 2027)",
    title: "Release code isn't fully shrunk and optimized (R8)", severity: "warning", confidence: "low", verified: "2026-12-19",
    why: "From 15 February 2027, apps with more than 10 MB of DEX code (games: 50 MB) need at least 25% shrinking, optimization and obfuscation. Google says missing it may affect visibility and publishing on Google Play. The Expo and React Native templates leave R8 off.",
    ignoreIf: "Play Console's App bundle explorer shows your DEX code is under 10 MB (50 MB for games), or each percentage is already 25% or more.",
    run(p, pr) {
      if (p.framework === "unknown") return [];
      const r8 = r8State(p);
      const guide = "Test a release build on a real device before shipping: R8 can remove code that's only reached by reflection.";
      if (r8.on === false) {
        const expoFix = "Add expo-build-properties with android.enableMinifyInReleaseBuilds: true.";
        const gradleFix = "Set minifyEnabled (or the flag it reads, such as enableProguardInReleaseBuilds or android.enableMinifyInReleaseBuilds) to true for release, with getDefaultProguardFile(\"proguard-android-optimize.txt\").";
        return [{ message: "R8 is off in release builds, so your Java and Kotlin code ships without shrinking, optimization or obfuscation. The scan can't see your DEX size, so check that in Play Console first.", evidence: [r8.ev], fix: `${p.framework !== "expo" ? gradleFix : p.gradle.length ? `If Expo generates your android folder: ${expoFix} If you maintain it yourself: ${gradleFix}` : expoFix} ${guide}` }];
      }
      if (r8.on !== true) return [];
      // R8 is on, but a setting can still turn one of the three measures off.
      const out = [];
      const off = (what, evidence, fix) => out.push({ message: `R8 is on, but ${what}, so that percentage in Play Console will be at or near 0.`, evidence: [evidence], fix: `${fix} ${guide}`, confidence: "medium" });
      const g = p.gradle.find((x) => /android\/app\/build\.gradle/.test(x.file));
      if (g && /getDefaultProguardFile\(\s*["']proguard-android\.txt["']/.test(r8.release || "")) off("the release build uses proguard-android.txt, which turns optimization off", { file: g.file, ...lineWith(g.text, /proguard-android\.txt/) }, "Use getDefaultProguardFile(\"proguard-android-optimize.txt\").");
      const rules = (p.proguard?.text || "");
      for (const [flag, what] of [["-dontoptimize", "-dontoptimize turns optimization off"], ["-dontobfuscate", "-dontobfuscate turns obfuscation off"], ["-dontshrink", "-dontshrink turns shrinking off"]]) {
        const re = new RegExp(`^\\s*${flag}\\b`);
        const hit = lineWith(rules, re);
        if (hit.line) off(what, { file: p.proguard.file, ...hit }, `Remove ${flag} from your ProGuard rules.`);
        else if (/extraProguardRules/.test(p.appConfigText) && new RegExp(`${flag}\\b`).test(p.appConfigText)) off(what, { file: p.appConfigFile, ...lineWith(p.appConfigText, new RegExp(flag)) }, `Remove ${flag} from extraProguardRules.`);
      }
      return out;
    },
  },
  {
    id: "privacy-manifest", platform: "ios", guideline: "Apple ITMS-91053 / ITMS-91061 (upload checks)",
    title: "No privacy manifest found", severity: "warning", confidence: "medium", verified: V,
    why: "Uploads using required-reason APIs get ITMS-91053 warnings; some SDKs without manifests block the upload with ITMS-91061.",
    ignoreIf: "your Expo SDK and libraries generate the manifest for you and your last upload had no ITMS-91053/91061 email.",
    run(p, pr) {
      if (p.framework === "unknown" || /privacyManifests/.test(p.appConfigText)) return [];
      // Flutter and native: check the app's own Swift and Objective-C code.
      if (isNativeish(p)) {
        const r = appCodeReasons(p);
        const missing = r.uses.filter((u) => !u.declared);
        if (!missing.length) return [];
        const names = missing.map((u) => `${u.cat.replace("NSPrivacyAccessedAPICategory", "")}${u.reason ? ` (${u.reason})` : ""}`).join(", ");
        return [{ message: r.manifest ? `Your code uses required-reason APIs that ${r.manifest} doesn't declare: ${names}.` : `Your code uses required-reason APIs and the app has no PrivacyInfo.xcprivacy: ${names}.`, evidence: missing.map((u) => u.hits[0]), fix: `${r.manifest ? `Add them to ${r.manifest}` : `Add a privacy manifest to the app target (Xcode > File > New > File > App Privacy${p.framework === "flutter" ? ", in ios/Runner" : ""})`} under NSPrivacyAccessedAPITypes, with the reason codes that are true for your app, and update SDKs to versions that ship their own manifests.`, confidence: "high" }];
      }
      if (p.privacyManifest) return [];
      // Expo SDK 50+ without an ios/ folder: prebuild writes a PrivacyInfo.xcprivacy covering React Native itself.
      // What can still fail is a third-party library that uses required-reason APIs without its own manifest.
      const managed = p.framework === "expo" && !p.infoPlist && (pr.expoSdk?.major || 0) >= 50;
      if (managed) {
        const mc = manifestCheck(p);
        if (!mc.checked) return [{ message: "Expo writes a privacy manifest for React Native when it builds; libraries without their own manifest can still cause ITMS-91053. Install dependencies (npm install) and scan again to check them.", evidence: [], severity: "info", confidence: "medium", fix: "Run privacy_forms after npm install to list libraries that need entries in ios.privacyManifests." }];
        const missing = mc.libs.filter((l) => !l.hasManifest && !/^(react-native|expo(-[\w-]+)?|@expo\/.+|react)$/.test(l.dep));
        if (!missing.length) return [];
        return [{ message: `${missing.length} librar${missing.length > 1 ? "ies use" : "y uses"} required-reason APIs without a privacy manifest: ${missing.slice(0, 5).map((l) => `${l.dep} (${l.uses.join(", ")})`).join("; ")}.`, evidence: missing.slice(0, 5).map((l) => ({ file: `node_modules/${l.dep}`, text: l.uses.join(", ") })), fix: "Update those libraries to versions that ship PrivacyInfo.xcprivacy, or declare their APIs in ios.privacyManifests.NSPrivacyAccessedAPITypes in app.json (reasons: UserDefaults CA92.1, FileTimestamp C617.1, SystemBootTime 35F9.1, DiskSpace E174.1)." }];
      }
      return [{ message: "No PrivacyInfo.xcprivacy in ios/ and no ios.privacyManifests in the Expo config.", evidence: [], fix: "Add ios.privacyManifests to app.json with NSPrivacyAccessedAPITypes (UserDefaults CA92.1, FileTimestamp C617.1, SystemBootTime 35F9.1, DiskSpace E174.1 as needed), and update SDKs to versions that ship manifests." }];
    },
  },
  {
    id: "export-compliance", platform: "ios", guideline: "App Store Connect export compliance",
    title: "Encryption declaration not set", severity: "info", confidence: "high", verified: V,
    why: "Without it, App Store Connect asks the export compliance question for every build, and the build waits until someone answers.",
    ignoreIf: "your app uses non-exempt encryption (custom cryptography beyond HTTPS); then answer the questions properly instead.",
    run(p) {
      if (/ITSAppUsesNonExemptEncryption|usesNonExemptEncryption/.test(infoText(p))) return [];
      return [{ message: by(p, { expo: "No ITSAppUsesNonExemptEncryption / ios.config.usesNonExemptEncryption setting found.", flutter: "No ITSAppUsesNonExemptEncryption setting found in Info.plist.", native: "No ITSAppUsesNonExemptEncryption setting found in Info.plist or the build settings." }), evidence: [], fix: by(p, { expo: "If the app only uses HTTPS and standard OS encryption, set ios.config.usesNonExemptEncryption: false in app.json (or ITSAppUsesNonExemptEncryption = NO in Info.plist).", flutter: `If the app only uses HTTPS and standard OS encryption, add ITSAppUsesNonExemptEncryption = NO (a Boolean, false) to ${plistName(p)}.`, native: `If the app only uses HTTPS and standard OS encryption, add ITSAppUsesNonExemptEncryption = NO to ${plistName(p)} (or INFOPLIST_KEY_ITSAppUsesNonExemptEncryption = NO in build settings).` }) }];
    },
  },

  // ===== App completeness =====
  {
    id: "dev-urls", platform: "both", guideline: "Apple 2.1 (App Completeness)",
    title: "Development or local server addresses in the app", severity: "blocker", confidence: "medium", verified: V,
    why: "If the release build calls a local or tunnel address, the reviewer sees broken screens and rejects under 2.1.",
    ignoreIf: "these addresses only run in development (inside if (__DEV__) or a dev-only config).",
    run(p) {
      const DEMO_PATH = /(design-?system|designer-?mode|playground|showcase|style-?demo|storybook|sandbox|catalog|dev-?api|dev-?server|mock-?server|debug-?menu|dev-?menu)/i;
      // Lines that name themselves as dev, debug, local or test setup, or sit next to a __DEV__ check, are skipped.
      const hits = grep(p, /https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+|[a-z0-9-]+\.ngrok(-free)?\.(io|app)|[a-z0-9-]+\.loca\.lt)/i, { limit: 30, code: true }).filter((h) => {
        // Look at the names around the address, not the address: "localhost:3000" isn't a dev setting called "localhost".
        const names = h.text.replace(/https?:\/\/[^\s'"`]+/g, "");
        if (/\b\w*(dev|debug|local|test|anvil|emulator|mock|e2e|sandbox|staging)\w*\s*[:=(]|defaultLaunchURL|\.(log|warn|info|debug)\(|window\.location/i.test(names)) return false;
        // Example text in an input, or a fallback for a setting that names itself as dev (EXPO_PUBLIC_DEV_API || "http://localhost").
        if (/placeholder|example\s*:/i.test(names) || /(^|[^A-Za-z])DEV_|_DEV(_|\b)/.test(names)) return false;
        // A folder with its own package.json that the app doesn't use is another project, such as a server or local test setup.
        const top = h.file.split("/")[0];
        if (!h.file.startsWith("..") && h.file.includes("/") && fs.existsSync(path.join(p.root, top, "package.json"))) return false;
        if (/(^|\/)(dev-?env|testing|mocha|web|desktop)\/|dev-?mode\.[jt]sx?$/i.test(h.file)) return false;
        // Shared workspace packages also hold developer tools, and local servers the code starts itself (localhost:${port}).
        if (h.file.startsWith("..") && (/(^|\/)(tools|scripts)\//.test(h.file) || /localhost:\$\{/.test(h.text))) return false;
        // Sign-in flows use a localhost redirect on purpose, and help text can show one as an example.
        if (/redirect_?ur[il]|authCodeUrl|TokenRequest/i.test(names) || /for example|e\.g\./i.test(h.text)) return false;
        // baseUrl next to a WebView is the page's origin, not a server the app calls.
        if (/baseUrl/.test(names) && /WebView/.test(p.sources.find((s) => s.file === h.file)?.text || "")) return false;
        if (DEMO_PATH.test(h.file)) return false;
        // https://localhost with no port is a common WebView origin, not a server address.
        if (/https:\/\/localhost/i.test(h.text) && !/http:\/\/|:\d{2,5}|\$\{/.test(h.text.match(/https?:\/\/[^\s'"`]+/)?.[0] || "")) return false;
        if (isNativeish(p)) {
          // A server the app starts itself on this device (localhost:$port), and sample data in previews.
          if (/(localhost|127\.0\.0\.1):(\$\{|\$\w|\\\()/.test(h.text) || inPreview(p, h)) return false;
          // http://localhost with no port is an internal origin or header value, not a dev server (those have ports).
          const url = h.text.match(/https?:\/\/[^\s'"`)\]]+/)?.[0] || "";
          if (/^https?:\/\/(localhost|127\.0\.0\.1)(?![:\d])/i.test(url)) return false;
          // Hint text in an input field, and code inside a branch or function named for development or testing.
          if (/hintText|labelText|helperText|\bhint\s*[:=]|\.hint\b/.test(names)) return false;
          const src = (p.sources.find((s) => s.file === h.file)?.text || "").split("\n");
          if (src.slice(Math.max(0, h.line - 4), h.line - 1).some((l) => /\b(case\s+[\w.]*|func|fun|void|Future<\w*>|static)\b[^\n]*(develop|debug|test|dummy|fake|sample)\w*/i.test(l) || /\b\w*(Develop|Debug|TestLogin|Test)\w*\s*[:(]/.test(l))) return false;
          // Network and VPN extensions talk to a proxy running on the device itself.
          if (/(PacketTunnel|NetworkExtension|Tunnel|VPN)[^/]*\//i.test(h.file) && /127\.0\.0\.1|localhost/.test(url)) return false;
        }
        if (/\.(startsWith|includes|endsWith|match|test)\(\s*['"`]https?:\/\/(localhost|127)|[!=]==?\s*['"`]https?:\/\/(localhost|127)/i.test(h.text)) return false;
        const src = p.sources.find((s) => s.file === h.file); if (!src) return true;
        const near = src.text.split("\n").slice(Math.max(0, h.line - 6), h.line).join("\n");
        return !/__DEV__|isDev\b|IS_DEV|IS_WEB\b|Platform\.OS\s*===\s*['"]web|window\.location|NODE_ENV\s*[!=]==?\s*['"](development|production)|isDebug|\.debug\b|kDebugMode|kReleaseMode|kProfileMode|kIsWeb|isDesktop|isMobile|Platform\.is(Linux|Windows|MacOS)|#if\s+(DEBUG|targetEnvironment\(simulator\))|BuildConfig\.(DEBUG|BUILD_TYPE)|isDebuggable/.test(near);
      }).slice(0, 5);
      if (!hits.length) return [];
      return [{ message: "The code contains local, LAN or tunnel URLs. Reviewers can't reach these.", evidence: hits, fix: by(p, { expo: "Point release builds at your production API (use an env variable per EAS profile) and keep local URLs behind __DEV__.", flutter: "Point release builds at your production API (--dart-define per flavor) and keep local URLs behind kDebugMode.", native: "Point release builds at your production API and keep local URLs behind #if DEBUG (iOS) or BuildConfig.DEBUG (Android)." }) }];
    },
  },
  {
    id: "hardcoded-unlock", platform: "both", guideline: "Apple 2.1 / 3.1.1",
    title: "Premium unlocked in code, or purchases left as a TODO", severity: "blocker", confidence: "high", verified: V,
    why: "Reviewers test purchases. Content unlocked without paying, or a purchase button that does nothing, is rejected.",
    ignoreIf: "the flag is only used in tests or a dev-only build.",
    run(p) {
      // A flag set to true right next to an entitlement check is the real purchase result, not a hand-made unlock.
      const flags = grep(p, /\b(isPro|isPremium|hasPro|hasPremium|isSubscribed|premiumUnlocked|proUnlocked)\s*[:=]\s*true\b/i, { limit: 20, code: true }).filter((h) => {
        const lines = p.sources.find((s) => s.file === h.file).text.split("\n");
        const near = lines.slice(Math.max(0, h.line - 5), h.line + 1).join("\n");
        if (/entitlements|customerInfo|\.active\b|isActive|expiration|GRANT|purchaseUpdated|receipt|status\s*===|currentEntitlements|Transaction\.|PurchaseState|purchaseStatus|verified/i.test(near)) return false;
        // Swift and Kotlin pass flags as arguments (hasPremium: true) in previews, sample data and test fixtures.
        if (isNativeish(p) && (inPreview(p, h) || /preview|fixture|mock|sample/i.test(h.file.split("/").pop()))) return false;
        // "isSubscribed" also means a socket or event subscription: only count it in purchase code.
        const text = lines.join("\n");
        if (/isSubscribed/i.test(h.text) && !/purchase|entitlement|revenuecat|paywall|premium|in-?app|storekit|billing/i.test(text)) return false;
        // A local flag that a listener or effect cleanup sets back to false is not an unlock.
        if (/\blet\s+isSubscribed/.test(h.text) && /\bisSubscribed\s*=\s*false\b/.test(text)) return false;
        return true;
      });
      const todos = grep(p, /\bTODO\b.*(storekit|revenuecat|purchase|paywall|\biap\b)/i, { limit: 3 });
      const hits = [...flags.slice(0, 3), ...todos].slice(0, 5);
      if (!hits.length) return [];
      // Only TODO notes, while real entitlement code exists elsewhere: probably an old note, not unfinished purchases.
      const wired = grep(p, isNativeish(p)
        // StoreKit, Play Billing and the Flutter purchase plugins finishing a purchase.
        ? /entitlements\.active|customerInfo\.entitlements|getCustomerInfo\(|purchasePackage\(|finishTransaction\(|getAvailablePurchases\(|\.finish\(\)|Transaction\.(updates|currentEntitlements)|acknowledgePurchase|consumeAsync|consumePurchase|queryPurchasesAsync|completePurchase\(|purchaseStream/
        : /entitlements\.active|customerInfo\.entitlements|getCustomerInfo\(|purchasePackage\(|finishTransaction\(|getAvailablePurchases\(/, { limit: 1, code: true });
      if (!flags.length && wired.length) return [{ message: "A TODO about purchases is still in the code, but real purchase code exists elsewhere, so it's probably an old note.", evidence: [...todos, ...wired.map((w) => ({ ...w, text: `purchases wired here: ${w.text}` }))].slice(0, 4), fix: "Check the TODO is done and delete it, so it doesn't mislead you or a reviewer reading crash logs.", severity: "info", confidence: "medium" }];
      return [{ message: "Premium looks switched on by hand, or purchase code was left unfinished.", evidence: hits, fix: by(p, { expo: "Wire the flag to the real purchase result (e.g. RevenueCat customerInfo.entitlements.active) and remove debug unlocks from release builds.", native: "Wire the flag to the real purchase result (StoreKit Transaction.currentEntitlements, Play Billing queryPurchasesAsync, or RevenueCat entitlements) and remove debug unlocks from release builds." }) }];
    },
  },
  {
    id: "placeholder-content", platform: "both", guideline: "Apple 2.1 and 2.3.3",
    title: "Placeholder or unfinished content", severity: "warning", confidence: "medium", verified: V,
    why: "Apps that feel unfinished are rejected for completeness or inaccurate metadata.",
    ignoreIf: "the text only appears in dev screens, tests, or as an input placeholder hint.",
    run(p) {
      const hits = grep(p, /lorem ipsum|coming soon|test@test|under construction/i, { limit: 20, code: true }).filter((h) => !DEMO_FILES.test(h.file) && !/\bplaceholder\s*[=:]|placeholderText|hintText|\bprompt\s*:|\.hint\s*=/i.test(h.text) && !(isNativeish(p) && (inPreview(p, h) || /font|preview/i.test(h.file.split("/").pop())))).slice(0, 6);
      if (!hits.length) return [];
      return [{ message: "Placeholder or unfinished text found.", evidence: hits, fix: "Replace with real content or hide the screen until it's finished." }];
    },
  },
  {
    id: "app-name", platform: "both", guideline: "Apple 2.3 (Accurate Metadata) / Google Play metadata policy",
    title: "App name looks like a placeholder or test build", severity: "warning", confidence: "high", verified: V,
    why: "Names like \"my-app\" or containing \"test\" or \"beta\" read as unfinished and conflict with metadata rules.",
    ignoreIf: "the store listing uses a different, final name and this is only the project name.",
    run(p, pr) {
      const n = pr.name || "";
      if (!n || !/^(my[-_]?app|app|untitled|expo[-_]?app|new[-_]?app|flutter[-_]application[-_]?\d*|runner)$|\b(test|beta|demo|debug)\b/i.test(n)) return [];
      return [{ message: `The app name is "${n}".`, evidence: [{ file: p.appConfigFile || (p.framework === "flutter" ? (p.infoPlist?.file || "pubspec.yaml") : p.framework === "native" ? (p.infoPlist?.file || p.manifest?.file) : "package.json"), text: n }], fix: by(p, { expo: "Set the final display name (expo.name) that matches your store listing.", flutter: "Set the final display name (CFBundleDisplayName in ios/Runner/Info.plist and android:label in AndroidManifest.xml) that matches your store listing.", native: "Set the final display name (CFBundleDisplayName on iOS, the app_name string on Android) that matches your store listing." }) }];
    },
  },
  {
    id: "web-wrapper", platform: "ios", guideline: "Apple 4.2 (Minimum Functionality)",
    title: "App may be a thin wrapper around a website", severity: "warning", confidence: "low", verified: V,
    why: "Apple rejects apps that are mainly a repackaged website.",
    ignoreIf: "the WebView is a small part of the app (help pages, checkout for physical goods) and the core features are native.",
    run(p) {
      if (isNativeish(p)) {
        // Flutter webview packages, WKWebView or Android's WebView loading a remote site, in an app with few screens.
        const remote = grep(p, /loadRequest\(\s*(URLRequest\(url:\s*)?(Uri\.parse\(|URL\(string:)\s*["']https?:\/\/|initialUrlRequest:\s*URLRequest\(\s*url:\s*WebUri\(\s*["']https?:\/\/|\.loadUrl\(\s*["']https?:\/\/|\.load\(URLRequest\(url:\s*URL\(string:\s*"https?:\/\//, { limit: 3, code: true });
        if (!remote.length) return [];
        const screens = p.sources.filter((s) => /\.(dart|swift|kt|java)$/.test(s.file) && /extends\s+(StatelessWidget|StatefulWidget|ConsumerWidget|ConsumerStatefulWidget|HookWidget)|:\s*View\s*\{|:\s*UI\w*ViewController\b|@Composable\s+(\w+\s+)*fun\s+\w+Screen\b|:\s*(AppCompat|Component|Fragment)?Activity\(\)|:\s*Fragment\(/.test(s.text)).length;
        if (screens > 8) return [];
        return [{ message: `A WebView loads a remote site and the app has only about ${screens} screens.`, evidence: remote, fix: "Make the core feature native, and explain in review notes what the app does that the website can't." }];
      }
      if (!hasDep(p, "react-native-webview").length) return [];
      const m = appMap(p);
      const remote = grep(p, /<WebView[\s\S]{0,200}?uri:\s*["'`]https?:\/\//, { limit: 3 });
      if (m.screens.length) {
        if (m.webview.entryIsWeb || m.webview.share >= 0.5) return [{ message: `${m.webview.web.length} of ${m.screens.length} screens are WebViews${m.webview.entryIsWeb ? ", including the first screen people see" : ""}.`, evidence: m.webview.web.slice(0, 4).map((file) => ({ file })), fix: "Make the core feature native, and explain in review notes what the app does that the website can't.", confidence: "medium" }];
        return [];
      }
      const screens = p.sources.filter((s) => /\/(app|screens|src\/screens)\//.test(s.file) && /\.(t|j)sx$/.test(s.file)).length;
      if (!remote.length || screens > 8) return [];
      return [{ message: `A WebView loads a remote site and the app has only about ${screens} screens.`, evidence: remote, fix: "Make the core feature native, and explain in review notes what the app does that the website can't." }];
    },
  },

  // ===== Privacy and data =====
  {
    id: "ios-purpose-strings", platform: "ios", guideline: "Apple 5.1.1(ii)",
    title: "Permission purpose strings missing or vague", severity: "blocker", confidence: "medium", verified: V,
    why: "Apple rejects permission prompts that don't explain clearly why the app needs access.",
    ignoreIf: "the library is installed but the app never asks for that permission.",
    run(p) {
      // A Flutter app without its ios/ folder yet (flutter create adds it) has no Info.plist to check.
      if (isNativeish(p) && !p.infoPlist && !p.pbxproj) return [];
      const texts = permissionTexts(p); const out = [];
      for (const map of PERMISSION_MAP) {
        const used = hasDep(p, ...map.deps);
        // Flutter and native apps can ask for access in their own code, with no library for it.
        const inCode = !used.length && isNativeish(p) && map.code ? grep(p, map.code, { limit: 2, code: true }) : [];
        // Or through an image picker that opens the camera.
        const picker = !used.length && !inCode.length && map.pickers ? hasDep(p, ...map.pickers) : [];
        const viaPicker = picker.length ? grep(p, map.via, { limit: 2, code: true }) : [];
        if (!used.length && !inCode.length && !viaPicker.length) continue;
        // Asking only to save photos (.addOnly) needs NSPhotoLibraryAddUsageDescription instead.
        if (inCode.length && map.key === "NSPhotoLibraryUsageDescription" && inCode.every((h) => /addOnly/.test(h.text)) && texts.NSPhotoLibraryAddUsageDescription) continue;
        const v = texts[map.key] || texts[`plugin:${map.plugin}`] || (map.also && Object.entries(texts).find(([k]) => map.also.test(k))?.[1]);
        // Playback-only libraries (audio) don't need the permission unless the code records.
        // (Code that asks for the permission itself has already shown it records.)
        if (map.use && !inCode.length && !grep(p, map.use, { limit: 1, code: true }).length) {
          if (v && isVague(v.value)) out.push({ message: `${map.key} is set to "${v.value}", but the app doesn't seem to record. Apple may ask why it's there.`, evidence: [{ file: v.file, text: v.value }], fix: `If the app never records, turn the permission off in the ${used[0]} plugin options (or remove the key); otherwise make the text specific.`, severity: "warning", confidence: "low" });
          continue;
        }
        if (!v && viaPicker.length) out.push({ message: `The app opens the camera through ${picker.join(", ")}, but no ${map.key} text was found${isNativeish(p) ? " in Info.plist. iOS stops the app when it opens the camera without one" : ", so a generic default may be shown"}.`, evidence: viaPicker, fix: isNativeish(p) ? `Add ${map.key} to ${plistName(p)} saying what the photo is for, e.g. "Take a photo of a receipt to add it to your expenses."` : `Add a specific camera text: the "cameraPermission" option of the ${picker[0]} config plugin, or ios.infoPlist.${map.key}. Say what the photo is for.` });
        else if (!v) out.push(isNativeish(p)
          ? { message: `${used.length ? `Uses ${used.join(", ")}` : "The code asks for"} ${map.what} access but no ${map.key} was found in Info.plist. iOS stops the app when it asks without one.`, evidence: used.length ? pkgEv(used, p) : inCode, fix: `Add ${map.key} to ${plistName(p)}${p.framework === "native" ? " (or the target's Info tab in Xcode)" : ""}: what it's for, with an example.` }
          : { message: `Uses ${used.join(", ")} (${map.what}) but no ${map.key} text was found, so a generic default may be shown.`, evidence: pkgEv(used), fix: `Add a specific ${map.key} (or the plugin's "${map.plugin}" option): what it's for, with an example.` });
        else if (isVague(v.value)) out.push({ message: `${map.key} is too vague: "${v.value}".`, evidence: [{ file: v.file, text: v.value }], fix: "Name the feature and why, e.g. \"Take a photo of your outfit to add it to your wardrobe.\"", confidence: "high" });
      }
      return out;
    },
  },
  {
    id: "location-always", platform: "both", guideline: "Apple 5.1.1 / Google Play background location policy",
    title: "Background location without the required setup", severity: "warning", confidence: "medium", verified: V,
    why: "Background location needs extra purpose text on iOS and a declaration, prominent disclosure and video on Google Play. Reviewers reject it when the use isn't clear.",
    ignoreIf: "the app only uses location while it's open.",
    run(p) {
      const bg = grep(p, /startLocationUpdatesAsync|startGeofencingAsync|isIosBackgroundLocationEnabled|isAndroidBackgroundLocationEnabled|BackgroundGeolocation|allowsBackgroundLocationUpdates\s*=\s*true|startMonitoringSignificantLocationChanges\(\)|(?<![\w.])LocationPermission\.always\b|enableBackgroundMode\(\s*enable:\s*true|Permission\.locationAlways\b/, { limit: 3, code: isNativeish(p) });
      if (!bg.length) return [];
      const always = /NSLocationAlwaysAndWhenInUseUsageDescription|locationAlwaysAndWhenInUsePermission/.test(infoText(p));
      return [{ message: `The app tracks location in the background${always ? "" : " but no \"Always\" purpose string was found"}.`, evidence: bg, fix: "Add NSLocationAlwaysAndWhenInUseUsageDescription, show an in-app disclosure before asking, and prepare the Play Console declaration and video. Ask yourself whether foreground location is enough." }];
    },
  },
  {
    id: "health-data", platform: "both", guideline: "Apple 5.1.3 (Health) / Google Play Health apps policy",
    title: "Health data access needs extra care", severity: "warning", confidence: "medium", verified: V,
    why: "Health data has strict rules: clear purpose text, no advertising use, no storing it in iCloud, and a Health apps declaration on Google Play.",
    ignoreIf: "the health library is installed but not used in this release.",
    run(p, pr) {
      if (!pr.health) return [];
      const write = /NSHealthUpdateUsageDescription|healthUpdatePermission/.test(infoText(p));
      const sdks = hasDep(p, ...DEPS.health);
      const ev = sdks.length ? pkgEv(sdks, p) : grep(p, /HKHealthStore\(\)|HealthConnectClient\.getOrCreate/, { limit: 2, code: true });
      return [{ message: `${sdks.length ? `Uses ${sdks.join(", ")}` : "The code reads HealthKit or Health Connect"}${write || !pr.ios ? "" : "; no NSHealthUpdateUsageDescription found (needed if you write data)"}.`, evidence: ev, fix: "Add both Health purpose strings, keep health data out of ads and iCloud, enable the HealthKit capability, and complete Play Console's Health apps declaration (and Health Connect permissions) for Android." }];
    },
  },
  {
    id: "account-deletion", platform: "both", guideline: "Apple 5.1.1(v) and Google Play account deletion policy",
    title: "Accounts can be created but no in-app account deletion found", severity: "blocker", confidence: "medium", verified: V,
    why: "Both stores require apps that let users create accounts to let them delete them. Google also needs a web link for deletion requests.",
    ignoreIf: "users can't create accounts in the app (for example staff log in with accounts made elsewhere).",
    run(p, pr) {
      if (!pr.auth) return [];
      const signup = grep(p, /(createUser\w*\(|signUp\(|sign_up|createUserWithEmailAndPassword|auth\.signUp|createAccount\()/i, { limit: 2, code: true });
      const DEL = /(delete\s*(my\s*|your\s*)?account|deleteAccount|delete_account|deleteUser|user\.delete\(|currentUser[?!]?\.delete\(|removeAccount|closeAccount|close\s*(my\s*|your\s*)?account|vanish[\s_]*(my\s*|your\s*)?account|account[\s_]*vanish|accountDeletion|requestAccountDeletion)/i;
      // In Flutter and native code, "deleteAccountFromList", "lockConfirmDeleteUser" or Android's AccountManager.removeAccount aren't deleting the person's account.
      const noise = /deleteAccountFrom\w*|\w+(Delete|delete)User\w*|\bremoveAccount\w*/g;
      const del = grep(p, DEL, { limit: isNativeish(p) ? 20 : 1, server: true, code: true }).filter((h) => !isNativeish(p) || DEL.test(h.text.replace(noise, ""))).slice(0, 1);
      if (del.length) return [];
      const sdks = hasDep(p, ...DEPS.auth);
      // Sign-in to an account made elsewhere (no auth SDK, no sign-up) doesn't need in-app deletion.
      if (!sdks.length && !signup.length) return [];
      return [{ message: `Sign-in found${sdks.length ? ` (${sdks.join(", ")})` : ""}${signup.length ? " with sign-up code" : ""}, but nothing that deletes an account.`, evidence: signup, fix: "Add Delete account in settings that deletes the account on your server (not a sign-out or soft delete), and a web page for deletion requests for Google Play.", confidence: signup.length ? "high" : "medium" }];
    },
  },
  {
    id: "privacy-policy-link", platform: "both", guideline: "Apple 5.1.1(i) / Google Play User Data policy",
    title: "No privacy policy link found in the app", severity: "warning", confidence: "low", verified: V,
    why: "Both stores require a privacy policy link in the store listing, and Apple also wants it reachable inside the app.",
    ignoreIf: "the link is inside a web page or settings screen this scan can't read, or loaded from your server.",
    run(p, pr) {
      if (!(pr.auth || pr.tracking.length || pr.ads || pr.ai || pr.iap)) return [];
      if (grep(p, /privacy/i, { limit: 1, code: true }).length) return [];
      return [{ message: "The app collects or processes user data, but no \"privacy\" text or link was found in the code.", evidence: [], fix: "Add a Privacy Policy link in settings (and on sign-up and the paywall)." }];
    },
  },
  {
    id: "ai-data-consent", platform: "both", guideline: "Apple 5.1.1(i) and 5.1.2(i)",
    title: "Sends data to a third-party AI without a visible consent step", severity: "blocker", confidence: "medium", verified: V,
    why: "Apple requires telling users their data goes to a third-party AI and getting consent first. Reviewers also reject when they can't find that screen.",
    ignoreIf: "the AI runs fully on the device, or only your own model processes the data with no third party.",
    run(p, pr) {
      if (!pr.ai) return [];
      if (grep(p, /(consent|i agree|data (will be )?(sent|shared)|third[- ]party ai|processed by (openai|anthropic|google))/i, { limit: 200, code: true }).some((h) => !OTHER_CONSENT.test(h.text))) return [];
      const ev = grep(p, /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.groq\.com|openrouter\.ai/, { limit: 3, server: true });
      return [{ message: pr.aiOnServer && ev.length ? "Your backend sends data to a third-party AI, but the app has no screen that names the provider and asks for consent. Calling it from your server doesn't change Apple's rule: the person's data still reaches that provider." : "AI features found, but no screen that names the AI provider and asks for consent.", evidence: ev.length ? ev : pkgEv(hasDep(p, ...DEPS.ai), p), fix: "Before the first AI request, show who the provider is, what is sent, and an Agree button; store the answer; describe it in the privacy policy and tell the reviewer where to find it." }];
    },
  },
  {
    id: "tracking-att", platform: "ios", guideline: "Apple 5.1.2 (App Tracking Transparency)",
    title: "Tracking or ad SDKs without App Tracking Transparency", severity: "warning", confidence: "medium", verified: V,
    why: "If an SDK tracks users or reads the advertising ID without the ATT prompt, Apple rejects under 5.1.2.",
    ignoreIf: "every SDK is configured not to track or read the IDFA, and your App Privacy answers say you don't track.",
    run(p, pr) {
      if (!pr.tracking.length) return [];
      if (hasDep(p, "expo-tracking-transparency", "react-native-tracking-transparency").length || /NSUserTrackingUsageDescription|userTrackingPermission/.test(infoText(p)) || (isNativeish(p) && grep(p, /ATTrackingManager|requestTrackingAuthorization/, { limit: 1, code: true }).length)) return [];
      return [{ message: `Uses ${pr.tracking.join(", ")} with no App Tracking Transparency prompt.`, evidence: pkgEv(pr.tracking, p), fix: `${by(p, { expo: "Add expo-tracking-transparency and request permission once the app is visible", flutter: "Add app_tracking_transparency and NSUserTrackingUsageDescription, and request permission once the app is visible", native: "Add NSUserTrackingUsageDescription and call ATTrackingManager.requestTrackingAuthorization once the app is visible" })}, or turn off IDFA and tracking in each SDK. Match the App Privacy answers.`, confidence: pr.ads ? "high" : "medium" }];
    },
  },
  {
    id: "android-ad-id", platform: "android", guideline: "Google Play advertising ID declaration",
    title: "Advertising ID needs a Play Console declaration", severity: "info", confidence: "high", verified: V,
    why: "Apps targeting Android 13+ that use the advertising ID must declare it; apps that don't use it shouldn't include the AD_ID permission.",
    ignoreIf: "you've already completed the Advertising ID declaration in Play Console.",
    run(p, pr) {
      const perms = androidPermissions(p);
      const hasAdId = perms.has("com.google.android.gms.permission.AD_ID");
      if (!pr.ads && !pr.tracking.length && !hasAdId) return [];
      if (pr.ads || pr.tracking.length) return [{ message: `Ad or analytics SDKs (${[...new Set([...hasDep(p, ...DEPS.ads), ...pr.tracking])].join(", ")}) can use the advertising ID.`, evidence: [], fix: "Answer the Advertising ID question in Play Console > App content, and mirror it in the Data safety form." }];
      return [{ message: "The AD_ID permission is declared but no ad or tracking SDK was found.", evidence: [{ file: perms.get("com.google.android.gms.permission.AD_ID"), text: "AD_ID" }], fix: by(p, { expo: "Remove it (tools:node=\"remove\" in the manifest, or blockedPermissions in app.json) or declare why you use it.", flutter: "Remove it (tools:node=\"remove\" in android/app/src/main/AndroidManifest.xml) or declare why you use it.", native: "Remove it (tools:node=\"remove\" in the app's AndroidManifest.xml) or declare why you use it." }), severity: "warning" }];
    },
  },
  {
    id: "data-safety-sdks", platform: "android", guideline: "Google Play Data safety (User Data policy)",
    title: "SDKs that must be reflected in the Data safety form", severity: "info", confidence: "high", verified: V,
    why: "Google treats SDK data collection as yours. A form that leaves it out gets an \"Invalid Data safety form\" notice.",
    ignoreIf: "your Data safety form already lists these data types.",
    run(p) {
      const map = { "@react-native-firebase/analytics": "App activity, device or other IDs", "@react-native-firebase/crashlytics": "Crash logs, diagnostics, device or other IDs", "@sentry/react-native": "Crash logs, diagnostics", "react-native-google-mobile-ads": "Device or other IDs, app interactions", "react-native-fbsdk-next": "Device or other IDs, app activity", "react-native-appsflyer": "Device or other IDs, app activity", "react-native-adjust": "Device or other IDs, app activity", "@amplitude/analytics-react-native": "App activity, device or other IDs", "mixpanel-react-native": "App activity, device or other IDs", "posthog-react-native": "App activity, device or other IDs", "react-native-onesignal": "Device or other IDs", "expo-notifications": "Device or other IDs (push token), if sent to a server", "react-native-purchases": "Purchase history", "expo-location": "Location", "expo-contacts": "Contacts" };
      const list = Object.keys(map).flatMap((d) => hasDep(p, d).map((name) => [name, map[d]])); if (!list.length) return [];
      return [{ message: "These SDKs collect or send data.", evidence: list.map(([d, what]) => ({ file: depFile(p, d), text: `${d}: ${what}` })), fix: "Declare each data type in Play Console > App content > Data safety, and in App Store Connect > App Privacy." }];
    },
  },
  {
    id: "exposed-secrets", platform: "both", guideline: "Security (not a review rule, but a real risk)",
    title: "Secret API keys shipped inside the app", severity: "warning", confidence: "high", verified: V,
    why: "Anyone can extract EXPO_PUBLIC_* values and hardcoded keys from the build and run up your AI or payment bills.",
    ignoreIf: "the key is publishable by design, such as a Supabase anon key, a RevenueCat public key or Firebase config.",
    run(p) {
      const hits = grep(p, /EXPO_PUBLIC_[A-Z_]*(OPENAI|ANTHROPIC|GEMINI|GROQ|OPENROUTER|DEEPSEEK|MISTRAL|SECRET|PRIVATE|SERVICE_ROLE|STRIPE_SECRET)[A-Z_]*|\bsk-(proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|\bsk_live_[A-Za-z0-9]{20,}|\bAKIA[0-9A-Z]{16}\b|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----|service_role/, { limit: 5, code: true });
      // Google uses the same AIza format for Firebase config, which is public by design. Only Gemini use makes it a secret.
      const gemini = p.sources.filter((s) => /generativelanguage\.googleapis|GoogleGenerativeAI|GoogleGenAI|@google\/(genai|generative-ai)|google_generative_ai|GenerativeModel\(/.test(s.text));
      hits.push(...grep(p, /\bAIza[A-Za-z0-9_-]{30,}/, { files: gemini, limit: 3, code: true }));
      // A PEM header on its own (code that formats a key) isn't a key: one needs its base64 body next to it.
      const body = (h) => /[A-Za-z0-9+/]{40,}/.test((p.sources.find((s) => s.file === h.file)?.text || "").split("\n").slice(h.line - 1, h.line + 3).join("\n"));
      for (let i = hits.length - 1; i >= 0; i--) if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(hits[i].text || "") && !body(hits[i])) hits.splice(i, 1);
      if (!hits.length) return [];
      return [{ message: "Secret keys appear to be bundled into the app.", evidence: hits, fix: `Move AI and payment calls behind your server or an edge function, keep the key there, and rotate any key that has shipped.${isNativeish(p) ? " Build-time values (--dart-define, BuildConfig, xcconfig) are still inside the app." : ""}` }];
    },
  },
  {
    id: "ios-ats", platform: "ios", guideline: "Apple App Transport Security",
    title: "App Transport Security turned off", severity: "warning", confidence: "high", verified: V,
    why: "Allowing all insecure HTTP loads weakens security, and reviewers may ask you to justify it.",
    ignoreIf: "the app must open user-entered web addresses (a browser or RSS reader); explain it in review notes.",
    run(p) {
      if (!/NSAllowsArbitraryLoads["']?\s*(:\s*true|<\/key>\s*<true\/>)/.test(infoText(p))) return [];
      return [{ message: "NSAllowsArbitraryLoads is set to true.", evidence: [{ file: p.infoPlist?.file || p.appConfigFile }], fix: "Use HTTPS everywhere and remove it, or allow only the specific domains that need HTTP (NSExceptionDomains)." }];
    },
  },
  {
    id: "android-cleartext", platform: "android", guideline: "Google Play security / Android network security",
    title: "Cleartext (HTTP) traffic allowed", severity: "warning", confidence: "high", verified: V,
    why: "Unencrypted traffic exposes user data and is flagged in Play's pre-launch security reports.",
    ignoreIf: "it's only enabled in debug builds.",
    run(p) {
      const t = (p.manifest?.text || "") + p.appConfigText;
      if (!/usesCleartextTraffic["']?\s*(=|:)\s*["']?true/.test(t)) return [];
      return [{ message: "usesCleartextTraffic is true.", evidence: [{ file: p.manifest?.file || p.appConfigFile }], fix: "Use HTTPS and remove it from release builds, or allow specific domains with a network security config." }];
    },
  },

  // ===== Sign-in =====
  {
    id: "sign-in-with-apple", platform: "ios", guideline: "Apple 4.8 (Login Services)",
    title: "Third-party login without an equivalent privacy-focused option", severity: "warning", confidence: "medium", verified: V,
    why: "If you offer Google or Facebook login, Apple requires an equivalent login option that limits data collection, such as Sign in with Apple.",
    ignoreIf: "the app only uses your own accounts, is an education or enterprise app with existing accounts, uses government or industry ID, or is a client for one specific third-party service.",
    run(p, pr) {
      if (!pr.thirdPartyLogin.length) return [];
      if (hasDep(p, "expo-apple-authentication", "@invertase/react-native-apple-authentication").length || grep(p, /appleAuth|AppleAuthentication|signInWithApple|ASAuthorizationAppleID|AppleAuthProvider|OAuthProvider\(\s*["']apple\.com["']/i, { limit: 1 }).length) return [];
      return [{ message: `Uses ${pr.thirdPartyLogin.join(", ")} with no Sign in with Apple found.`, evidence: pkgEv(pr.thirdPartyLogin, p), fix: by(p, { expo: "Add Sign in with Apple (expo-apple-authentication) as an equal option on iOS.", flutter: "Add Sign in with Apple (sign_in_with_apple) as an equal option on iOS.", native: "Add Sign in with Apple (AuthenticationServices, SignInWithAppleButton) as an equal option." }) }];
    },
  },
  {
    id: "review-demo-account", platform: "both", guideline: "Apple 2.1 (Information Needed) and Google Play app access",
    title: "Login-gated app: reviewer needs a working demo account", severity: "info", confidence: "high", verified: V,
    why: "Reviewers reject when they can't get past login or land on an empty account.",
    ignoreIf: "the main features work without an account.",
    run(p, pr) {
      if (!pr.auth) return [];
      const otp = grep(p, /(\botp\b|one[- ]time (code|password)|verification code|signInWithOtp|sendSms|verifyOtp)/i, { limit: 2, code: true });
      return [{ message: `The app has sign-in.${otp.length ? " It also seems to use codes by SMS or email, which reviewers can't receive." : ""}`, evidence: otp, fix: "Create a demo account with realistic data, put it in App Review notes and Play Console > App access. For OTP logins, add a fixed test code for that account." }];
    },
  },

  // ===== Payments =====
  {
    id: "subscription-disclosures", platform: "ios", guideline: "Apple 3.1.2(c)",
    title: "Paywall missing subscription terms or links", severity: "blocker", confidence: "medium", verified: V,
    why: "Apple checks that the paywall shows each plan's name, length and price, plus working Terms (EULA) and Privacy links.",
    ignoreIf: "the links are in a component this scan can't see; check the paywall on a device.",
    run(p, pr) {
      if (!pr.iap || !pr.subscriptions) return [];
      // Same paywall list as the app map: UI files named like a paywall that show purchase or price code.
      const pwFiles = new Set(appMap(p).paywalls.filter((x) => x.ui).map((x) => x.file));
      const paywall = p.sources.filter((s) => pwFiles.has(s.file));
      if (pr.hostedPaywall && grep(p, /RevenueCatUI|presentPaywall/, { files: paywall, limit: 1 }).length) {
        return [{ message: "Uses a RevenueCat hosted paywall; its links and price text come from the RevenueCat dashboard.", evidence: grep(p, /RevenueCatUI|presentPaywall/, { files: paywall, limit: 1 }), fix: "In the RevenueCat paywall editor, show Terms and Privacy links and keep the billed price at least as prominent as any trial.", severity: "info", confidence: "high" }];
      }
      if (!paywall.length) return [{ message: "Purchases are set up but no paywall screen was found to check.", evidence: [], fix: "Make sure the paywall shows title, length and price of each plan, and Terms and Privacy links.", severity: "warning", confidence: "low" }];
      const out = [];
      const terms = grep(p, /(terms of (use|service)|\bEULA\b|stdeula|\/terms|TERMS_URL|termsUrl|\.terms\b)/i, { files: paywall, limit: 1 });
      const privacy = grep(p, /privacy/i, { files: paywall, limit: 1 });
      if (!terms.length || !privacy.length) out.push({ message: `Paywall found but missing ${[!terms.length && "a Terms of Use (EULA) link", !privacy.length && "a Privacy Policy link"].filter(Boolean).join(" and ")}.`, evidence: paywall.slice(0, 3).map((f) => ({ file: f.file })), fix: "Add tappable Terms of Use and Privacy Policy links on the paywall. If you use Apple's standard EULA, also link it in the App Store description." });
      const trial = grep(p, /free trial|try (it )?free|\d+[- ]day(s)? free/i, { files: paywall, limit: 1, code: true });
      if (trial.length) out.push({ message: "The paywall promotes a free trial. Reviewers reject paywalls where the trial is louder than the price billed after it.", evidence: trial, fix: "Show the renewal price next to the trial at the same size or larger, e.g. \"3 days free, then $4.99/week\".", severity: "warning" });
      return out;
    },
  },
  {
    id: "revenuecat-keys", platform: "both", guideline: "Apple 2.1 (app completeness) / Google Play: purchases must work",
    title: "RevenueCat key missing for a store", severity: "blocker", confidence: "medium", verified: V,
    why: "RevenueCat needs a separate public key per store (appl_… for iOS, goog_… for Android). Without the right one, the paywall shows no plans or purchases fail, and reviewers reject apps whose purchases don't work.",
    ignoreIf: "the key comes from an EAS environment variable or remote config that this scan can't see, and a TestFlight or internal-testing build shows the plans.",
    run(p, pr) {
      if (!hasDep(p, "react-native-purchases").length) return [];
      const configure = grep(p, /Purchases\.configure\(|Purchases\.configure\s*\{/, { limit: 3, code: true });
      if (!configure.length) return [];
      // Everything the key could come from: code, Expo config, eas.json and local .env files.
      const envFiles = [".env", ".env.local", ".env.production", ".env.example", "eas.json", "local.properties", "android/local.properties", "secrets.properties", "android/secrets.properties"].map((f) => { try { return fs.readFileSync(path.join(p.root, f), "utf8"); } catch { return ""; } }).join("\n");
      const all = p.sources.map((s) => s.text).join("\n") + "\n" + p.appConfigText + "\n" + envFiles + "\n" + (p.infoPlist?.text || "");
      const out = [];
      for (const [store, on, prefix, hint] of [["iOS", pr.ios, "appl_", /(ios|apple|appl)/i], ["Android", pr.android, "goog_", /(android|google|goog|play)/i]]) {
        if (!on) continue;
        if (new RegExp(`["'\`=]${prefix}[A-Za-z0-9]{10,}`).test(all)) continue;
        // An env variable for this store's key, set in a local file?
        const vars = [...new Set([...all.matchAll(/process\.env\.(\w+)|Constants\.expoConfig\?*\.extra\?*\.(\w+)|fromEnvironment\(\s*["'](\w+)|dotenv\.(?:env|get)\(?\[?\s*["'](\w+)|BuildConfig\.(\w+)/g)].map((m) => m[1] || m[2] || m[3] || m[4] || m[5]).filter((v) => /revenue|rc_|_rc|purchases/i.test(v) && hint.test(v)))];
        const setLocally = vars.filter((v) => new RegExp(`${v}\\s*[=:]\\s*["']?[A-Za-z0-9_]{10,}`).test(envFiles));
        const emptyLocally = vars.filter((v) => new RegExp(`${v}\\s*[=:]\\s*["']?\\s*["']?\\s*($|[,}\\n])`, "m").test(envFiles));
        if (setLocally.length) continue;
        // Flutter and native apps often keep the key in a build setting or secrets file this scan doesn't read.
        if (isNativeish(p) && !emptyLocally.length && !configure.some((c) => /[(,:]\s*(""|'')\s*[),]/.test(c.text))) { out.push({ message: `No RevenueCat ${store} key (${prefix}…) was found in the code. If it comes from a build setting or secrets file, make sure release builds have it.`, evidence: configure.slice(0, 1), severity: "info", confidence: "low", fix: `Confirm the ${store} public SDK key from RevenueCat reaches Purchases.configure in a ${store === "iOS" ? "TestFlight" : "internal-testing"} build: the paywall should show plans.` }); continue; }
        if (vars.length && !emptyLocally.length) { out.push({ message: `The ${store} RevenueCat key comes from ${vars.join(", ")}, which isn't set in a local .env or eas.json. Make sure it's set for production builds (EAS environment variables).`, evidence: configure.slice(0, 1), severity: "info", confidence: "medium", fix: `Set ${vars[0]} for the production EAS environment, then confirm the paywall shows plans in a TestFlight or internal-testing build.` }); continue; }
        out.push({ message: `No RevenueCat ${store} key (${prefix}…) found${emptyLocally.length ? `: ${emptyLocally.join(", ")} is empty` : ""}. ${store} purchases won't load.`, evidence: configure.slice(0, 2), fix: `Copy the ${store} public SDK key from RevenueCat (Project settings > API keys) into ${emptyLocally[0] || "your config"} and pass it to Purchases.configure on ${store}.` });
      }
      return out;
    },
  },
  {
    id: "restore-purchases", platform: "ios", guideline: "Apple 3.1.1 (restorable purchases)",
    title: "No Restore Purchases option found", severity: "blocker", confidence: "medium", verified: V,
    why: "Apps selling subscriptions or non-consumable purchases must let users restore them; reviewers look for the button.",
    ignoreIf: "you only sell consumables (like coins) that can't be restored.",
    run(p, pr) {
      if (!pr.iap || pr.hostedPaywall) return [];
      if (grep(p, /restorePurchases|restoreTransactions|restore purchases|getAvailablePurchases|restoreCompletedTransactions|AppStore\.sync\(/i, { limit: 1, code: true }).length) return [];
      const sdks = hasDep(p, ...DEPS.iap);
      // StoreKit 2 apps that read their entitlements get purchases back on a new device; only the button is missing.
      const sk2 = isNativeish(p) ? grep(p, /Transaction\.(currentEntitlements|latest\(for:)/, { limit: 1, code: true }) : [];
      if (sk2.length) return [{ severity: "warning", message: "Purchases come back from StoreKit on their own, but there's no Restore Purchases button. Reviewers often ask for one.", evidence: sk2, fix: "Add a Restore Purchases button that calls AppStore.sync(), on the paywall or in settings." }];
      return [{ message: "In-app purchases found but no restore option.", evidence: sdks.length ? pkgEv(sdks, p) : grep(p, /\bProduct\.products\(for:|SKProductsRequest\(|SKPaymentQueue|SubscriptionStoreView\(/, { limit: 2, code: true }), fix: by(p, { expo: "Add a Restore Purchases button on the paywall and in settings (RevenueCat: Purchases.restorePurchases()).", flutter: "Add a Restore Purchases button on the paywall and in settings (RevenueCat: Purchases.restorePurchases(); in_app_purchase: InAppPurchase.instance.restorePurchases()).", native: "Add a Restore Purchases button on the paywall and in settings (StoreKit 2: try await AppStore.sync(); RevenueCat: Purchases.shared.restorePurchases())." }) }];
    },
  },
  {
    id: "external-payments", platform: "ios", guideline: "Apple 3.1.1 and 3.1.1(a)",
    title: "Links or buttons to pay outside the App Store", severity: "warning", confidence: "medium", verified: V,
    why: "Digital content and features generally must use in-app purchase. Rules for linking out differ by storefront and change often.",
    ignoreIf: "you sell physical goods or real-world services, or you've confirmed the link is allowed in the storefronts you ship to.",
    run(p) {
      const hits = grep(p, /https?:\/\/(checkout\.stripe\.com|buy\.stripe\.com|paypal\.me|[\w.-]*lemonsqueezy\.com\/checkout|gumroad\.com\/l\/|[\w.-]+\/pricing\b)|cheaper on (our )?web(site)?|subscribe on (our )?web/i, { limit: 4, code: true });
      if (!hits.length) return [];
      return [{ message: "The app links to web checkout or web pricing.", evidence: hits, fix: "Use in-app purchase for digital content, or remove the links from the iOS build unless your storefront allows them." }];
    },
  },

  // ===== Safety =====
  {
    id: "ugc-moderation", platform: "both", guideline: "Apple 1.2 (User-Generated Content) / Google Play UGC policy",
    title: "User content without report, block and filter tools", severity: "blocker", confidence: "medium", verified: V,
    why: "Apps where users post, chat or share generated content must let users report content, block abusive users, filter objectionable material, and publish contact info.",
    ignoreIf: "users can't see each other's content (private notes, a 1:1 AI chat only the user sees).",
    run(p, pr) {
      const aiShare = pr.ugc.aiImage.length && pr.ugc.shares.length;
      if (!pr.ugc.likely && !aiShare) return [];
      const report = grep(p, /\b(report(Content|User|Post|Message)?|flag(Content|Post)?)\b/i, { limit: 1 });
      const block = grep(p, /\bblock(User|ed[A-Z]\w*)?\b|\bmute(User)?\b/i, { limit: 1 });
      const missing = [!report.length && "report", !block.length && "block"].filter(Boolean);
      if (!missing.length) return [];
      return [{ message: `Looks like users can share content with each other${pr.ugc.sdk.length ? ` (${pr.ugc.sdk.join(", ")})` : ""}, but no ${missing.join(" or ")} feature was found.`, evidence: [...pr.ugc.code, ...pr.ugc.aiImage].slice(0, 3), fix: "Add Report on every post or message, Block on every user profile, a content filter, and a support contact. Describe your moderation (and response time) in review notes.", confidence: pr.ugc.sdk.length ? "high" : "medium" }];
    },
  },
  {
    id: "crypto-regulated", platform: "both", guideline: "Apple 3.1.5 / Google Play financial services policy",
    title: "Crypto features have extra store rules", severity: "info", confidence: "medium", verified: V,
    why: "Wallets, exchanges and crypto trading usually must come from an organization account with the right licences, and some features are restricted.",
    ignoreIf: "the library is unused or only shows public prices.",
    run(p, pr) {
      if (!pr.crypto) return [];
      return [{ message: `Uses ${hasDep(p, ...DEPS.crypto).join(", ")}.`, evidence: pkgEv(hasDep(p, ...DEPS.crypto)), fix: "Check Apple 3.1.5 and Google's financial services policy; publish from an organization account and have licences ready if you offer exchange or wallet features." }];
    },
  },

  // ===== Android permissions =====
  {
    id: "android-sensitive-permissions", platform: "android", guideline: "Google Play permissions policies",
    title: "Sensitive Android permissions that need a declaration", severity: "warning", confidence: "high", verified: V,
    why: "These permissions trigger declaration forms in Play Console. Without a clear core use, the release is rejected.",
    ignoreIf: "the core feature truly needs it and you've prepared the declaration (and video where asked).",
    run(p) {
      const out = [];
      for (const [perm, file] of androidPermissions(p)) {
        if (SENSITIVE_ANDROID[perm]) out.push({ message: `${perm.replace("android.permission.", "")}: ${SENSITIVE_ANDROID[perm]}.`, evidence: [{ file, text: perm }], fix: by(p, { expo: "Remove it if the core feature doesn't need it (a library may have added it; use blockedPermissions in app.json), or prepare the declaration.", flutter: "Remove it if the core feature doesn't need it (a plugin may have added it; use tools:node=\"remove\" in AndroidManifest.xml), or prepare the declaration.", native: "Remove it if the core feature doesn't need it (a library may have added it; use tools:node=\"remove\" in AndroidManifest.xml), or prepare the declaration." }) });
      }
      return out;
    },
  },
  {
    id: "android-contacts", platform: "android", guideline: "Google Play contacts permissions policy (27 January 2027)",
    title: "READ_CONTACTS may need a declaration", severity: "info", confidence: "high", verified: "2026-12-19",
    why: "From 27 January 2027, apps targeting Android 17 (API 37) or higher may only use READ_CONTACTS when the Android Contact Picker isn't enough for a core feature, and have to say why in a Play Console declaration. Picking a contact to invite, share with or pay doesn't qualify.",
    ignoreIf: "reading the whole address book is core to the app (a contact manager, dialer, backup, or finding which contacts already use it) and you've prepared the declaration.",
    run(p) {
      const perm = "android.permission.READ_CONTACTS";
      const file = androidPermissions(p).get(perm);
      // expo-contacts adds the permission when Expo generates the Android project, unless it's blocked.
      const cfg = noComments(p.appConfigText || "");
      const blocked = new RegExp(`blockedPermissions["']?\\s*:\\s*\\[[^\\]]*READ_CONTACTS`).test(cfg) || /readContactsAndroid["']?\s*:\s*false/.test(cfg);
      const byExpo = !file && !blocked && !p.manifest && p.framework === "expo" && hasDep(p, "expo-contacts").length > 0;
      if (!file && !byExpo) return [];
      const t = targetSdk(p);
      const now = t && t.value >= 37;
      const uses = (re) => grep(p, re, { limit: 3, code: true });
      const reads = uses(/\bgetContactsAsync\b|\bgetContactByIdAsync\b|\bgetPagedContactsAsync\b|Contacts?\.(getAll\w*|getContacts\w*|getContactsMatching\w*|getCount|getAllDetails)\b|FlutterContacts\.getContacts\b|ContactsService\.getContacts\b|FastContacts\.getAllContacts\b|query\(\s*ContactsContract\.|ContactsContract\.(Contacts|CommonDataKinds\.\w+)\.CONTENT_URI\s*,/);
      const picks = uses(/\bpresentContactPickerAsync\b|\bpresentPicker\b|Contact\.pickDetails\b|FlutterContacts\.openExternalPick\b|ActivityResultContracts\.PickContact\b|Intent\.ACTION_PICK\b/);
      const source = file ? { file, text: perm } : { file: "package.json", text: "expo-contacts adds READ_CONTACTS when Expo builds the Android project" };
      const when = now ? `You target API ${t.value}, so this applies from 27 January 2027.` : `It applies once you target API 37${t ? ` (you target ${t.value} now)` : ""}, so plan it before you raise your target.`;
      const remove = p.manifest && p.framework !== "expo" ? "remove READ_CONTACTS from the manifest (tools:node=\"remove\" if a library adds it)" : p.manifest ? "block READ_CONTACTS (android.blockedPermissions in your app config, or tools:node=\"remove\" in the manifest if you maintain the android folder yourself)" : "add android.permission.READ_CONTACTS to android.blockedPermissions in your app config";
      const onlyPicks = picks.length && !reads.length;
      return [{
        message: `${onlyPicks ? "The app declares READ_CONTACTS, but the code only seems to open a contact picker." : reads.length ? "The app declares READ_CONTACTS and reads the address book." : "The app declares READ_CONTACTS, but no code that reads contacts was found."} ${when}`,
        evidence: [source, ...(reads.length ? reads : picks)],
        fix: reads.length ? `If people only choose someone to invite, share with or pay, use a contact picker and ${remove}. If you need the whole list, prepare the Play Console declaration: name the feature, and say why the picker isn't enough.` : `Test the contacts feature without the permission, then ${remove}.`,
        ...(now ? { severity: "warning" } : {}),
      }];
    },
  },

  // ===== Review readiness =====
  // ===== Reviewer path (from the app map) =====
  {
    id: "permission-timing", platform: "both", rnOnly: true, guideline: "Apple 5.1.1(ii) and (iv) / Google Play permissions policy",
    title: "Permission asked before the feature is used", severity: "warning", confidence: "medium", verified: V,
    why: "Reviewers question access requested when a screen opens or the app launches, before the person has asked for the feature. It also makes the purpose string harder to believe.",
    ignoreIf: "the screen exists only to use that feature (for example a scanner screen the person opened on purpose) and the purpose string says so.",
    run(p) {
      const hits = appMap(p).permissions.filter((x) => ["at launch", "on screen open"].includes(x.timing) && !["notifications", "tracking"].includes(x.what));
      if (!hits.length) return [];
      return [{ message: `${hits.length} permission request${hits.length > 1 ? "s run" : " runs"} automatically: ${[...new Set(hits.map((h) => `${h.what} (${h.timing})`))].join(", ")}.`, evidence: hits.slice(0, 5), fix: "Ask when the person taps the button that needs it (\"Take photo\", \"Find nearby\"). Show a short line explaining why just before the system prompt." }];
    },
  },
  {
    id: "permission-denied-path", platform: "both", rnOnly: true, guideline: "Apple 5.1.1(iv)",
    title: "No handling when a permission is declined", severity: "warning", confidence: "low", verified: V,
    why: "Apple expects the app to keep working, or offer another way, when someone declines access. Reviewers often tap Don't Allow.",
    ignoreIf: "the result is checked elsewhere (for example a shared hook) and the screen shows a message and a way forward.",
    run(p) {
      const hits = appMap(p).permissions.filter((x) => !x.handlesDenial && !/^hook/.test(x.timing) && !["notifications", "tracking"].includes(x.what));
      if (!hits.length) return [];
      return [{ message: `${hits.length} permission request${hits.length > 1 ? "s don't" : " doesn't"} visibly check for a "denied" result nearby.`, evidence: hits.slice(0, 5), fix: "After each request, handle status !== 'granted': explain what won't work, offer an alternative (manual entry, pick a photo instead) and optionally a button to open Settings." }];
    },
  },
  {
    id: "login-first", platform: "both", rnOnly: true, guideline: "Apple 5.1.1(v) (account sign-in)",
    title: "App asks for an account before showing anything", severity: "warning", confidence: "low", verified: V,
    why: "Apple asks apps to let people use features that don't need an account without signing in. A login wall also means the reviewer sees nothing without your demo account.",
    ignoreIf: "the core of the app needs an account (messaging, syncing personal data, a service people already have an account with).",
    run(p, pr) {
      const m = appMap(p);
      if (!m.launch.loginWall || m.launch.guest) return [];
      if (pr.crypto) return []; // a wallet's lock screen unlocks local keys; it isn't an account wall
      const g = m.launch.gate.find((x) => /(sign|log|auth|welcome)/i.test(x.to));
      return [{ message: `On launch, people without an account are sent to ${g ? g.to : "a sign-in screen"} and there's no guest or "skip" option.`, evidence: g ? [{ file: g.from, text: `redirects to ${g.to}` }] : [], fix: "If some features work without an account, let people try them first and ask for sign-in when it's needed. Either way, put a working demo account in the review notes." }];
    },
  },
  {
    id: "paywall-price", platform: "ios", guideline: "Apple 3.1.2(c)",
    title: "Paywall doesn't show the price or billing period", severity: "blocker", confidence: "medium", verified: V,
    why: "Apple requires the paywall to show what people will be billed and how often, clearly, before they subscribe.",
    ignoreIf: "the price and period come from a child component this scan didn't read; check the paywall on a device.",
    run(p, pr) {
      if (!pr.iap || !pr.subscriptions) return [];
      const out = [];
      for (const w of appMap(p).paywalls) {
        if (w.hosted || !w.ui) continue;
        const miss = [!w.price && "the price", !w.period && "the billing period"].filter(Boolean);
        if (miss.length) out.push({ message: `${w.file} doesn't appear to show ${miss.join(" or ")}.`, evidence: [{ file: w.file }], fix: "Show each plan's price from the store product (product.priceString) with its period, for example \"$4.99 per week\", at least as large as any trial text." });
      }
      return out;
    },
  },
  {
    id: "paywall-no-exit", platform: "both", guideline: "Apple 2.1 / 3.1.2 (reviewer access)",
    title: "Paywall without a visible way to close it", severity: "info", confidence: "low", verified: V,
    why: "A paywall the reviewer can't close blocks the review unless the demo account already has premium. Many rejections start there.",
    ignoreIf: "the app is intentionally hard-paywalled and your review notes give a demo account with an active subscription or explain the sandbox purchase.",
    run(p) {
      const list = appMap(p).paywalls.filter((w) => w.ui && !w.hosted && !w.close);
      if (!list.length) return [];
      return [{ message: `${list.length} paywall screen${list.length > 1 ? "s have" : " has"} no close, back or "Not now" action that this scan could find.`, evidence: list.map((w) => ({ file: w.file })), fix: "Add a close button or \"Not now\" link, or state in the review notes how the reviewer can reach the paid features." }];
    },
  },
  {
    id: "ipad-review", platform: "ios", guideline: "Apple 2.4.1 (iPad compatibility)",
    title: "App runs on iPad; reviewers often test there", severity: "info", confidence: "high", verified: V,
    why: "Broken layouts or purchases that don't load on iPad are a common 2.1 rejection.",
    ignoreIf: "you've tested the main flow and purchases on an iPad.",
    run(p, pr) {
      if (!pr.tablet) return [];
      if (isNativeish(p) && p.pbxproj) return [{ message: "The Xcode project's device family includes iPad, so the app is offered on iPad.", evidence: [{ file: p.pbxproj.file, text: "TARGETED_DEVICE_FAMILY = \"1,2\"" }], fix: "Test the full flow on an iPad simulator, including purchases, or set Supported Destinations to iPhone only (TARGETED_DEVICE_FAMILY = 1) if you don't design for iPad." }];
      return [{ message: "supportsTablet is true, so the app is offered on iPad.", evidence: [{ file: p.appConfigFile, text: "supportsTablet: true" }], fix: "Test the full flow on an iPad simulator, including purchases, or set supportsTablet to false if you don't design for iPad." }];
    },
  },
];

export const SEVERITY_ORDER = { blocker: 0, warning: 1, info: 2 };
export const CONFIDENCE_ORDER = { high: 0, medium: 1, low: 2 };

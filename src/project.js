// Reads a mobile project from disk into one object the rules can check.
// Everything stays on the user's machine; nothing is sent anywhere.
import fs from "node:fs";
import path from "node:path";

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".expo", "Pods", "build", "dist", ".gradle",
  ".next", "coverage", "DerivedData", ".turbo", "web-build", ".preflight",
  "__e2e__", "e2e", "__tests__", "__mocks__", "tests", "test", "jest", "storybook", ".storybook",
  "fastlane", "patches", "docs", "vendor", "third-party", "fonts", "Carthage",
]);
const SOURCE_EXT = new Set([".js", ".jsx", ".ts", ".tsx", ".dart", ".swift", ".kt", ".java"]);
const MAX_FILES = 30000;
const SERVER_PATH = /^(supabase|server|backend|functions|convex|api|cloud-functions|edge-functions|netlify|amplify\/backend)\/|\+api\.(t|j)sx?$/;
// Tests, mocks, stories, debug tools and scripts aren't part of what reviewers run.
const MOCK_PATH = /(^|\/)(__mocks__|mocks?|fixtures|stories|storybook|e2e|__e2e__|detox|maestro|scripts|tests?|__tests__|specs?|debug|dev-?tools?|web|desktop|electron|[A-Za-z]*Tests|[A-Za-z]*UITests)\/|(^|\/)[A-Z]\w*(Test|Playground|Sandbox|Storybook)\w*(\/|\.(t|j)sx?$)|(^|\/)(jest|babel|metro|webpack|vite|eslint|detox|playwright)\.config\.[cm]?[jt]s$|(^|\/)test\.[jt]sx?$|\.(mock|stories|fixture|test|spec|e2e)\.(t|j)sx?$|(Spec|Tests?)\.(swift|m|kt|java)$/;
const MAX_FILE_BYTES = 400_000;

function readIf(p) {
  try { return fs.readFileSync(p, "utf8"); } catch { return null; }
}

function walk(root, out, rel = "") {
  if (out.length >= MAX_FILES) return;
  let entries;
  try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (out.length >= MAX_FILES) return;
    const r = path.join(rel, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
      walk(root, out, r);
    } else if (e.isFile()) {
      out.push(r);
    }
  }
}

function findFirst(files, matcher) {
  return files.find((f) => matcher(f.split(path.sep).join("/")));
}

export function loadProject(root) {
  root = path.resolve(root);
  if (!fs.existsSync(root)) throw new Error(`Folder not found: ${root}`);

  const files = [];
  walk(root, files);

  const pkgRaw = readIf(path.join(root, "package.json"));
  let pkg = {};
  try { pkg = pkgRaw ? JSON.parse(pkgRaw) : {}; } catch { pkg = {}; }
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };

  // Expo config: app.json is JSON; app.config.js/ts is code, so keep its text too.
  const appJsonRaw = readIf(path.join(root, "app.json"));
  let appJson = null;
  try { appJson = appJsonRaw ? JSON.parse(appJsonRaw) : null; } catch { appJson = null; }
  const expo = appJson?.expo || appJson || null;
  const appConfigFile = ["app.config.ts", "app.config.js"].find((f) => fs.existsSync(path.join(root, f)));
  const appConfigText = [appJsonRaw || "", appConfigFile ? readIf(path.join(root, appConfigFile)) || "" : ""].join("\n");

  // The main app's Info.plist, not a test target's or an extension's.
  const plists = files.map((f) => f.split(path.sep).join("/")).filter((f) => /^ios\/.+\/Info\.plist$/.test(f) && !/(Tests|UITests|Extension|Widget|Intents|Notification|Share|Clip|Watch|Stickers)[^/]*\//i.test(f));
  const score = (f) => { const t = readIf(path.join(root, f)) || ""; return (/UsageDescription/.test(t) ? 1e6 : 0) + t.length; };
  const infoPlistRel = plists.sort((a, b) => score(b) - score(a))[0];
  const manifestRel = findFirst(files, (f) => /android\/app\/src\/main\/AndroidManifest\.xml$/.test(f));
  const gradleRel = findFirst(files, (f) => /android\/app\/build\.gradle(\.kts)?$/.test(f));
  const rootGradleRel = findFirst(files, (f) => /^android\/build\.gradle(\.kts)?$/.test(f));
  const privacyManifestRel = findFirst(files, (f) => /PrivacyInfo\.xcprivacy$/.test(f) && f.startsWith("ios/"));
  const pubspecRaw = readIf(path.join(root, "pubspec.yaml"));

  const sources = [];
  const serverSources = [];
  for (const rel of files) {
    const ext = path.extname(rel);
    if (!SOURCE_EXT.has(ext)) continue;
    const norm = rel.split(path.sep).join("/");
    if (norm.startsWith("ios/") || norm.startsWith("android/")) {
      if (![".swift", ".kt", ".java"].includes(ext)) continue;
    }
    if (/\.(test|spec)\.[jt]sx?$/.test(norm) || norm.includes("__tests__")) continue;
    const full = path.join(root, rel);
    let size = 0;
    try { size = fs.statSync(full).size; } catch { continue; }
    if (size > MAX_FILE_BYTES) continue;
    const text = readIf(full);
    if (text == null) continue;
    // Server code (edge functions, backends) and mocks aren't shipped in the app: keep them apart
    // so rules about the app binary don't flag them, while profile detection can still see them.
    if (SERVER_PATH.test(norm)) serverSources.push({ file: norm, text });
    else if (MOCK_PATH.test(norm)) continue;
    else sources.push({ file: norm, text });
  }

  let framework = "unknown";
  if (deps["expo"]) framework = "expo";
  else if (deps["react-native"]) framework = "react-native";
  else if (pubspecRaw) framework = "flutter";
  else if (infoPlistRel || manifestRel) framework = "native";

  return {
    root,
    framework,
    pkg,
    deps,
    expo,
    appConfigText,
    appConfigFile: appConfigFile || (appJsonRaw ? "app.json" : null),
    infoPlist: infoPlistRel ? { file: infoPlistRel, text: readIf(path.join(root, infoPlistRel)) } : null,
    manifest: manifestRel ? { file: manifestRel, text: readIf(path.join(root, manifestRel)) } : null,
    gradle: [gradleRel, rootGradleRel].filter(Boolean).map((f) => ({ file: f, text: readIf(path.join(root, f)) || "" })),
    privacyManifest: privacyManifestRel ? { file: privacyManifestRel } : null,
    pubspec: pubspecRaw,
    sources,
    serverSources,
    fileCount: files.length,
  };
}

// Search helpers that return file:line evidence.
export function grep(project, regex, { limit = 5, files, code = false, server = false } = {}) {
  const hits = [];
  const pool = files || (server ? [...project.sources, ...(project.serverSources || [])] : project.sources);
  for (const s of pool) {
    const lines = s.text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      regex.lastIndex = 0;
      if (code && /^\s*(\/\/|\*|\/\*)/.test(lines[i])) continue;
      const subject = code ? lines[i].replace(/\s\/\/\s.*$/, "") : lines[i];
      if (regex.test(subject)) {
        hits.push({ file: s.file, line: i + 1, text: lines[i].trim().slice(0, 160) });
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}

export function hasDep(project, ...names) {
  return names.filter((n) => (n instanceof RegExp
    ? Object.keys(project.deps).some((d) => n.test(d))
    : project.deps[n] != null));
}

export function depsMatching(project, regex) {
  return Object.keys(project.deps).filter((d) => regex.test(d));
}

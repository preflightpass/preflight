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
const MOCK_PATH = /(^|\/)(__mocks__|mocks?|fixtures|stories|storybook|e2e|__e2e__|detox|maestro|scripts|tests?|__tests__|specs?|debug|dev-?tools?|web|desktop|electron|[A-Za-z]*Tests|[A-Za-z]*UITests)\/|(^|\/)[A-Z]\w*(Test|Playground|Sandbox|Storybook)\w*(\/|\.(t|j)sx?$)|(^|\/)(jest|babel|metro|webpack|vite|vitest|eslint|detox|playwright)\.(config|setup)\.[cm]?[jt]s$|(^|\/)setupTests\.[jt]sx?$|(^|\/)test\.[jt]sx?$|\.(mock|stories|fixture|test|spec|e2e|testIds?)\.(t|j)sx?$|[a-z](Tests?|Spec)\.(t|j)sx?$|(^|\/)[^/]*(test-?utils?|test-?helpers?|TestUtils?|TestHelpers?|testData|test-?data|fakes?)[^/]*\.(t|j)sx?$|(Spec|Tests?)\.(swift|m|kt|java)$/;
const MAX_FILE_BYTES = 400_000;
// A root api/ folder is often the app's own API client (api/client.ts). Count it as server code only when it handles requests.
const HANDLER = /\b(VercelRequest|NextApiRequest|NextRequest)\b|from\s+["'](express|fastify|hono|next\/server|@vercel\/node)["']|require\(["'](express|fastify)["']\)|export\s+(async\s+)?(function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b|\(\s*req(uest)?\b[^)]*,\s*res(ponse)?\b/;
const isServer = (file, text) => SERVER_PATH.test(file) && (!/^api\//.test(file) || /\+api\.(t|j)sx?$/.test(file) || HANDLER.test(text));

// Reports are read by AI agents and pasted into chats, so a key found in the code is never shown in full.
const SECRET = /\b(sk-ant-|sk-or-|sk-proj-|sk-|sk_live_|AIza|AKIA)[A-Za-z0-9_-]{12,}/g;
export const redact = (t) => t.replace(SECRET, (_, prefix) => `${prefix}…(hidden)`);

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


// ---------- monorepos ----------
const isRN = (pkg) => { const d = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }; return !!(d["react-native"] || d["expo"]); };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };

// An app (not a native library): an Expo config, an Xcode project, or android/app.
function isAppDir(d) {
  if (["app.json", "app.config.ts", "app.config.js"].some((f) => fs.existsSync(path.join(d, f)))) return true;
  if (fs.existsSync(path.join(d, "android", "app"))) return true;
  try { return fs.readdirSync(path.join(d, "ios")).some((f) => f.endsWith(".xcodeproj")); } catch { return false; }
}

// Folders under root (up to 3 levels) that hold a React Native / Expo app.
function findApps(root) {
  const out = [];
  const visit = (dir, depth) => {
    if (depth > 3) return;
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
      const d = path.join(dir, e.name);
      const pkg = readJson(path.join(d, "package.json"));
      const looksLikeApp = pkg && isRN(pkg) && isAppDir(d);
      if (looksLikeApp) out.push(path.relative(root, d).split(path.sep).join("/"));
      else visit(d, depth + 1);
    }
  };
  visit(root, 1);
  const rank = (r) => (/(^|\/)(mobile|native|expo|app|main-app|ios)$/i.test(r) ? 0 : 1) + (fs.existsSync(path.join(root, r, "ios")) ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || a.length - b.length);
}

// The workspace top above an app (package.json "workspaces" or pnpm-workspace.yaml), and its packages by name.
function workspacePackages(appRoot) {
  let top = null; let dir = appRoot;
  for (let i = 0; i < 5; i++) {
    const parent = path.dirname(dir); if (parent === dir) break; dir = parent;
    const pkg = readJson(path.join(dir, "package.json"));
    if (pkg?.workspaces || fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) { top = dir; break; }
  }
  if (!top) return { top: null, byName: {} };
  const pkg = readJson(path.join(top, "package.json")) || {};
  let globs = Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages || [];
  const pnpm = readIf(path.join(top, "pnpm-workspace.yaml"));
  if (pnpm) globs = globs.concat([...pnpm.matchAll(/^\s*-\s*['"]?([^'"\n#]+)['"]?/gm)].map((m) => m[1].trim()));
  const byName = {};
  const addDir = (d) => { const pj = readJson(path.join(d, "package.json")); if (pj?.name) byName[pj.name] = { dir: d, pkg: pj }; };
  for (const g of globs) {
    if (g.startsWith("!")) continue;
    const parts = g.replace(/\/\*\*?$/, "");
    const base = path.join(top, parts);
    if (g.endsWith("*")) {
      const walkPk = (d, depth) => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
        for (const e of es) if (e.isDirectory() && !SKIP_DIRS.has(e.name) && !e.name.startsWith(".")) { const sub = path.join(d, e.name); if (fs.existsSync(path.join(sub, "package.json"))) addDir(sub); else if (g.endsWith("**") && depth < 2) walkPk(sub, depth + 1); } };
      walkPk(base, 0);
    } else addDir(base);
  }
  return { top, byName };
}

// The folder tools should work in: the app itself, or the app inside a monorepo the user pointed at.
export function appRoot(root) {
  root = path.resolve(root);
  const pkg = readJson(path.join(root, "package.json"));
  const isApp = pkg && isRN(pkg) && isAppDir(root);
  if (isApp || fs.existsSync(path.join(root, "pubspec.yaml")) || !fs.existsSync(root)) return { root, picked: null, others: [] };
  const apps = findApps(root);
  return apps.length ? { root: path.join(root, apps[0]), picked: apps[0], others: apps.slice(1), from: root } : { root, picked: null, others: [] };
}

export function loadProject(root) {
  root = path.resolve(root);
  if (!fs.existsSync(root)) throw new Error(`Folder not found: ${root}`);

  // Pointed at a monorepo (or any folder that isn't the app itself)? Scan the app inside it.
  let monorepo = null;
  const ar = appRoot(root);
  if (ar.picked) { monorepo = { pickedFrom: root, app: ar.picked, others: ar.others }; root = ar.root; }

  const files = [];
  walk(root, files);

  const pkgRaw = readIf(path.join(root, "package.json"));
  let pkg = {};
  try { pkg = pkgRaw ? JSON.parse(pkgRaw) : {}; } catch { pkg = {}; }
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };

  // In a workspace, the app's code often lives in local packages it depends on (packages/app, packages/ui…).
  // Read those too, and their dependencies, so screens, purchases and permissions there are seen.
  const ws = workspacePackages(root);
  const localPkgs = [];
  if (ws.top) {
    const queue = Object.keys(deps).filter((n) => ws.byName[n]);
    const seen = new Set();
    while (queue.length && localPkgs.length < 40) {
      const n = queue.shift(); if (seen.has(n)) continue; seen.add(n);
      const w = ws.byName[n]; if (path.resolve(w.dir) === root) continue;
      localPkgs.push({ name: n, dir: w.dir });
      for (const [d, v] of Object.entries(w.pkg.dependencies || {})) {
        if (ws.byName[d]) queue.push(d);
        else if (!deps[d]) deps[d] = v;
      }
    }
  }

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
  const propsText = readIf(path.join(root, "android", "gradle.properties"));
  const proguardText = readIf(path.join(root, "android", "app", "proguard-rules.pro"));
  const privacyManifestRel = findFirst(files, (f) => /PrivacyInfo\.xcprivacy$/.test(f) && f.startsWith("ios/"));
  const pubspecRaw = readIf(path.join(root, "pubspec.yaml"));

  const sources = [];
  const serverSources = [];
  let fileCountExtra = 0;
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
    if (isServer(norm, text)) serverSources.push({ file: norm, text });
    else if (MOCK_PATH.test(norm)) continue;
    else sources.push({ file: norm, text });
  }

  for (const w of localPkgs) {
    const list = []; walk(w.dir, list);
    for (const rel of list) {
      const ext = path.extname(rel); if (!SOURCE_EXT.has(ext) || [".swift", ".kt", ".java", ".dart"].includes(ext)) continue;
      const inPkg = rel.split(path.sep).join("/");
      if (MOCK_PATH.test(inPkg) || (SERVER_PATH.test(inPkg) && !/^api\//.test(inPkg)) || /(^|\/)(ios|android)\//.test(inPkg)) continue;
      const full = path.join(w.dir, rel);
      let size = 0; try { size = fs.statSync(full).size; } catch { continue; }
      if (size > MAX_FILE_BYTES) continue;
      const text = readIf(full); if (text == null || isServer(inPkg, text)) continue;
      sources.push({ file: path.relative(root, full).split(path.sep).join("/"), text, pkg: w.name });
      fileCountExtra++;
    }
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
    gradleProps: propsText != null ? { file: "android/gradle.properties", text: propsText } : null,
    proguard: proguardText != null ? { file: "android/app/proguard-rules.pro", text: proguardText } : null,
    privacyManifest: privacyManifestRel ? { file: privacyManifestRel } : null,
    pubspec: pubspecRaw,
    sources,
    serverSources,
    fileCount: files.length + fileCountExtra,
    monorepo,
    localPackages: localPkgs.map((w) => w.name),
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
        hits.push({ file: s.file, line: i + 1, text: redact(lines[i].trim()).slice(0, 160) });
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

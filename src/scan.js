import fs from "node:fs";
import path from "node:path";
import { ensurePreflightDir } from "./util.js";
import { loadProject } from "./project.js";
import { detectProfile, describeProfile } from "./profile.js";
import { RULES, RULES_VERSION, SEVERITY_ORDER, CONFIDENCE_ORDER } from "./rules.js";

// ---------- ignore list ----------
// Decisions live in .preflight/ignore.json; a comment "preflight-ignore: <rule-id>" in the code also works.
export function ignoreFile(root) { return path.join(root, ".preflight", "ignore.json"); }
export function readIgnores(root) {
  try { return JSON.parse(fs.readFileSync(ignoreFile(root), "utf8")); } catch { return {}; }
}
export function writeIgnore(root, ruleId, reason) {
  const all = readIgnores(root);
  if (reason === null) delete all[ruleId];
  else all[ruleId] = { reason, date: new Date().toISOString().slice(0, 10) };
  ensurePreflightDir(path.dirname(ignoreFile(root)));
  fs.writeFileSync(ignoreFile(root), JSON.stringify(all, null, 2));
  return all;
}
function inlineIgnores(project) {
  const ids = new Set();
  for (const s of project.sources) {
    const re = /preflight-ignore:\s*([a-z0-9-]+)/g; let m;
    while ((m = re.exec(s.text))) ids.add(m[1]);
  }
  return ids;
}

// ---------- scan ----------
// ---------- memory between scans ----------
const memFile = (root, name) => path.join(root, ".preflight", name);
function readMem(root, name) { try { return JSON.parse(fs.readFileSync(memFile(root, name), "utf8")); } catch { return null; } }
function writeMem(root, name, data) {
  try { ensurePreflightDir(path.join(root, ".preflight")); fs.writeFileSync(memFile(root, name), JSON.stringify(data, null, 2)); } catch {}
}
export const readWatch = (root) => readMem(root, "watch.json") || {};
export function addWatch(root, ruleIds, guideline) {
  const w = readWatch(root);
  for (const id of ruleIds) w[id] = { guideline, date: new Date().toISOString().slice(0, 10) };
  writeMem(root, "watch.json", w);
  return w;
}
const keyOf = (f) => `${f.rule}|${f.message}`;

export function scan(root, { platform = "auto", only = null, remember = true } = {}) {
  const project = loadProject(root);
  const profile = detectProfile(project);
  const fileIgnores = readIgnores(project.root);
  const codeIgnores = inlineIgnores(project);
  const findings = [];
  const ignored = [];
  const skipped = [];
  const notRun = []; // rules that read React Native screens only, on a Flutter or native app
  const nativeish = project.framework === "flutter" || project.framework === "native";

  const watch = readWatch(project.root);
  const wantIos = platform === "ios" || platform === "both" || (platform === "auto" && profile.ios);
  const wantAndroid = platform === "android" || platform === "both" || (platform === "auto" && profile.android);
  const hybrid = HYBRID[project.framework];
  for (const rule of hybrid ? [] : RULES) {
    if (only && !only.includes(rule.id)) continue;
    if ((rule.platform === "ios" && !wantIos) || (rule.platform === "android" && !wantAndroid)) { skipped.push(rule.id); continue; }
    if (rule.rnOnly && nativeish) { notRun.push(rule.id); continue; }
    let results = [];
    try { results = rule.run(project, profile) || []; } catch (e) {
      results = [{ message: `Rule failed to run: ${e.message}`, evidence: [], fix: "Report this to PreflightPass.", severity: "info", confidence: "low" }];
    }
    for (const r of results) {
      const f = {
        rule: rule.id, title: rule.title, guideline: rule.guideline, platform: rule.platform,
        why: rule.why, ignoreIf: rule.ignoreIf, verified: rule.verified,
        ...r,
        severity: r.severity || rule.severity,
        confidence: r.confidence || rule.confidence,
      };
      if (watch[rule.id]) f.watched = watch[rule.id];
      if (fileIgnores[rule.id]) ignored.push({ ...f, ignoredBecause: fileIgnores[rule.id].reason });
      else if (codeIgnores.has(rule.id)) ignored.push({ ...f, ignoredBecause: "preflight-ignore comment in code" });
      else findings.push(f);
    }
  }
  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence]);
  let changes = null;
  if (!only) {
    const last = readMem(project.root, "last-scan.json");
    const now = findings.map(keyOf);
    if (last) {
      const before = new Set(last.keys), after = new Set(now);
      changes = { since: last.date, fixed: last.keys.filter((k) => !after.has(k)).map((k) => k.split("|")[0]), added: now.filter((k) => !before.has(k)).map((k) => k.split("|")[0]) };
    }
    if (remember) writeMem(project.root, "last-scan.json", { date: new Date().toISOString(), rulesVersion: RULES_VERSION, keys: now });
  }
  // A Flutter or native app where no source file could be read: only its settings were checked.
  const codeless = nativeish && !project.sources.length ? "no app code was found to read (only the project settings were checked)"
    : project.framework === "flutter" && !project.infoPlist && !project.manifest && !project.pbxproj ? "there's no ios/ or android/ folder yet (flutter create . adds them), so the store settings couldn't be checked" : null;
  return { project, profile, findings, ignored, skipped, notRun, changes, verdict: verdict({ ios: wantIos, android: wantAndroid }, findings, project.framework, codeless) };
}

// A blocker the code proves (high/medium confidence) must be fixed. A low-confidence blocker
// or any warning needs a human look. Notes are reminders.
function bucket(f) {
  if (f.watched && f.severity !== "info") return "fix";
  if (f.severity === "blocker" && f.confidence !== "low") return "fix";
  if (f.severity === "info") return "note";
  return "check";
}

// Silence on a folder that isn't a mobile app isn't a pass.
const HYBRID = { capacitor: "Capacitor or Ionic", cordova: "Cordova", nativescript: "NativeScript" };
export const unsupported = (framework) => (framework === "unknown" ? "no Expo, React Native, Flutter or native iOS/Android app was found here, so the checks couldn't run" : HYBRID[framework] ? `this is a ${HYBRID[framework]} app, and PreflightPass doesn't read those yet, so the checks couldn't run` : null);
// Checks built on the screen map (when permissions are asked, sign-in walls, a declined permission) read React Native screens only.
export const partial = (framework) => (framework === "flutter" || framework === "native" ? `${framework === "flutter" ? "Flutter" : "Native"} app: build, privacy, sign-in, purchase, ads and permission checks all ran. The reviewer-path checks (when each permission is asked, a sign-in wall on launch, what happens after Don't Allow) read React Native screens only, so check those by hand on a device.` : null);

// Only the stores that were checked get a verdict.
function verdict(checked, findings, framework, codeless = null) {
  const no = unsupported(framework) || codeless || null;
  const per = {};
  for (const [store, on, plat] of [["App Store", checked.ios, "ios"], ["Google Play", checked.android, "android"]]) {
    if (!on) continue;
    const mine = findings.filter((f) => f.platform === "both" || f.platform === plat);
    const fix = mine.filter((f) => bucket(f) === "fix").length;
    const check = mine.filter((f) => bucket(f) === "check").length;
    per[store] = fix ? `Not ready: fix ${fix} issue${fix > 1 ? "s" : ""} first` : no ? `Can't say: ${no}` : check ? `Likely ready: review ${check} item${check > 1 ? "s" : ""}` : "Ready as far as code checks can tell";
  }
  return per;
}

const CONF = { high: "sure", medium: "likely", low: "possible" };

export function formatReport(res, { next = null } = {}) {
  const { project, profile, findings, ignored, verdict: v } = res;
  const L = [];
  L.push("# PreflightPass report");
  L.push(describeProfile(profile, project));
  L.push(`Rules dated ${RULES_VERSION} · ${project.fileCount} files read on this machine · nothing uploaded`);
  if (project.monorepo) L.push(`Monorepo: scanned the app in ${project.monorepo.app}${project.monorepo.others.length ? ` (other apps found: ${project.monorepo.others.join(", ")}; pass a folder to scan one of those)` : ""}.`);
  if (partial(project.framework)) L.push(partial(project.framework));
  if (project.localPackages?.length) L.push(`Also read ${project.localPackages.length} workspace package${project.localPackages.length > 1 ? "s" : ""} the app uses: ${project.localPackages.slice(0, 8).join(", ")}${project.localPackages.length > 8 ? "…" : ""}.`);
  L.push("");
  if (res.changes) {
    const c = res.changes;
    const uniq = (a) => [...new Set(a)];
    L.push(`Since your last scan (${c.since.slice(0, 10)}): ${c.fixed.length ? `${c.fixed.length} fixed (${uniq(c.fixed).join(", ")})` : "nothing fixed"} · ${c.added.length ? `${c.added.length} new (${uniq(c.added).join(", ")})` : "nothing new"}`);
    L.push("");
  }
  L.push("## Verdict");
  Object.entries(v).forEach(([store, text]) => L.push(`- ${store}: ${text}`));
  L.push("");

  const groups = [
    ["fix", "## 1. Fix before you submit", "These are clear in your code and are common rejection reasons."],
    ["check", "## 2. Check these", "Real risks, but your app may already be fine. Each one says when it's safe to ignore."],
    ["note", "## 3. Notes for your store listing", "Reminders for App Store Connect and Play Console. Nothing to change in code unless noted."],
  ];
  let n = 0;
  for (const [key, head, sub] of groups) {
    const list = findings.filter((f) => bucket(f) === key);
    if (!list.length) continue;
    L.push(head); L.push(sub); L.push("");
    for (const f of list) {
      n++;
      L.push(`### ${n}. ${f.title}`);
      L.push(`${f.guideline} · ${f.platform === "both" ? "both stores" : f.platform === "ios" ? "App Store" : "Google Play"} · confidence: ${CONF[f.confidence]} · rule: ${f.rule}`);
      if (f.watched) L.push(`You were rejected under ${f.watched.guideline} before (${f.watched.date}). Treat this as a blocker.`);
      L.push(f.message);
      if (f.evidence?.length) f.evidence.forEach((e) => e.file && L.push(`- ${e.file}${e.line ? `:${e.line}` : ""}${e.text ? `  ${e.text}` : ""}`));
      L.push(`Why it matters: ${f.why}`);
      L.push(`Fix: ${f.fix}`);
      L.push(`Safe to ignore if ${f.ignoreIf}`);
      L.push("");
    }
  }
  if (!findings.length && !unsupported(project.framework)) L.push("No issues found by the code checks. Run mock_review or review_packet next (Ship Pass or Pro): the reviewer's first minute and your store settings still matter.", "");
  if (ignored.length) {
    L.push(`## Ignored by you (${ignored.length})`);
    ignored.forEach((f) => L.push(`- ${f.title} (${f.rule}): ${f.ignoredBecause}`));
    L.push("");
  }
  L.push("---");
  if (next) { L.push(next); return L.join("\n"); }
  L.push("Next: run verify_fix after each fix and check_listing for the store text (both free). With a Ship Pass or Pro: mock_review for a full reviewer-style judgement, privacy_forms for App Privacy and Data safety drafts, review_packet for the reviewer's notes.");
  L.push("To mark a finding as fine for this app, use ignore_finding with the rule id and your reason, or add a comment `preflight-ignore: <rule-id>` in the code. PreflightPass can't see App Store Connect or Play Console settings; review_packet lists those checks.");
  return L.join("\n");
}

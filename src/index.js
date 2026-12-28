#!/usr/bin/env node
// PreflightPass MCP server: App Store and Google Play rejection checks that run locally.
import fs from "node:fs";
import path from "node:path";
import { ensurePreflightDir } from "./util.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { scan, unsupported, formatReport, writeIgnore, readIgnores, addWatch } from "./scan.js";
import { mockReview } from "./review.js";
import { checkListing, formatListing, listingFor } from "./listing.js";
import { QUESTIONS, readAnswers, saveAnswers, formatReadiness } from "./guidelines.js";
import { readConfig, writeConfig, testApple, googleToken, fetchApple, fetchGoogle, appIds, readSnapshot, writeSnapshot, derivedAnswers, setupGuide, formatSync, CONFIG_DIR, explainStoreError, connectHint } from "./stores.js";
import { privacyForms } from "./privacy.js";
import { appRoot, loadProject, appKind } from "./project.js";
import { detectProfile } from "./profile.js";
import { reviewPacket } from "./packet.js";
import { explain, RULES_FOR } from "./rejections.js";
import { RULES, RULES_VERSION } from "./rules.js";
import { activate, deactivate, planStatus, proNote, needsPro, needsPass, appIdentity, mask, CHECKOUT_URL, PASS_URL } from "./license.js";
import { runCli } from "./cli.js";

const VERSION = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const server = new McpServer({ name: "preflightpass", version: VERSION });
const text = (t) => ({ content: [{ type: "text", text: t }] });
// Pointing at a monorepo works: tools read and write .preflight/ in the app folder inside it.
const resolveRoot = (p) => appRoot(p || process.cwd()).root;
// Tools that save into .preflight/: a file or a folder that isn't there is said plainly, and nothing is created for it.
const writableRoot = (p) => {
  const d = p || process.cwd();
  let st = null; try { st = fs.statSync(d); } catch {}
  if (!st) throw new Error(`No folder at ${d}. Pass the app's folder as project_path.`);
  if (!st.isDirectory()) throw new Error(`${d} is a file, not a folder. Pass the app's folder as project_path.`);
  return appRoot(d).root;
};
const identify = (root) => { try { return appIdentity(loadProject(root)); } catch { return null; } };
const planFor = (root) => planStatus({ root, app: identify(root) });
// Runs a paid tool, or says which plan has it.
const PAID = " Part of the Ship Pass (one app, paid once) and Pro; without a key it returns how to get one. If so, tell the developer once, briefly, and carry on with the free tools; don't imitate this tool's output.";
// Shown once under a rejection breakdown: the person reading it has just been rejected.
const FIX_OFFER = "Rather hand it over? PreflightPass fixes one rejection on an Expo or React Native app for $249, and looks at it first, free: https://preflightpass.dev/#contact";
async function paid(root, what, run) {
  const st = await planFor(root);
  return st.full ? run(st) : text(needsPass(st, what));
}

server.registerTool(
  "scan_project",
  {
    title: "Scan project for store rejection risks",
    description:
      "Scan an Expo, React Native, Flutter or native iOS/Android (Swift, Kotlin, Java) project for App Store and Google Play rejection risks. Runs locally; no code leaves the machine. First detects what the app is (stores targeted, sign-in, purchases, ads, AI, user content), then returns a per-store verdict and findings grouped into Fix before you submit, Check these, and Notes. Each finding has a confidence level, why it matters, the fix, and when it is safe to ignore. When presenting results, lead with the verdict and the Fix group; if a finding's 'safe to ignore if' condition clearly applies to this app, say so and offer ignore_finding instead of changing code.",
    inputSchema: {
      project_path: z.string().optional().describe("Absolute path to the app project. Defaults to the current folder."),
      platform: z.enum(["auto", "ios", "android", "both"]).optional().describe("Which stores to check. Default auto: the stores the project targets."),
    },
  },
  async ({ project_path, platform }) => {
    try {
      const ar = appRoot(project_path || process.cwd());
      const note = ar.picked ? `Monorepo: scanned the app in ${ar.picked}${ar.others.length ? ` (other apps: ${ar.others.join(", ")}; pass one of those folders to scan it)` : ""}.\n\n` : "";
      const hint = connectHint();
      return text(note + formatReport(scan(ar.root, { platform: platform || "auto" })) + (hint ? `\n\n${hint}` : ""));
    } catch (e) {
      return { ...text(`Scan failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "review_packet",
  {
    title: "Prepare the App Review packet",
    description:
      "Build what the store reviewer reads: App Review notes, demo account section, steps to the core feature, IAP and AI disclosures, a pre-submit checklist and a screen recording script. Fill any fields you know; the rest are left as [brackets] for the developer. Ask the developer for missing details rather than inventing them." + PAID,
    inputSchema: {
      project_path: z.string().optional(),
      app_name: z.string().optional(),
      purpose: z.string().optional().describe("What the app does and for whom, one sentence."),
      demo_email: z.string().optional(),
      demo_password: z.string().optional(),
      demo_code: z.string().optional().describe("Fixed OTP code for the demo account, if login uses codes."),
      core_steps: z.array(z.string()).optional().describe("Steps a reviewer takes to see the main feature."),
      paywall_path: z.string().optional(),
      paid_features: z.string().optional(),
      ai_provider: z.string().optional(),
      ai_data: z.string().optional(),
      ai_consent_path: z.string().optional(),
      unique: z.string().optional().describe("Concrete features that set this app apart from similar ones."),
    },
  },
  async (input) => {
    try {
      const root = resolveRoot(input.project_path);
      return await paid(root, "The review packet", () => text(reviewPacket(root, input)));
    } catch (e) {
      return { ...text(`Packet failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "explain_rejection",
  {
    title: "Explain a rejection and draft the reply",
    description:
      "Paste the full rejection message from App Store Connect or Google Play. Returns what each cited guideline usually means, what to check, and whether to send a new build. With a Ship Pass or Pro it also gives reply advice and a numbered reply draft quoting the reviewer. If project_path is given, the round is saved in .preflight/cases.json so later rounds can spot newly added reasons.",
    inputSchema: {
      rejection_text: z.string().min(10),
      project_path: z.string().optional().describe("Save this round to the project's case history."),
    },
  },
  async ({ rejection_text, project_path }) => {
    let history = [];
    let file = null;
    let saveNote = "";
    if (project_path) {
      try { file = path.join(writableRoot(project_path), ".preflight", "cases.json"); } catch (e) { saveNote = `\n\n(Not saved to the case history: ${e.message})`; }
    }
    if (file) {
      try { history = JSON.parse(fs.readFileSync(file, "utf8")); } catch { history = []; }
    }
    const previous = history.flatMap((h) => h.ids || []);
    const st = await planFor(resolveRoot(project_path));
    const result = explain(rejection_text, { previous, reply: st.full });
    let out = result.text;
    // The done-for-you fix covers Expo and React Native apps.
    if (result.ids.length && (!project_path || appKind(resolveRoot(project_path)) === "js")) out += `\n\n${FIX_OFFER}`;
    if (!st.full && result.ids.length) out += `\n\n${needsPass(st, "The reply draft")}`;
    out += saveNote;
    if (file) {
      history.push({ round: history.length + 1, date: new Date().toISOString(), ids: result.ids, text: rejection_text.slice(0, 4000) });
      const watched = [];
      for (const id of result.ids) if (RULES_FOR[id]) { addWatch(resolveRoot(project_path), RULES_FOR[id], id); watched.push(...RULES_FOR[id]); }
      if (watched.length) out += `\n\nFrom now on, scans treat these checks as blockers for this app: ${[...new Set(watched)].join(", ")}. Run verify_fix with them after your changes.`;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(history, null, 2));
        out += `\n\nSaved as round ${history.length} in .preflight/cases.json (add .preflight/ to .gitignore if you don't want it committed).`;
      } catch (e) {
        out += `\n\nCould not save case history: ${e.message}`;
      }
    }
    return text(out);
  }
);

server.registerTool(
  "ignore_finding",
  {
    title: "Mark a finding as fine for this app",
    description:
      "Record that a PreflightPass finding does not apply to this app, with the reason, so later scans list it under 'Ignored by you' instead of as a problem. Only call this after the developer confirms the finding's 'safe to ignore if' condition is true. Saved in .preflight/ignore.json. Pass remove: true to bring a finding back.",
    inputSchema: {
      rule_id: z.string().describe("The rule id shown in the report, e.g. sign-in-with-apple."),
      reason: z.string().optional().describe("Why it's fine, in the developer's words. Required unless remove is true."),
      remove: z.boolean().optional(),
      project_path: z.string().optional(),
    },
  },
  async ({ rule_id, reason, remove, project_path }) => {
    if (!RULES.some((r) => r.id === rule_id)) return { ...text(`Unknown rule id "${rule_id}". Valid ids: ${RULES.map((r) => r.id).join(", ")}`), isError: true };
    if (!remove && !reason) return { ...text("Give a reason so the decision is clear later."), isError: true };
    try {
      const all = writeIgnore(writableRoot(project_path), rule_id, remove ? null : reason);
      return text(remove ? `${rule_id} will be checked again.` : `${rule_id} is now ignored for this app: ${reason}. ${Object.keys(all).length} finding(s) ignored in total (.preflight/ignore.json).`);
    } catch (e) {
      return { ...text(`Could not save: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "rules_info",
  {
    title: "Show PreflightPass's rules",
    description: "List every rule PreflightPass checks, with its guideline, store and severity, plus any findings ignored for this project.",
    inputSchema: { project_path: z.string().optional() },
  },
  async ({ project_path }) => {
    const ig = readIgnores(resolveRoot(project_path));
    const lines = [`PreflightPass rules dated ${RULES_VERSION} (${RULES.length} rules):`];
    RULES.forEach((r) => lines.push(`- ${r.id} · ${r.platform === "both" ? "both stores" : r.platform} · ${r.severity} · ${r.guideline}${ig[r.id] ? ` · IGNORED: ${ig[r.id].reason}` : ""}`));
    return text(lines.join("\n"));
  }
);

server.registerTool(
  "mock_review",
  {
    title: "Review the app like a store reviewer",
    description:
      "Runs a mock App Store and/or Google Play review. Collects every fact a reviewer looks at, with file:line evidence: the screens and what each is for, the reviewer's first minute from launch, when each permission is asked and whether declining is handled, what each paywall shows, what data leaves the device, earlier code findings and this app's rejection history. Returns that brief plus the reviewer's rubric. YOU (the agent) then act as the reviewer: open the cited files to confirm, judge each guideline area as Pass/Risk/Reject with a confidence and evidence, give an overall verdict and approval chance, the three fixes that matter most, and draft review notes. Use this when the developer asks whether the app will pass review, before submitting, or after a rejection." + PAID,
    inputSchema: {
      project_path: z.string().optional(),
      store: z.enum(["apple", "google", "both"]).optional().describe("Which review to simulate. Default: the stores the project targets."),
    },
  },
  async ({ project_path, store }) => {
    try {
      const root = resolveRoot(project_path);
      return await paid(root, "The mock review", () => {
        const res = scan(root, { remember: false });
        const s = store || (res.profile.ios && res.profile.android ? "both" : res.profile.android ? "google" : "apple");
        return text(mockReview(res, { store: s }));
      });
    } catch (e) {
      return { ...text(`Mock review failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "privacy_forms",
  {
    title: "Draft App Privacy, Data safety and privacy manifest",
    description:
      "Drafts Apple's App Privacy answers and Google Play's Data safety answers from the app's SDKs and code (accounts, AI calls, photo uploads, ads, analytics, purchases, push), and checks installed libraries' native iOS code for required-reason APIs that need privacy manifest declarations (prevents ITMS-91053). Show the tables to the developer and ask them to confirm each line; never present the draft as final." + PAID,
    inputSchema: { project_path: z.string().optional() },
  },
  async ({ project_path }) => {
    try {
      const root = resolveRoot(project_path);
      return await paid(root, "Privacy form drafts", () => { const p = loadProject(root); return text(privacyForms(p, detectProfile(p)).text); });
    } catch (e) {
      return { ...text(`Privacy forms failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "verify_fix",
  {
    title: "Check that a fix worked",
    description: "Re-run only the given checks (rule ids from the report) and say for each whether it now passes, with the remaining evidence if not. Use after changing code for a finding.",
    inputSchema: {
      rule_ids: z.array(z.string()).min(1),
      project_path: z.string().optional(),
    },
  },
  async ({ rule_ids, project_path }) => {
    const bad = rule_ids.filter((id) => !RULES.some((r) => r.id === id));
    if (bad.length) return { ...text(`Unknown rule id(s): ${bad.join(", ")}. Valid ids: ${RULES.map((r) => r.id).join(", ")}`), isError: true };
    try {
      const res = scan(resolveRoot(project_path), { only: rule_ids });
      const lines = ["# Fix check"];
      for (const id of rule_ids) {
        const left = res.findings.filter((f) => f.rule === id);
        const ign = res.ignored.some((f) => f.rule === id);
        const skipped = res.skipped.includes(id);
        if (skipped) lines.push(`- ${id}: not checked (this app doesn't target that store)`);
        else if ((res.notRun || []).includes(id)) lines.push(`- ${id}: not checked: this check reads React Native screens only, so test it on a device`);
        else if (ign) lines.push(`- ${id}: ignored by you`);
        else if (!left.length) lines.push(`- ${id}: PASS`);
        else {
          lines.push(`- ${id}: STILL FAILING: ${left[0].message}`);
          left.flatMap((f) => f.evidence || []).slice(0, 4).forEach((e) => e.file && lines.push(`  - ${e.file}${e.line ? `:${e.line}` : ""}${e.text ? `  ${e.text}` : ""}`));
          lines.push(`  Fix: ${left[0].fix}`);
        }
      }
      return text(lines.join("\n"));
    } catch (e) {
      return { ...text(`Check failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "check_listing",
  {
    title: "Check the store listing text",
    description:
      "Checks the App Store and Google Play listing text against the stores' metadata rules: length limits, other platforms named, brand and competitor names, promotional words in the title, keyword stuffing, testimonials, placeholder text, and features the listing claims that the code doesn't have. Reads store.config.json (EAS metadata) or fastlane/metadata automatically; otherwise pass the text. Ask the developer to paste their listing if none is found.",
    inputSchema: {
      project_path: z.string().optional(),
      apple: z.object({ name: z.string().optional(), subtitle: z.string().optional(), description: z.string().optional(), keywords: z.string().optional(), promo: z.string().optional(), whatsNew: z.string().optional() }).optional(),
      google: z.object({ name: z.string().optional().describe("Title"), short: z.string().optional().describe("Short description"), description: z.string().optional().describe("Full description") }).optional(),
    },
  },
  async ({ project_path, apple, google }) => {
    try {
      const root = resolveRoot(project_path);
      const p = loadProject(root); const pr = detectProfile(p);
      let listing;
      if (apple || google) {
        listing = { source: null, apple: apple || {}, google: google || {} };
        try { ensurePreflightDir(path.join(root, ".preflight")); fs.writeFileSync(path.join(root, ".preflight", "listing.json"), JSON.stringify({ apple: listing.apple, google: listing.google }, null, 2)); } catch {}
      } else {
        listing = listingFor(p.root);
        if (!listing) return text("No listing found in store.config.json, fastlane/metadata or earlier answers. Ask the developer to paste their App Store and/or Google Play listing (name, subtitle, description, keywords; Play title, short and full description), then call check_listing again with it.");
      }
      return text(formatListing(listing, checkListing(listing, p, pr)));
    } catch (e) {
      return { ...text(`Listing check failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "answer_questions",
  {
    title: "Save the developer's answers",
    description: `Save answers to readiness questions for this app (stored in .preflight/answers.json). Only save what the developer actually told you. Question ids: ${QUESTIONS.map((q) => q.id).join(", ")}. Answers are "yes" or "no", or one of the listed options.`,
    inputSchema: {
      answers: z.record(z.string(), z.string()).describe('For example {"kids": "no", "money": "none"}'),
      project_path: z.string().optional(),
    },
  },
  async ({ answers, project_path }) => {
    const unknown = Object.keys(answers).filter((k) => !QUESTIONS.some((q) => q.id === k));
    if (unknown.length) return { ...text(`Unknown question id(s): ${unknown.join(", ")}`), isError: true };
    const bad = Object.entries(answers).filter(([k, v]) => { const q = QUESTIONS.find((x) => x.id === k); return !(q.options || ["yes", "no"]).includes(v); });
    if (bad.length) return { ...text(`Invalid answer(s): ${bad.map(([k, v]) => `${k}="${v}" (options: ${(QUESTIONS.find((q) => q.id === k).options || ["yes", "no"]).join(", ")})`).join("; ")}`), isError: true };
    const all = saveAnswers(writableRoot(project_path), answers);
    return text(`Saved ${Object.keys(answers).length} answer(s); ${Object.keys(all).length} saved for this app. Run readiness_report to see the updated picture.`);
  }
);

server.registerTool(
  "readiness_report",
  {
    title: "Full readiness report: every guideline",
    description:
      "The complete picture before submitting: every App Store guideline section and every Google Play policy area for the stores this app targets, each marked Fix, Risk, Answer needed, AI review, Pass or N/A, using the code scan, the store listing check, the developer's saved answers and judgement areas for mock_review. Lists the questions still to ask. Ask the developer those questions in plain words, save the answers with answer_questions, then run this again. Use this when the developer asks if the app is ready, or wants a complete check rather than only code. Without a Ship Pass or Pro it shows only how many areas are clear and how many need fixing.",
    inputSchema: { project_path: z.string().optional() },
  },
  async ({ project_path }) => {
    try {
      const root = resolveRoot(project_path);
      const res = scan(root, { remember: false });
      const no = unsupported(res.project.framework);
      if (no) return text(`No readiness report: ${no}. PreflightPass works with Expo, React Native, Flutter and native iOS/Android apps.`);
      const listing = listingFor(res.project.root);
      const issues = listing ? checkListing(listing, res.project, res.profile) : null;
      const snap = readSnapshot(root);
      const d = snap ? derivedAnswers(snap, res.profile) : { answers: {}, why: {}, hints: {} };
      const synced = snap ? `${[snap.apple?.found && "App Store Connect", snap.google?.found && "Google Play Console"].filter(Boolean).join(" and ") || "the stores"} on ${String(snap.synced).slice(0, 10)}` : null;
      const st = await planFor(root);
      const out = formatReadiness(res, issues, { ...readAnswers(root), ...d.answers }, d.why, synced, d.hints, { full: st.full });
      return text(st.full ? out : `${out}\n\n${needsPass(st, "The full readiness report")}`);
    } catch (e) {
      return { ...text(`Readiness report failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "activate_pro",
  {
    title: "Activate a Ship Pass or Pro key",
    description:
      `Activate a PreflightPass licence key on this machine. A Ship Pass key (SHIP-...) unlocks the full readiness report, mock review, review packet, privacy form drafts and rejection replies for one app: the project in project_path, so run it in the right app. A Pro key unlocks them for every app and adds store sync. The key comes in the purchase email from Polar; plans: ${PASS_URL}. Only the key, a random install label and Polar's activation id are sent to Polar; no code, file names or app names. One key works on up to 3 machines. Never print the full key back to the user.`,
    inputSchema: {
      key: z.string().describe("The licence key from the purchase email."),
      project_path: z.string().optional().describe("The app a Ship Pass is for. Defaults to the current folder."),
    },
  },
  async ({ key, project_path }) => {
    try {
      const l = await activate(key, fetch, identify(resolveRoot(project_path)));
      if (l.status !== "active") return { ...text(`Key ${mask(l.key)} was not accepted: ${l.error || l.status}.`), isError: true };
      if (l.app) return text(`Ship Pass is active for ${l.app.label} on this machine (key ${mask(l.key)}). Unlocked for this app: full readiness_report, mock_review, review_packet, privacy_forms and reply drafts in explain_rejection. If the app's bundle ID or package name changes, activate the same key again.`);
      return text(`PreflightPass Pro is active on this machine (key ${mask(l.key)}). Every tool is unlocked for every app, including store sync. For sync: connect_stores, then sync_stores in your app's folder.`);
    } catch (e) {
      return { ...text(`Couldn't activate: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "pro_status",
  {
    title: "PreflightPass plan status",
    description: "Shows which PreflightPass plan this app and machine have (Free, Ship Pass or Pro), what each includes, and how to get or remove a key. Use when the developer asks about plans, pricing or their licence.",
    inputSchema: { project_path: z.string().optional() },
  },
  async ({ project_path }) => {
    const st = await planFor(resolveRoot(project_path));
    const lines = ["# PreflightPass plan"];
    const checked = (l) => `key ${mask(l.key)}, last checked with Polar on ${String(l.checked_at).slice(0, 10)}`;
    if (st.licensed) lines.push(`Pro is active on this machine (${checked(st.license)}).`);
    else if (st.passOk) lines.push(`Ship Pass is active for ${st.pass.app.label} (${checked(st.pass)}).`);
    else if (st.early) lines.push("Free, early user: you used PreflightPass before the paid plans, so the readiness report, mock review, review packet, privacy form drafts and rejection replies stay free on this machine.");
    else lines.push("Free plan.");
    for (const l of [st.license, st.pass]) if (l && l.status !== "active") lines.push(`The saved key ${mask(l.key)} isn't active: ${l.error || l.status}.`);
    if (st.launch) lines.push("Store sync is free for everyone until 31 January 2027 (launch offer).");
    lines.push("", `Free: all ${RULES.length} code checks with fixes, offline terminal scan, listing check, what a rejection means.`, `Ship Pass ($29 once, one app): full readiness report, mock review, review packet, privacy form drafts, rejection replies. ${PASS_URL}`, `Pro ($12 a month or $99 a year, every app): everything in the Ship Pass, plus read-only App Store Connect and Google Play sync and priority support. ${CHECKOUT_URL}`, "Activate either key with activate_pro. Move to another machine: deactivate_pro here first.");
    return text(lines.join("\n"));
  }
);

server.registerTool(
  "deactivate_pro",
  {
    title: "Remove a key from this machine",
    description: "Removes the PreflightPass Pro key from this machine, or this app's Ship Pass if there is no Pro key, and frees one of its 3 activations so it can be used on another machine. Only call when the developer asks.",
    inputSchema: { project_path: z.string().optional() },
  },
  async ({ project_path }) => {
    try { return text(await deactivate(fetch, identify(resolveRoot(project_path)))); }
    catch (e) { return { ...text(`Couldn't reach Polar to free this machine's slot (${e.message}). The key was not removed; try again later.`), isError: true }; }
  }
);

server.registerTool(
  "connect_stores",
  {
    title: "Connect App Store Connect and Google Play (read-only)",
    description:
      "Set up read-only access to the developer's own App Store Connect and Google Play Console with their API keys, so sync_stores can read the real store listing and console settings. Call with no arguments (or only `store`) to get the setup steps and current status, then walk the developer through them one step at a time in plain words, waiting for each step to be done. They can connect one store only. Then call with the key details the developer gives you. Only file paths and IDs are saved (in ~/.preflightpass/stores.json); the key files stay where they are. Never ask for or accept an account password, and never print the contents of a key file.",
    inputSchema: {
      store: z.enum(["apple", "google", "both"]).optional().describe("Which store's setup steps to show when no keys are given"),
      apple: z.object({ key_id: z.string(), key_path: z.string().describe("Path to the .p8 file"), issuer_id: z.string().optional().describe("Issuer ID for team keys; leave out for individual keys") }).optional(),
      google: z.object({ service_account_path: z.string().describe("Path to the service account JSON key file") }).optional(),
    },
  },
  async ({ store, apple, google }) => {
    const cfg = readConfig();
    if (!apple && !google) {
      const status = `Current: App Store Connect ${cfg.apple ? `connected (key ${cfg.apple.key_id})` : "not connected"} · Google Play ${cfg.google ? `connected (${cfg.google.email || "service account"})` : "not connected"}.`;
      return text(setupGuide(store === "both" ? undefined : store) + "\n\n" + status);
    }
    const lines = ["# Store connections"];
    const insideProject = (p) => !path.resolve(p).startsWith(CONFIG_DIR) && fs.existsSync(path.join(path.dirname(path.resolve(p)), "package.json"));
    if (apple) {
      try {
        const kp = path.resolve(apple.key_path.replace(/^~/, process.env.HOME || ""));
        if (!fs.existsSync(kp)) throw new Error(`no file at ${kp}`);
        const c = { ...apple, key_path: kp };
        await testApple(c);
        cfg.apple = c; lines.push(`- App Store Connect: connected with key ${apple.key_id}.`);
        if (insideProject(kp)) lines.push("  Warning: the .p8 file is inside a project folder. Move it out (for example to ~/.preflightpass/) so it can't be committed.");
      } catch (e) { lines.push(`- App Store Connect: not connected: ${e.message}`, `  ${explainStoreError("apple", e.message)}`); }
    }
    if (google) {
      try {
        const sp = path.resolve(google.service_account_path.replace(/^~/, process.env.HOME || ""));
        if (!fs.existsSync(sp)) throw new Error(`no file at ${sp}`);
        const { email } = await googleToken({ service_account_path: sp });
        cfg.google = { service_account_path: sp, email }; lines.push(`- Google Play: connected as ${email}. Make sure this email has View app information access in Play Console.`);
        if (insideProject(sp)) lines.push("  Warning: the JSON key is inside a project folder. Move it out so it can't be committed.");
      } catch (e) { lines.push(`- Google Play: not connected: ${e.message}`, `  ${explainStoreError("google", e.message)}`); }
    }
    writeConfig(cfg);
    lines.push("", "Next: run sync_stores in the app's folder.");
    return text(lines.join("\n"));
  }
);

server.registerTool(
  "sync_stores",
  {
    title: "Read the store listing and console settings",
    description:
      "Reads this app's real App Store Connect and Google Play Console data with the keys from connect_stores: listing text (name, subtitle, description, keywords; Play title and descriptions), support and privacy URLs, age rating and category set, App Review Information (whether a demo account and notes are filled; never the password), in-app purchase states, Play contact details and release tracks. Saves it to .preflight/store-snapshot.json so check_listing and readiness_report use it and stop asking console questions. Read-only: nothing is changed in either console.",
    inputSchema: { project_path: z.string().optional() },
  },
  async ({ project_path }) => {
    const root = writableRoot(project_path);
    const st = await planStatus();
    if (!st.pro) return text(needsPro(st));
    const cfg = readConfig();
    if (!cfg.apple && !cfg.google) return text("No stores connected yet. Run connect_stores first (with no arguments it shows the setup steps).");
    try {
      const p = loadProject(root); const pr = detectProfile(p);
      const ids = appIds(p);
      const snap = { synced: new Date().toISOString() };
      if (cfg.apple && pr.ios) {
        if (!ids.bundleId) snap.apple = { error: "no bundle identifier found in app.json or Info.plist" };
        else try { snap.apple = await fetchApple(cfg.apple, ids.bundleId); } catch (e) { snap.apple = { error: e.message }; }
      }
      if (cfg.google && pr.android) {
        if (!ids.pkg) snap.google = { error: "no Android package found in app.json or build.gradle" };
        else try { snap.google = await fetchGoogle(cfg.google, ids.pkg); } catch (e) { snap.google = { error: e.message }; }
      }
      writeSnapshot(root, snap);
      return text(formatSync(snap) + proNote(st));
    } catch (e) {
      return { ...text(`Sync failed: ${e.message}`), isError: true };
    }
  }
);

const [command, ...rest] = process.argv.slice(2);
const cli = command === "connect" && !rest.some((a) => a === "--help" || a === "-h")
  ? { code: await (await import("./connect.js")).runConnect(rest) }
  : runCli(process.argv.slice(2), VERSION);
if (cli) {
  if (cli.out) console.log(cli.out);
  if (cli.err) console.error(cli.err);
  process.exitCode = cli.code; // not process.exit(): a long report must finish printing when piped
} else {
  // Someone typed the bare command: say what this is instead of appearing to hang. stdout stays MCP-only.
  if (process.stdin.isTTY) console.error('PreflightPass MCP server is running and waiting for an AI agent. To scan from the terminal instead, press Ctrl+C and run: npx preflight-dev-mcp scan');
  await server.connect(new StdioServerTransport());
}

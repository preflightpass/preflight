// PreflightPass licence keys: Pro (every app, store sync) and Ship Pass (one app, paid once), sold through Polar (polar.sh).
// The only network calls here go to Polar's public licence-key endpoints, and only the key,
// this install's activation id and a random install label are sent. No code, no file names.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CONFIG_DIR, appIds } from "./stores.js";
import { RULES } from "./rules.js";
import { fingerprint } from "./machine.js";

export const POLAR_ORG_ID = "125851b8-801c-4288-b627-e32c1286720d";
export const CHECKOUT_URL = "https://buy.polar.sh/polar_cl_AhTthLfqq1TK6mmllBHGz43rrFLKlqhFTOLIC0oF9hE";
export const PASS_URL = "https://preflightpass.dev/#pricing";
// Set this prefix on the Ship Pass licence key benefit in Polar. Polar validates every key, so the prefix only says which plan it is.
export const PASS_PREFIX = "SHIP";
// Versions before 0.7.0 called the readiness report, mock review, review packet and rejection replies "free forever".
// Anyone who used PreflightPass before this date keeps them free. SET TO THE DAY 0.7.0 IS PUBLISHED.
export const PLANS_FROM = "2026-12-19";
// Store sync is free for everyone until this date, so people can try Pro before it costs anything.
export const LAUNCH_FREE_UNTIL = "2027-02-01";
const LAUNCH_LABEL = "31 January 2027";
const API = "https://api.polar.sh/v1/customer-portal/license-keys";
const FILE = path.join(CONFIG_DIR, "license.json");
const PASSES_FILE = path.join(CONFIG_DIR, "passes.json");
const EARLY_FILE = path.join(CONFIG_DIR, "early-user.json");
const RULE_COUNT = RULES.length;
const RECHECK_DAYS = 7;     // check with Polar at most once a week
const OFFLINE_GRACE_DAYS = 14; // keep working offline this long after the last good check

const now = () => new Date();
const days = (ms) => ms / 86400000;

export function readLicense() { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return null; } }
function writeLicense(l) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(FILE, JSON.stringify(l, null, 2), { mode: 0o600 });
}
export function clearLicense() { try { fs.unlinkSync(FILE); } catch {} }

const isPass = (key) => key.toUpperCase().startsWith(PASS_PREFIX + "-") || key.toUpperCase().startsWith(PASS_PREFIX + "_");
export function readPasses() { try { const a = JSON.parse(fs.readFileSync(PASSES_FILE, "utf8")); return Array.isArray(a) ? a : []; } catch { return []; } }
function writePasses(list) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(PASSES_FILE, JSON.stringify(list, null, 2), { mode: 0o600 });
}
const savePass = (p) => writePasses([...readPasses().filter((x) => x.key !== p.key), p]);
const findPass = (app) => readPasses().find((p) => app?.ids?.some((id) => p.app?.ids?.includes(id))) || null;

// Which app a project is: its store IDs, or its package name while it has none.
export function appIdentity(project) {
  const { bundleId, pkg } = appIds(project);
  const ids = [bundleId && `ios:${bundleId}`, pkg && `android:${pkg}`].filter(Boolean);
  const name = project.pkg?.name;
  if (!ids.length && name) ids.push(`name:${name}`);
  return { ids, label: bundleId || pkg || name || "this app" };
}

// Used PreflightPass before the paid plans? A .preflight folder older than PLANS_FROM proves it; then it's remembered for this machine.
export function isEarlyUser(root) {
  if (fs.existsSync(EARLY_FILE)) return true;
  if (!root) return false;
  try {
    const st = fs.statSync(path.join(root, ".preflight"));
    const born = st.birthtimeMs || st.ctimeMs;
    if (born >= new Date(PLANS_FROM + "T00:00:00Z").getTime()) return false;
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(EARLY_FILE, JSON.stringify({ since: new Date(born).toISOString() }, null, 2), { mode: 0o600 });
    return true;
  } catch { return false; }
}

export function launchFree(d = now()) { return d < new Date(LAUNCH_FREE_UNTIL + "T00:00:00Z"); }
export const mask = (k = "") => (k.length > 10 ? `${k.slice(0, 4)}…${k.slice(-4)}` : "****");

async function post(url, body, fetchImpl) {
  const r = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  let data = null; try { data = await r.json(); } catch {}
  return { ok: r.ok, status: r.status, data };
}

function polarError(status, data) {
  const detail = typeof data?.detail === "string" ? data.detail : Array.isArray(data?.detail) ? data.detail.map((d) => d.msg).join("; ") : "";
  if (status === 404) return "Polar doesn't know this key. Check you copied the whole key from the purchase email.";
  if (status === 403 && /limit/i.test(detail)) return "This key is already active on 3 machines, the most one key allows. Deactivate it on a machine you no longer use (deactivate_pro there), or contact support@preflightpass.dev.";
  if (status === 403) return "Polar refused this key: it may be revoked because the subscription ended or the purchase was refunded.";
  if (status === 422) return `Polar couldn't read the request${detail ? `: ${detail}` : ""}.`;
  return `Polar answered ${status}${detail ? `: ${detail}` : ""}.`;
}

// app is { ids, label } for the project a Ship Pass should be used on; Pro keys ignore it.
export async function activate(key, fetchImpl = fetch, app = null) {
  key = String(key || "").trim();
  if (!key) throw new Error("Paste the licence key from your purchase email.");
  if (POLAR_ORG_ID.startsWith("__")) throw new Error("This build has no Polar organisation set.");
  const pass = isPass(key);
  if (pass && !app?.ids?.length) throw new Error("A Ship Pass belongs to one app. Run this in your app's folder, or pass project_path, so it knows which one. Nothing was activated.");
  const save = (v) => { if (pass) { v.app = app; savePass(v); } else writeLicense(v); return v; };
  // The same key again on this machine (say, after the app's ID changed) reuses its activation.
  const had = pass ? readPasses().find((p) => p.key === key) : [readLicense()].find((l) => l?.key === key);
  if (had && !elsewhere(had)) {
    const v = await validateRemote(stamp(had), fetchImpl);
    if (v.status === "active") return save(v);
  }
  const label = `install-${crypto.randomBytes(4).toString("hex")}`;
  const a = await post(`${API}/activate`, { key, organization_id: POLAR_ORG_ID, label }, fetchImpl);
  if (!a.ok) throw new Error(polarError(a.status, a.data));
  return save(await validateRemote(stamp({ key, activation_id: a.data?.id, label, activated_at: now().toISOString() }), fetchImpl));
}

// A saved key belongs to the machine it was activated on. Keys saved before 0.7.1 are stamped the first time they're used.
const stamp = (lic) => (lic.machine ? lic : { ...lic, machine: fingerprint(lic.activation_id) || undefined });
function elsewhere(lic) {
  const here = fingerprint(lic.activation_id);
  return !!lic.machine && !!here && lic.machine !== here;
}

async function validateRemote(lic, fetchImpl = fetch) {
  const body = { key: lic.key, organization_id: POLAR_ORG_ID };
  if (lic.activation_id) body.activation_id = lic.activation_id;
  const r = await post(`${API}/validate`, body, fetchImpl);
  if (!r.ok) return { ...lic, status: "invalid", error: polarError(r.status, r.data), checked_at: now().toISOString() };
  const d = r.data || {};
  const expired = d.expires_at && new Date(d.expires_at) < now();
  return { ...lic, status: d.status === "granted" && !expired ? "active" : (expired ? "expired" : d.status || "invalid"), expires_at: d.expires_at || null, checked_at: now().toISOString(), last_ok: d.status === "granted" && !expired ? now().toISOString() : lic.last_ok };
}

async function release(lic, fetchImpl) {
  if (!lic.activation_id) return null;
  const r = await post(`${API}/deactivate`, { key: lic.key, organization_id: POLAR_ORG_ID, activation_id: lic.activation_id }, fetchImpl);
  return !r.ok && r.status !== 404 ? `Couldn't reach Polar to free this machine's slot (${polarError(r.status, r.data)}). The key was not removed; try again later.` : null;
}

// Removes the Pro key; with none saved, removes the Ship Pass for this app.
export async function deactivate(fetchImpl = fetch, app = null) {
  const lic = readLicense();
  const pass = lic ? null : findPass(app);
  if (!lic && !pass) return "No PreflightPass key is saved for this app or machine.";
  const remove = () => { if (lic) clearLicense(); else writePasses(readPasses().filter((p) => p.key !== pass.key)); };
  // A copied file: its activation belongs to the other machine, so leave that one working.
  if (elsewhere(lic || pass)) { remove(); return `Removed key ${mask((lic || pass).key)} from this machine. It was activated on another machine, where it keeps working.`; }
  const problem = await release(lic || pass, fetchImpl);
  if (problem) return problem;
  remove();
  return `Removed key ${mask((lic || pass).key)} from this machine and freed one of its 3 activations.`;
}

// Rechecks with Polar at most once a week; works offline for two weeks after a good check.
async function refresh(lic, save, fetchImpl) {
  if (lic && elsewhere(lic)) return { lic: { ...lic, status: "other-machine", error: "it was activated on another machine. Run activate_pro with the key from your purchase email to use it here" }, good: false };
  if (lic && !lic.machine) { lic = stamp(lic); if (lic.machine) save(lic); }
  if (lic && (!lic.checked_at || days(now() - new Date(lic.checked_at)) >= RECHECK_DAYS)) {
    try { lic = await validateRemote(lic, fetchImpl); save(lic); }
    catch { /* offline: fall back to the last good check */ }
  }
  // status only changes when Polar answers; offline, the last answer stands for RECHECK_DAYS + OFFLINE_GRACE_DAYS.
  const good = !!lic && lic.status === "active" && !!lic.last_ok && days(now() - new Date(lic.last_ok)) < RECHECK_DAYS + OFFLINE_GRACE_DAYS;
  return { lic, good };
}

// What this machine has paid for. pro: store sync. full: the Ship Pass tools, for the given app.
export async function planStatus({ app = null, root = null } = {}, fetchImpl = fetch) {
  const { lic, good: licensed } = await refresh(readLicense(), writeLicense, fetchImpl);
  const { lic: pass, good: passOk } = licensed ? { lic: findPass(app), good: false } : await refresh(findPass(app), savePass, fetchImpl);
  const early = isEarlyUser(root);
  return { pro: licensed || launchFree(), licensed, launch: launchFree() && !licensed, license: lic, pass, passOk, early, full: licensed || passOk || early };
}

export function proNote(st) {
  if (st.licensed) return "";
  if (st.launch) return `\n\nStore sync is free during launch, until ${LAUNCH_LABEL}. After that it's part of PreflightPass Pro: ${CHECKOUT_URL}`;
  return "";
}

const keyProblem = (lic) => (lic && lic.status !== "active" ? `\n\nThe saved key ${mask(lic.key)} isn't active: ${lic.error || lic.status}` : "");

export function needsPro(st) {
  return `Store sync is part of PreflightPass Pro ($12 a month or $99 a year). The code checks and listing check stay free.\n\nGet Pro: ${CHECKOUT_URL}\nThen run activate_pro with the key from your purchase email.${keyProblem(st.license)}`;
}

// what: the tool in plain words, e.g. "The review packet".
export function needsPass(st, what) {
  return `${what} comes with a Ship Pass ($29 once, for one app) or PreflightPass Pro ($12 a month or $99 a year, for every app).\n\nShip Pass: ${PASS_URL}\nPro: ${CHECKOUT_URL}\nThen run activate_pro in the app's folder with the key from the purchase email.\n\nFree without a key: scan_project (all ${RULE_COUNT} checks with fixes), verify_fix, check_listing, and what a rejection means (explain_rejection).${keyProblem(st.pass || st.license)}`;
}

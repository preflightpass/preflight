// PreflightPass Pro licence keys, sold through Polar (polar.sh).
// The only network calls here go to Polar's public licence-key endpoints, and only the key,
// this install's activation id and a random install label are sent. No code, no file names.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CONFIG_DIR } from "./stores.js";

export const POLAR_ORG_ID = "125851b8-801c-4288-b627-e32c1286720d";
export const CHECKOUT_URL = "https://buy.polar.sh/polar_cl_AhTthLfqq1TK6mmllBHGz43rrFLKlqhFTOLIC0oF9hE";
// Store sync is free for everyone until this date, so people can try Pro before it costs anything.
export const LAUNCH_FREE_UNTIL = "2027-02-01";
const LAUNCH_LABEL = "31 January 2027";
const API = "https://api.polar.sh/v1/customer-portal/license-keys";
const FILE = path.join(CONFIG_DIR, "license.json");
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
  if (status === 403) return "Polar refused this key: it may be revoked because the subscription ended.";
  if (status === 422) return `Polar couldn't read the request${detail ? `: ${detail}` : ""}.`;
  return `Polar answered ${status}${detail ? `: ${detail}` : ""}.`;
}

export async function activate(key, fetchImpl = fetch) {
  key = String(key || "").trim();
  if (!key) throw new Error("Paste the licence key from your purchase email.");
  if (POLAR_ORG_ID.startsWith("__")) throw new Error("This build has no Polar organisation set.");
  const label = `install-${crypto.randomBytes(4).toString("hex")}`;
  const a = await post(`${API}/activate`, { key, organization_id: POLAR_ORG_ID, label }, fetchImpl);
  if (!a.ok) throw new Error(polarError(a.status, a.data));
  const lic = { key, activation_id: a.data?.id, label, activated_at: now().toISOString() };
  const v = await validateRemote(lic, fetchImpl);
  writeLicense(v);
  return v;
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

export async function deactivate(fetchImpl = fetch) {
  const lic = readLicense();
  if (!lic) return "No Pro key is saved on this machine.";
  if (lic.activation_id) {
    const r = await post(`${API}/deactivate`, { key: lic.key, organization_id: POLAR_ORG_ID, activation_id: lic.activation_id }, fetchImpl);
    if (!r.ok && r.status !== 404) return `Couldn't reach Polar to free this machine's slot (${polarError(r.status, r.data)}). The key was not removed; try again later.`;
  }
  clearLicense();
  return `Removed key ${mask(lic.key)} from this machine and freed one of its 3 activations.`;
}

// Is Pro on? Rechecks with Polar at most once a week; works offline for two weeks after a good check.
export async function proStatus(fetchImpl = fetch) {
  let lic = readLicense();
  if (lic && (!lic.checked_at || days(now() - new Date(lic.checked_at)) >= RECHECK_DAYS)) {
    try { lic = await validateRemote(lic, fetchImpl); writeLicense(lic); }
    catch { /* offline: fall back to the last good check */ }
  }
  // status only changes when Polar answers; offline, the last answer stands for RECHECK_DAYS + OFFLINE_GRACE_DAYS.
  const licensed = !!lic && lic.status === "active" && !!lic.last_ok && days(now() - new Date(lic.last_ok)) < RECHECK_DAYS + OFFLINE_GRACE_DAYS;
  return { pro: licensed || launchFree(), licensed, launch: launchFree() && !licensed, license: lic };
}

export function proNote(st) {
  if (st.licensed) return "";
  if (st.launch) return `\n\nStore sync is free during launch, until ${LAUNCH_LABEL}. After that it's part of PreflightPass Pro: ${CHECKOUT_URL}`;
  return "";
}

export function needsPro(st) {
  const why = st.license?.error ? `\n\n${st.license.error}` : "";
  return `Store sync is part of PreflightPass Pro ($12 a month or $99 a year). The code checks, readiness report, mock review and review packet stay free.\n\nGet Pro: ${CHECKOUT_URL}\nThen run activate_pro with the key from your purchase email.${why}`;
}

// Read-only connections to App Store Connect and Google Play Console, using the developer's own
// API keys. Keys stay on this machine: the config only stores the PATH to each key file.
// These calls go straight to Apple and Google and only when the developer runs sync_stores;
// scans themselves stay offline.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensurePreflightDir } from "./util.js";
import crypto from "node:crypto";

export const CONFIG_DIR = path.join(os.homedir(), ".preflightpass");
const CONFIG_FILE = path.join(CONFIG_DIR, "stores.json");
const ASC = "https://api.appstoreconnect.apple.com";
const PLAY = "https://androidpublisher.googleapis.com/androidpublisher/v3";

export function readConfig() { try { return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")); } catch { return {}; } }
export function writeConfig(cfg) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

const b64u = (b) => Buffer.from(b).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

// ---------- Apple: ES256 JWT, valid 20 minutes ----------
export function appleToken({ issuer_id, key_id, key_path }) {
  const key = fs.readFileSync(key_path, "utf8");
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", kid: key_id, typ: "JWT" };
  // Team keys carry the issuer ID; individual keys use sub: "user" instead.
  const claims = issuer_id ? { iss: issuer_id, iat: now, exp: now + 1100, aud: "appstoreconnect-v1" } : { sub: "user", iat: now, exp: now + 1100, aud: "appstoreconnect-v1" };
  const body = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(claims))}`;
  const sig = crypto.sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" });
  return `${body}.${b64u(sig)}`;
}

// ---------- Google: service account → OAuth access token ----------
export async function googleToken({ service_account_path }, fetchImpl = fetch) {
  const sa = JSON.parse(fs.readFileSync(service_account_path, "utf8"));
  const now = Math.floor(Date.now() / 1000);
  const aud = sa.token_uri || "https://oauth2.googleapis.com/token";
  const body = `${b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64u(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud, iat: now, exp: now + 3600 }))}`;
  const jwt = `${body}.${b64u(crypto.sign("sha256", Buffer.from(body), sa.private_key))}`;
  const r = await fetchImpl(aud, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${jwt}` });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error(`Google sign-in failed: ${j.error_description || j.error || r.status}`);
  return { token: j.access_token, email: sa.client_email };
}

// ---------- identifiers from the project ----------
export function appIds(p) {
  const cfg = p.appConfigText || "";
  const pick = (re) => (cfg.match(re) || [])[1] || null;
  let bundleId = p.expo?.ios?.bundleIdentifier || pick(/bundleIdentifier["']?\s*:\s*["'`]([\w.-]+)["'`]/);
  let pkg = p.expo?.android?.package || pick(/["']?package["']?\s*:\s*["'`]([\w.]+)["'`]/);
  if (!pkg) for (const g of p.gradle || []) { const m = g.text.match(/applicationId\s*=?\s*["']([\w.]+)["']/); if (m) { pkg = m[1]; break; } }
  if (!bundleId && p.infoPlist?.text) { const m = p.infoPlist.text.match(/<key>CFBundleIdentifier<\/key>\s*<string>([^<$]+)<\/string>/); if (m) bundleId = m[1]; }
  return { bundleId, pkg };
}

// ---------- App Store Connect ----------
const EDITABLE = ["PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY", "WAITING_FOR_REVIEW", "IN_REVIEW", "READY_FOR_REVIEW"];

export async function fetchApple(cfg, bundleId, fetchImpl = fetch) {
  const token = appleToken(cfg);
  const get = async (p) => {
    const r = await fetchImpl(ASC + p, { headers: { authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`App Store Connect ${r.status}: ${j.errors?.[0]?.detail || j.errors?.[0]?.title || "request failed"} (${p.split("?")[0]})`);
    return j;
  };
  const soft = async (p) => { try { return await get(p); } catch { return null; } };
  const apps = await get(`/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}&limit=1`);
  const app = apps.data?.[0];
  if (!app) return { found: false, bundleId };
  const out = { found: true, fetched: new Date().toISOString(), app: { id: app.id, name: app.attributes?.name, bundleId } };

  const versions = (await get(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=20`)).data || [];
  const stateOf = (v) => v.attributes?.appVersionState || v.attributes?.appStoreState;
  const version = versions.find((v) => EDITABLE.includes(stateOf(v))) || versions[0];
  if (version) {
    out.version = { id: version.id, string: version.attributes?.versionString, state: stateOf(version) };
    const locs = (await get(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data || [];
    const loc = (locs.find((l) => l.attributes?.locale === "en-US") || locs[0])?.attributes || {};
    out.listing = { locale: loc.locale, description: loc.description || "", keywords: loc.keywords || "", promo: loc.promotionalText || "", whatsNew: loc.whatsNew || "", supportUrl: loc.supportUrl || "", marketingUrl: loc.marketingUrl || "" };
    const rd = (await soft(`/v1/appStoreVersions/${version.id}/appStoreReviewDetail`))?.data?.attributes;
    // The demo password is never read into the report.
    out.review = rd ? { demoRequired: !!rd.demoAccountRequired, demoAccountSet: !!rd.demoAccountName, notesLength: (rd.notes || "").length, contactSet: !!(rd.contactEmail && rd.contactPhone) } : null;
  }

  const infos = (await get(`/v1/apps/${app.id}/appInfos?limit=10`)).data || [];
  const info = infos.find((i) => EDITABLE.includes(i.attributes?.state || i.attributes?.appStoreState)) || infos[0];
  if (info) {
    const il = (await get(`/v1/appInfos/${info.id}/appInfoLocalizations?limit=50`)).data || [];
    const l = (il.find((x) => x.attributes?.locale === "en-US") || il[0])?.attributes || {};
    out.listing = { ...(out.listing || {}), name: l.name || "", subtitle: l.subtitle || "", privacyUrl: l.privacyPolicyUrl || "" };
    const cat = await soft(`/v1/appInfos/${info.id}/primaryCategory`);
    out.categorySet = !!cat?.data;
    const age = (await soft(`/v1/appInfos/${info.id}/ageRatingDeclaration`))?.data?.attributes;
    out.ageRatingSet = !!age && Object.values(age).some((v) => v !== null && v !== undefined);
  }

  const iap = (await soft(`/v1/apps/${app.id}/inAppPurchasesV2?limit=100`))?.data || [];
  const groups = await soft(`/v1/apps/${app.id}/subscriptionGroups?include=subscriptions&limit=50`);
  const subs = (groups?.included || []).filter((x) => x.type === "subscriptions");
  out.products = [...iap, ...subs].map((x) => ({ productId: x.attributes?.productId, name: x.attributes?.name, state: x.attributes?.state, type: x.type === "subscriptions" ? "subscription" : (x.attributes?.inAppPurchaseType || "iap") }));
  return out;
}

// ---------- Google Play ----------
export async function fetchGoogle(cfg, pkg, fetchImpl = fetch) {
  const { token } = await googleToken(cfg, fetchImpl);
  const call = async (method, p) => {
    const r = await fetchImpl(`${PLAY}/applications/${pkg}${p}`, { method, headers: { authorization: `Bearer ${token}` } });
    const j = method === "DELETE" ? {} : await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Google Play ${r.status}: ${j.error?.message || "request failed"} (${p || "/"})`);
    return j;
  };
  // A temporary edit is the only way to read the listing; it's deleted straight away and never committed.
  let edit;
  try { edit = await call("POST", "/edits"); } catch (e) {
    if (/404/.test(e.message)) return { found: false, pkg };
    throw e;
  }
  const out = { found: true, fetched: new Date().toISOString(), pkg };
  try {
    const listings = (await call("GET", `/edits/${edit.id}/listings`)).listings || [];
    const l = listings.find((x) => x.language === "en-US") || listings[0] || {};
    out.listing = { language: l.language, name: l.title || "", short: l.shortDescription || "", description: l.fullDescription || "" };
    const det = await call("GET", `/edits/${edit.id}/details`);
    out.details = { contactEmail: det.contactEmail || "", contactWebsite: det.contactWebsite || "", defaultLanguage: det.defaultLanguage };
    const tracks = (await call("GET", `/edits/${edit.id}/tracks`)).tracks || [];
    out.tracks = tracks.map((t) => ({ track: t.track, releases: (t.releases || []).map((r) => ({ status: r.status, name: r.name, versionCodes: r.versionCodes })) }));
  } finally {
    try { await call("DELETE", `/edits/${edit.id}`); } catch {}
  }
  return out;
}

// ---------- snapshot per app ----------
const snapFile = (root) => path.join(root, ".preflight", "store-snapshot.json");
export function readSnapshot(root) { try { return JSON.parse(fs.readFileSync(snapFile(root), "utf8")); } catch { return null; } }
export function writeSnapshot(root, snap) {
  ensurePreflightDir(path.dirname(snapFile(root)));
  fs.writeFileSync(snapFile(root), JSON.stringify(snap, null, 2));
}

// Turns console facts into answers for the readiness questions, so the developer isn't asked.
const GOOD_PRODUCT = ["READY_TO_SUBMIT", "WAITING_FOR_REVIEW", "IN_REVIEW", "APPROVED", "READY_FOR_SALE"];
export function derivedAnswers(snap, pr) {
  const a = {}; const why = {};
  const ap = snap?.apple; const gp = snap?.google;
  if (ap?.found) {
    const L = ap.listing || {};
    const missing = [!ap.ageRatingSet && "age rating", !ap.categorySet && "category", !L.supportUrl && "support URL", !L.privacyUrl && "privacy policy URL"].filter(Boolean);
    a.appleConsole = missing.length ? "no" : "yes";
    why.appleConsole = missing.length ? `App Store Connect is missing: ${missing.join(", ")}. App Privacy answers can't be read through Apple's API; check them by hand.` : "Age rating, category, support URL and privacy policy URL are set (App Privacy answers can't be read through the API; check by hand).";
    if (pr.auth && ap.review) {
      a.appleDemo = ap.review.demoRequired && ap.review.demoAccountSet ? "yes" : "no";
      why.appleDemo = a.appleDemo === "yes" ? "Demo account is filled in App Review Information." : "App Review Information has no demo account, but the app has sign-in.";
    }
    if (pr.iap) {
      const bad = (ap.products || []).filter((x) => !GOOD_PRODUCT.includes(x.state));
      a.appleIap = !ap.products?.length || bad.length ? "no" : "yes";
      why.appleIap = !ap.products?.length ? "No in-app purchases found in App Store Connect, but the app sells them." : bad.length ? `Products not ready: ${bad.map((x) => `${x.productId} (${x.state})`).join(", ")}.` : `All ${ap.products.length} products are ready or approved. Make sure new ones are attached to this version.`;
    }
    if (L.supportUrl) { a.support = "yes"; why.support = `Support URL set in App Store Connect: ${L.supportUrl}`; }
  }
  if (gp?.found) {
    const live = (gp.tracks || []).find((t) => t.track === "production" && t.releases.some((r) => r.status === "completed" || r.status === "inProgress"));
    if (live) { a.playTesting = "no"; why.playTesting = "The app already has a production release on Google Play."; }
    if (!gp.details?.contactEmail) { a.support = "no"; why.support = "Google Play has no contact email set."; }
  }
  return { answers: a, why };
}

export function setupGuide() {
  return [
    "# Connect PreflightPass to your stores (read-only)",
    "Keys stay on your computer. PreflightPass stores only the path to each key file in ~/.preflightpass/stores.json and talks directly to Apple and Google when you run sync_stores. Never put key files inside your app's project folder.",
    "",
    "## App Store Connect",
    "1. Open App Store Connect → Users and Access → Integrations → App Store Connect API.",
    "2. Create a Team key with the Developer role (read access is enough). Individual keys work too.",
    "3. Download the .p8 file (Apple lets you download it once) and save it somewhere safe, e.g. ~/.preflightpass/AuthKey_XXXX.p8.",
    "4. Note the Key ID and, for a team key, the Issuer ID shown on that page.",
    "",
    "## Google Play Console",
    "1. In Google Cloud Console, create a project (or use one), enable the Google Play Android Developer API, and create a service account. Create a JSON key for it and download it.",
    "2. In Play Console → Users and permissions → Invite new users, add the service account's email with access to your app and View app information only.",
    "3. Save the JSON file somewhere safe, e.g. ~/.preflightpass/play-service-account.json.",
    "",
    "Then call connect_stores with the key details (issuer_id, key_id, key_path for Apple; service_account_path for Google). It tests the connection and saves the paths.",
  ].join("\n");
}

export function formatSync(snap) {
  const L = ["# Store sync"];
  const ap = snap.apple, gp = snap.google;
  if (ap) {
    if (ap.error) L.push(`App Store Connect: couldn't read (${ap.error}).`);
    else if (!ap.found) L.push(`App Store Connect: no app with bundle ID ${ap.bundleId} on this account.`);
    else {
      L.push(`## App Store Connect: ${ap.app.name} (${ap.app.bundleId})`);
      if (ap.version) L.push(`Version ${ap.version.string}: ${ap.version.state}`);
      const l = ap.listing || {};
      L.push(`- Name: ${l.name || "—"} · Subtitle: ${l.subtitle || "—"}`);
      L.push(`- Keywords: ${l.keywords || "—"}`);
      L.push(`- Support URL: ${l.supportUrl || "MISSING"} · Privacy policy URL: ${l.privacyUrl || "MISSING"}`);
      L.push(`- Age rating: ${ap.ageRatingSet ? "set" : "NOT SET"} · Category: ${ap.categorySet ? "set" : "NOT SET"}`);
      if (ap.review) L.push(`- App Review Information: demo account ${ap.review.demoRequired ? (ap.review.demoAccountSet ? "filled" : "REQUIRED BUT EMPTY") : "not required"} · notes ${ap.review.notesLength ? `${ap.review.notesLength} characters` : "EMPTY"} · contact ${ap.review.contactSet ? "set" : "MISSING"}`);
      if (ap.products?.length) L.push(`- In-app purchases: ${ap.products.map((x) => `${x.productId} ${x.state}`).join(", ")}`);
    }
  }
  if (gp) {
    if (gp.error) L.push(`Google Play: couldn't read (${gp.error}).`);
    else if (!gp.found) L.push(`Google Play: no app with package ${gp.pkg} that this service account can see.`);
    else {
      L.push(`## Google Play: ${gp.pkg}`);
      const l = gp.listing || {};
      L.push(`- Title: ${l.name || "—"} · Short description: ${l.short || "—"}`);
      L.push(`- Contact email: ${gp.details?.contactEmail || "MISSING"} · Website: ${gp.details?.contactWebsite || "—"}`);
      (gp.tracks || []).forEach((t) => L.push(`- Track ${t.track}: ${t.releases.map((r) => `${r.name || r.versionCodes?.join(",")} ${r.status}`).join("; ") || "no releases"}`));
      L.push("- Data safety, content rating and target audience can't be read through Google's API; readiness_report still asks about them.");
    }
  }
  L.push("", "Saved to .preflight/store-snapshot.json. check_listing and readiness_report now use this listing and these settings.");
  return L.join("\n");
}

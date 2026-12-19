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

// One small read that proves Apple accepts the key.
export async function testApple(cfg, fetchImpl = fetch) {
  const r = await fetchImpl(`${ASC}/v1/apps?limit=1`, { headers: { authorization: `Bearer ${appleToken(cfg)}` } });
  if (!r.ok) throw new Error(`Apple answered ${r.status}. Check the key ID${cfg.issuer_id ? ", issuer ID" : ""} and that the key isn't revoked.`);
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
  const a = {}; const why = {}; const hints = {};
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
    else {
      // Closed testing runs on "alpha" or on a custom track (Play Console's "Closed testing" tracks get their own names).
      const closed = (gp.tracks || []).filter((t) => !["production", "beta", "internal"].includes(t.track) && t.releases.some((r) => r.status === "completed" || r.status === "inProgress"));
      if (closed.length) {
        const r = closed[0].releases.find((x) => x.status === "completed" || x.status === "inProgress");
        hints.playTesting = `Play Console shows a closed test on track "${closed[0].track}" (${r.name || `build ${r.versionCodes?.join(",")}`}, ${r.status === "completed" ? "fully rolled out" : "rolling out"}). Google's API doesn't share the account type or tester count: if this is a personal account made after 13 November 2023, check Play Console > Test and release > Closed testing for 12 testers opted in, and count 14 days from when the 12th joined.`;
      } else if ((gp.tracks || []).length) hints.playTesting = "No closed test with a release yet. New personal accounts need one with 12 testers for 14 days before production.";
    }
    if (!gp.details?.contactEmail) { a.support = "no"; why.support = "Google Play has no contact email set."; }
  }
  return { answers: a, why, hints };
}

export const GUIDE_URL = "https://preflightpass.dev/guides/connect-app-store-connect-and-google-play";

// Plain help for the errors people actually hit while setting up keys.
export function explainStoreError(store, msg = "") {
  const m = String(msg);
  if (store === "google") {
    if (/already in use by another Developer account/i.test(m)) return "This Google Cloud project is already used by a different Play developer account. Create the service account in a project that only this Play account uses.";
    if (/403|permission|forbidden|caller does not have/i.test(m)) return "The service account can't see this app yet. In Play Console > Users and permissions, check it was invited with access to this app (View app information). New service accounts can take up to 24 hours to start working; if it still fails after that, also tick View app information and download bulk reports (read-only) under Account permissions.";
    if (/Google sign-in failed|invalid_grant/i.test(m)) return "The key file was rejected. Make sure it's the JSON key you downloaded for this service account and that the key hasn't been deleted in Google Cloud.";
    if (/ENOENT|no such file/i.test(m)) return "The key file isn't at that path. Check the path, for example ~/.preflightpass/play-service-account.json.";
    if (/API has not been used|disabled|SERVICE_DISABLED/i.test(m)) return "Enable the Google Play Android Developer API in that Google Cloud project (APIs & Services > Library), wait a few minutes, then try again.";
  } else {
    if (/401|NOT_AUTHORIZED|authentication/i.test(m)) return "Apple rejected the key. Check the Key ID and, for a team key, the Issuer ID; leave issuer_id out only for an individual key. Revoked keys also fail here.";
    if (/403|FORBIDDEN/i.test(m)) return "The key works but its role can't read this. Use a key with the Developer role or higher.";
    if (/ENOENT|no such file/i.test(m)) return "The .p8 file isn't at that path. Check the path, for example ~/.preflightpass/AuthKey_ABC123.p8.";
  }
  return `Step-by-step guide with fixes: ${GUIDE_URL}`;
}

export function isConnected() { const c = readConfig(); return !!(c.apple || c.google); }

// One short line for scans and readiness while no store is connected.
export function connectHint() {
  return isConnected() ? "" : `Tip: connect your stores (read-only, keys stay on your computer) so readiness can read your listing, review notes, age rating and testing tracks instead of asking. Say "connect my Google Play" or "connect App Store Connect"; or run npx preflight-dev-mcp connect in a terminal. Guide: ${GUIDE_URL}`;
}

export function setupGuide(which) {
  const L = [
    "# Connect PreflightPass to your stores (read-only)",
    `Keys stay on your computer: PreflightPass saves only the path to each key file (in ~/.preflightpass/stores.json) and talks straight to Apple and Google when you sync. Never paste a key's contents into a chat, and never keep key files inside an app's project folder. Full guide: ${GUIDE_URL}`,
    "Easiest way: the developer runs `npx preflight-dev-mcp connect` (or `connect apple`, `connect google`) in their own terminal. It opens the right pages, files the key away safely and tests it. The steps below do the same by hand.",
    "You can connect just one store; the other keeps working from code and your answers.",
  ];
  if (which !== "apple") L.push("",
    "## Google Play (about 10 minutes)",
    "1. Google Cloud Console (console.cloud.google.com): pick any project you own. An existing project is fine; you don't need a new one.",
    "2. APIs & Services > Library: enable **Google Play Android Developer API**.",
    "3. IAM & Admin > Service Accounts > Create service account. Name it preflightpass-readonly and skip the optional role steps. Don't reuse a service account you use for uploading builds: that one can publish.",
    "4. Open the new service account > Keys > Add key > Create new key > JSON. A file downloads.",
    "   - If Google says key creation is disabled, an organization policy blocks keys (common for Workspace accounts made after May 2024). Use a project under your personal Google account, or ask your Workspace admin to allow keys for that one project.",
    "5. Play Console > Users and permissions > Invite new users: paste the service account's email (ends in iam.gserviceaccount.com). Under App permissions add your app with **View app information (read-only)** only. Send the invite.",
    "6. Move the key: mkdir -p ~/.preflightpass && mv ~/Downloads/<file>.json ~/.preflightpass/play-service-account.json && chmod 600 ~/.preflightpass/play-service-account.json",
    "7. Call connect_stores with google.service_account_path = ~/.preflightpass/play-service-account.json. If it says there's no access yet, wait: new service accounts can take up to 24 hours.");
  if (which !== "google") L.push("",
    "## App Store Connect (about 5 minutes)",
    "1. App Store Connect > Users and Access > Integrations > App Store Connect API. The first time, the Account Holder has to click Request Access.",
    "2. Team Keys > Generate API Key: any name, access **Developer**. (An individual key from your own user profile also works.) Apple has no read-only key: this one can also upload builds and a team key covers every app, so keep it private. PreflightPass only reads with it.",
    "3. Download the .p8 file. Apple lets you download it only once.",
    "4. Note the **Key ID** (in the keys list) and the **Issuer ID** (above the list; individual keys don't have one).",
    "5. Move it: mkdir -p ~/.preflightpass && mv ~/Downloads/AuthKey_*.p8 ~/.preflightpass/ && chmod 600 ~/.preflightpass/AuthKey_*.p8",
    "6. Call connect_stores with apple.key_id, apple.issuer_id (team keys only) and apple.key_path.");
  L.push("", "Then run sync_stores, then readiness_report: answers that come from your store consoles are filled in for you.");
  return L.join("\n");
}

export function formatSync(snap) {
  const L = ["# Store sync"];
  const ap = snap.apple, gp = snap.google;
  if (ap) {
    if (ap.error) L.push(`App Store Connect: couldn't read (${ap.error}). ${explainStoreError("apple", ap.error)}`);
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
    if (gp.error) L.push(`Google Play: couldn't read (${gp.error}). ${explainStoreError("google", gp.error)}`);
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

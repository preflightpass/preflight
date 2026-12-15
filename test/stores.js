// Unit test for the store connections with a fake Apple and Google API (no network).
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fetchApple, fetchGoogle, derivedAnswers, formatSync } from "../src/stores.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pp-"));
const ec = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
fs.writeFileSync(path.join(dir, "AuthKey.p8"), ec.privateKey.export({ type: "pkcs8", format: "pem" }));
const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
fs.writeFileSync(path.join(dir, "sa.json"), JSON.stringify({ client_email: "pp@test.iam.gserviceaccount.com", private_key: rsa.privateKey.export({ type: "pkcs8", format: "pem" }), token_uri: "https://oauth2.googleapis.com/token" }));

const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
const routes = [
  [/\/v1\/apps\?filter/, () => json({ data: [{ id: "A1", attributes: { name: "SnapFit" } }] })],
  [/appStoreVersions\?filter/, () => json({ data: [{ id: "V2", attributes: { versionString: "1.1", appVersionState: "PREPARE_FOR_SUBMISSION" } }, { id: "V1", attributes: { versionString: "1.0", appVersionState: "READY_FOR_DISTRIBUTION" } }] })],
  [/V2\/appStoreVersionLocalizations/, () => json({ data: [{ attributes: { locale: "en-US", description: "Plans outfits. Works on Android too.", keywords: "outfit,chatgpt", supportUrl: "" } }] })],
  [/V2\/appStoreReviewDetail/, () => json({ data: { attributes: { demoAccountRequired: true, demoAccountName: "", demoAccountPassword: "secret", notes: "" } } })],
  [/A1\/appInfos/, () => json({ data: [{ id: "I1", attributes: { state: "PREPARE_FOR_SUBMISSION" } }] })],
  [/I1\/appInfoLocalizations/, () => json({ data: [{ attributes: { locale: "en-US", name: "SnapFit - Best AI Outfit App", subtitle: "Style", privacyPolicyUrl: "https://snapfit.app/privacy" } }] })],
  [/I1\/primaryCategory/, () => json({ data: { id: "LIFESTYLE" } })],
  [/I1\/ageRatingDeclaration/, () => json({ data: { attributes: { violenceCartoonOrFantasy: null } } })],
  [/inAppPurchasesV2/, () => json({ data: [{ attributes: { productId: "pro_week", state: "MISSING_METADATA" } }] })],
  [/subscriptionGroups/, () => json({ data: [], included: [] })],
  [/oauth2/, () => json({ access_token: "tok" })],
  [/\/edits$/, () => json({ id: "E1" })],
  [/E1\/listings/, () => json({ listings: [{ language: "en-US", title: "SnapFit #1 FREE", shortDescription: "Best outfit app", fullDescription: "Outfits." }] })],
  [/E1\/details/, () => json({ contactEmail: "" })],
  [/E1\/tracks/, () => json({ tracks: [{ track: "internal", releases: [{ status: "completed", versionCodes: ["3"] }] }] })],
  [/E1$/, () => json({})],
];
const calls = [];
const fakeFetch = async (url, opts = {}) => {
  calls.push(`${opts.method || "GET"} ${url}`);
  if (/api\.appstoreconnect/.test(url)) {
    const [h, c] = opts.headers.authorization.slice(7).split(".").slice(0, 2).map((x) => JSON.parse(Buffer.from(x, "base64url").toString()));
    if (h.alg !== "ES256" || c.aud !== "appstoreconnect-v1") return json({ errors: [{ detail: "bad token" }] }, 401);
  }
  const r = routes.find(([re]) => re.test(url));
  return r ? r[1]() : json({}, 404);
};

const apple = await fetchApple({ key_id: "K1", issuer_id: "ISS", key_path: path.join(dir, "AuthKey.p8") }, "app.snapfit", fakeFetch);
const google = await fetchGoogle({ service_account_path: path.join(dir, "sa.json") }, "app.snapfit", fakeFetch);
const snap = { synced: new Date().toISOString(), apple, google };
const d = derivedAnswers(snap, { auth: true, iap: true });
console.log("STORES apple version:", apple.version.string, apple.version.state, "| name:", apple.listing.name, "| password read:", JSON.stringify(apple).includes("secret"));
console.log("STORES google title:", google.listing.name, "| edit deleted:", calls.some((c) => /^DELETE .*E1$/.test(c)));
console.log("STORES derived:", JSON.stringify(d.answers));
console.log("STORES report lines:", formatSync(snap).split("\n").filter((l) => /MISSING|NOT SET|EMPTY/.test(l)).length);
fs.rmSync(dir, { recursive: true, force: true });

// Licence flow against a fake Polar: activate, validate, weekly recheck, offline grace, revoke, deactivate.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert";
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pfp-home-"));
process.env.HOME = HOME;
const L = await import("../src/license.js?" + Date.now());
const ORG = L.POLAR_ORG_ID;
let calls = [], mode = "ok";
const fake = async (url, opts) => {
  const body = JSON.parse(opts.body); calls.push(url.split("/").pop());
  assert.equal(body.organization_id, ORG);
  assert.ok(!JSON.stringify(body).match(/src|\.js|project/), "nothing but the key goes to Polar");
  if (mode === "offline") throw new Error("ENOTFOUND");
  const j = (status, data) => ({ ok: status < 300, status, json: async () => data });
  if (body.key !== "PFP-GOOD-KEY-1234") return j(404, { detail: "Not found" });
  if (url.endsWith("/activate")) return j(200, { id: "act_1", label: body.label });
  if (url.endsWith("/validate")) return mode === "revoked" ? j(200, { status: "revoked" }) : j(200, { status: "granted", expires_at: null });
  if (url.endsWith("/deactivate")) return j(204, null);
};
if (ORG.startsWith("__")) { console.log("LICENSE: skipped (no Polar org id in this build)"); process.exit(0); }
await assert.rejects(L.activate("PFP-BAD", fake), /doesn't know this key/);
const l = await L.activate("PFP-GOOD-KEY-1234", fake);
assert.equal(l.status, "active"); assert.equal(l.activation_id, "act_1");
const st = await L.proStatus(fake); assert.ok(st.licensed && st.pro);
calls = []; await L.proStatus(fake); assert.equal(calls.length, 0, "no recheck within a week");
const f = path.join(HOME, ".preflightpass", "license.json");
const old = JSON.parse(fs.readFileSync(f)); old.checked_at = new Date(Date.now() - 8 * 864e5).toISOString(); fs.writeFileSync(f, JSON.stringify(old));
mode = "offline"; assert.ok((await L.proStatus(fake)).licensed, "offline grace");
mode = "revoked"; assert.ok(!(await L.proStatus(fake)).licensed, "revoked key stops Pro");
mode = "ok"; assert.match(await L.deactivate(fake), /freed one/);
assert.equal(L.readLicense(), null);
console.log("LICENSE: activate, weekly recheck, offline grace, revoke and deactivate all behave");

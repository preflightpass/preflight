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
  if (body.key !== "PFP-GOOD-KEY-1234" && body.key !== "SHIP-GOOD-KEY-1234") return j(404, { detail: "Not found" });
  if (url.endsWith("/activate")) return j(200, { id: "act_1", label: body.label });
  if (url.endsWith("/validate")) return mode === "revoked" ? j(200, { status: "revoked" }) : j(200, { status: "granted", expires_at: null });
  if (url.endsWith("/deactivate")) return j(204, null);
};
if (ORG.startsWith("__")) { // Ship Pass: one app, bound locally; the app's name never goes to Polar (checked in fake).
const A = { ids: ["ios:com.a.app", "android:com.a.app"], label: "com.a.app" }, B = { ids: ["ios:com.b.app"], label: "com.b.app" };
await assert.rejects(L.activate("SHIP-GOOD-KEY-1234", fake), /belongs to one app/);
calls = []; await L.activate("SHIP-GOOD-KEY-1234", fake, A); assert.deepEqual(calls, ["activate", "validate"]);
let p = await L.planStatus({ app: A }, fake); assert.ok(p.full && p.passOk && !p.licensed);
assert.ok((await L.planStatus({ app: { ids: ["android:com.a.app"] } }, fake)).full, "either store id matches");
assert.ok(!(await L.planStatus({ app: B }, fake)).full, "another app is not unlocked");
assert.ok(!(await L.planStatus({ app: null }, fake)).full);
calls = []; await L.activate("SHIP-GOOD-KEY-1234", fake, B); assert.deepEqual(calls, ["validate"], "moving a pass uses no extra activation");
assert.ok((await L.planStatus({ app: B }, fake)).full && !(await L.planStatus({ app: A }, fake)).full, "one app at a time");
assert.match(await L.deactivate(fake, B), /freed one/); assert.ok(!(await L.planStatus({ app: B }, fake)).full);
// Early users keep what 0.6.0 called free forever.
const oldApp = fs.mkdtempSync(path.join(os.tmpdir(), "pfp-old-")); fs.mkdirSync(path.join(oldApp, ".preflight"));
assert.ok(!L.isEarlyUser(oldApp), "a folder made now is not an early user");
const stat = fs.statSync; fs.statSync = (x, ...r) => (String(x).startsWith(oldApp) ? { birthtimeMs: Date.parse("2026-12-10") } : stat(x, ...r));
assert.ok(L.isEarlyUser(oldApp)); fs.statSync = stat;
assert.ok((await L.planStatus({ app: A }, fake)).full, "remembered for the machine");
console.log("PLANS: Ship Pass works for one app and can move; early users keep the free tools");
console.log("LICENSE: skipped (no Polar org id in this build)"); process.exit(0); }
await assert.rejects(L.activate("PFP-BAD", fake), /doesn't know this key/);
const l = await L.activate("PFP-GOOD-KEY-1234", fake);
assert.equal(l.status, "active"); assert.equal(l.activation_id, "act_1");
const st = await L.planStatus({}, fake); assert.ok(st.licensed && st.pro);
calls = []; await L.planStatus({}, fake); assert.equal(calls.length, 0, "no recheck within a week");
assert.ok(st.full, "Pro unlocks the Ship Pass tools too");
const f = path.join(HOME, ".preflightpass", "license.json");
const old = JSON.parse(fs.readFileSync(f)); old.checked_at = new Date(Date.now() - 8 * 864e5).toISOString(); fs.writeFileSync(f, JSON.stringify(old));
mode = "offline"; assert.ok((await L.planStatus({}, fake)).licensed, "offline grace");
mode = "revoked"; assert.ok(!(await L.planStatus({}, fake)).licensed, "revoked key stops Pro");
mode = "ok"; assert.match(await L.deactivate(fake), /freed one/);
assert.equal(L.readLicense(), null);
// Ship Pass: one app, bound locally; the app's name never goes to Polar (checked in fake).
const A = { ids: ["ios:com.a.app", "android:com.a.app"], label: "com.a.app" }, B = { ids: ["ios:com.b.app"], label: "com.b.app" };
await assert.rejects(L.activate("SHIP-GOOD-KEY-1234", fake), /belongs to one app/);
calls = []; await L.activate("SHIP-GOOD-KEY-1234", fake, A); assert.deepEqual(calls, ["activate", "validate"]);
let p = await L.planStatus({ app: A }, fake); assert.ok(p.full && p.passOk && !p.licensed);
assert.ok((await L.planStatus({ app: { ids: ["android:com.a.app"] } }, fake)).full, "either store id matches");
assert.ok(!(await L.planStatus({ app: B }, fake)).full, "another app is not unlocked");
assert.ok(!(await L.planStatus({ app: null }, fake)).full);
calls = []; await L.activate("SHIP-GOOD-KEY-1234", fake, B); assert.deepEqual(calls, ["validate"], "moving a pass uses no extra activation");
assert.ok((await L.planStatus({ app: B }, fake)).full && !(await L.planStatus({ app: A }, fake)).full, "one app at a time");
assert.match(await L.deactivate(fake, B), /freed one/); assert.ok(!(await L.planStatus({ app: B }, fake)).full);
// Early users keep what 0.6.0 called free forever.
const oldApp = fs.mkdtempSync(path.join(os.tmpdir(), "pfp-old-")); fs.mkdirSync(path.join(oldApp, ".preflight"));
assert.ok(!L.isEarlyUser(oldApp), "a folder made now is not an early user");
const stat = fs.statSync; fs.statSync = (x, ...r) => (String(x).startsWith(oldApp) ? { birthtimeMs: Date.parse("2026-12-10") } : stat(x, ...r));
assert.ok(L.isEarlyUser(oldApp)); fs.statSync = stat;
assert.ok((await L.planStatus({ app: A }, fake)).full, "remembered for the machine");
console.log("PLANS: Ship Pass works for one app and can move; early users keep the free tools");
// A saved key only works on the machine it was activated on.
const { machine } = await import("../src/machine.js");
assert.ok(machine.id() === null || machine.id().length > 8, "reads this machine's id");
fs.rmSync(path.join(HOME, ".preflightpass", "early-user.json"));
const on = (id) => { machine.id = () => id; };
const passFile = path.join(HOME, ".preflightpass", "passes.json");
on("machine-one");
await L.activate("PFP-GOOD-KEY-1234", fake); await L.activate("SHIP-GOOD-KEY-1234", fake, A);
for (const x of [f, passFile]) assert.ok(!fs.readFileSync(x, "utf8").includes("machine-one"), "the machine id itself is never saved");
calls = []; await L.activate("PFP-GOOD-KEY-1234", fake); assert.deepEqual(calls, ["validate"], "the same key again here uses no extra activation");
on("machine-two"); calls = []; // the whole settings folder copied to another machine
let m2 = await L.planStatus({ app: A }, fake);
assert.ok(!m2.licensed && !m2.passOk && !m2.full, "copied files unlock nothing"); assert.equal(calls.length, 0);
assert.match(L.needsPass(m2, "The review packet"), /activated on another machine/);
on("machine-one"); assert.ok((await L.planStatus({ app: A }, fake)).licensed, "still works on the first machine");
on("machine-two"); calls = []; assert.match(await L.deactivate(fake, A), /keeps working/); assert.equal(calls.length, 0, "removing a copy doesn't free the owner's activation");
calls = []; await L.activate("SHIP-GOOD-KEY-1234", fake, A); assert.deepEqual(calls, ["activate", "validate"], "a second machine uses its own activation");
assert.ok((await L.planStatus({ app: A }, fake)).passOk);
on(null); assert.ok((await L.planStatus({ app: A }, fake)).passOk, "no readable machine id never locks a customer out");
// A key saved by 0.7.0 keeps working and gets tied to the machine.
on("machine-one"); await L.activate("PFP-GOOD-KEY-1234", fake);
const v070 = JSON.parse(fs.readFileSync(f)); delete v070.machine; fs.writeFileSync(f, JSON.stringify(v070));
assert.ok((await L.planStatus({}, fake)).licensed); assert.ok(L.readLicense().machine);
on("machine-two"); assert.ok(!(await L.planStatus({}, fake)).licensed);
console.log("LICENSE: a copied key file doesn't work on another machine");
console.log("LICENSE: activate, weekly recheck, offline grace, revoke and deactivate all behave");

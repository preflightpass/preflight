// Guided store setup, with fake browsers, downloads and store servers. Uses a throwaway home folder.
import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const home = fs.mkdtempSync(path.join(os.tmpdir(), "pfp-connect-"));
process.env.HOME = process.env.USERPROFILE = home;
globalThis.fetch = () => { throw new Error("REAL NETWORK CALL"); };
const { connect, CLOUD_SHELL } = await import("../src/connect.js");
const { CONFIG_DIR, readConfig } = await import("../src/stores.js");
assert.ok(CONFIG_DIR.startsWith(home), "test must not touch the real home folder");
const downloads = path.join(home, "Downloads"); fs.mkdirSync(downloads);

const ec = () => crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" });
const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
const ISSUER = "69a6de7e-1234-47e3-e053-5b8c7c11a4d1", EMAIL = "preflightpass-readonly@demo.iam.gserviceaccount.com";
const sa = () => JSON.stringify({ type: "service_account", client_email: EMAIL, private_key: rsa, token_uri: "https://oauth2.googleapis.com/token" });
const res = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });

// answers: text per question, or a function; the "Type its path" question waits for the download unless told otherwise.
function fake({ answers, onOpen = () => {}, fetch, pkg = null }) {
  const said = [], opened = [], calls = [];
  return { said, opened, calls, downloads, poll: 10, pkg, say: (t) => said.push(t),
    open: (u) => { opened.push(u); onOpen(u); },
    fetch: async (u, o = {}) => { calls.push(`${o.method || "GET"} ${u}`); return fetch(u, o); },
    ask: (q, signal) => {
      said.push(q);
      const i = answers.findIndex(([re]) => re.test(q));
      if (i >= 0) return Promise.resolve(answers.splice(i, 1)[0][1]);
      if (/Type its path/.test(q)) return new Promise((_, no) => signal.addEventListener("abort", () => no(new Error("aborted"))));
      if (/^\n?(Press Enter|Copy the command)/.test(q)) return Promise.resolve("");
      throw new Error(`unexpected question: ${q}`);
    } };
}
const mode = (f) => (fs.statSync(f).mode & 0o777).toString(8);
const win = process.platform === "win32";

// Apple: an old key is left alone, the new download is picked up, a wrong Issuer ID gets another go.
const oldKey = path.join(downloads, "AuthKey_OLDOLDOLD1.p8"); fs.writeFileSync(oldKey, ec());
await new Promise((r) => setTimeout(r, 2200));
const pem = ec();
let io = fake({
  answers: [[/Issuer ID/, "nope"], [/Issuer ID/, ISSUER.replace("69", "70")], [/Issuer ID/, ISSUER]],
  onOpen: () => setTimeout(() => { fs.writeFileSync(path.join(downloads, "notes.json"), "{}"); fs.writeFileSync(path.join(downloads, "AuthKey_NEWNEWNEW1 (1).p8"), pem); }, 30),
  fetch: (u, o) => res(JSON.parse(Buffer.from(o.headers.authorization.split(".")[1], "base64url")).iss === ISSUER ? 200 : 401),
});
assert.equal(await connect("apple", io), true);
const kept = path.join(CONFIG_DIR, "AuthKey_NEWNEWNEW1.p8");
assert.deepEqual(readConfig().apple, { key_id: "NEWNEWNEW1", issuer_id: ISSUER, key_path: kept });
assert.equal(fs.readFileSync(kept, "utf8"), pem); if (!win) assert.equal(mode(kept), "600");
assert.ok(fs.existsSync(oldKey), "older keys in Downloads stay put");
assert.ok(!fs.existsSync(path.join(downloads, "AuthKey_NEWNEWNEW1 (1).p8")), "the new key left Downloads");
assert.equal(io.calls.length, 2); assert.ok(io.calls.every((c) => c === "GET https://api.appstoreconnect.apple.com/v1/apps?limit=1"));
assert.ok(!io.said.join("\n").includes("BEGIN PRIVATE KEY"));

// Google: picked up from Downloads, tested, and tells the developer which email to invite.
const google = (can) => (u, o) => u.includes("oauth2") ? res(200, { access_token: "t" })
  : !can ? res(403, { error: { message: "The caller does not have permission" } })
  : o.method === "POST" ? res(200, { id: "e1" }) : res(200, {});
const drop = () => setTimeout(() => fs.writeFileSync(path.join(downloads, "preflightpass-play-key.json"), sa()), 30);
io = fake({ answers: [], onOpen: (u) => u.includes("shell") && drop(), fetch: google(true), pkg: "com.demo.app" });
assert.equal(await connect("google", io), true);
assert.equal(readConfig().google.email, EMAIL); assert.equal(readConfig().apple.key_id, "NEWNEWNEW1", "the other store stays connected");
assert.match(io.said.join("\n"), /can see com\.demo\.app/); assert.ok(io.said.some((s) => s.includes(EMAIL)));
assert.ok(io.calls.some((c) => c.startsWith("DELETE")), "the temporary edit is removed"); assert.ok(!io.calls.some((c) => c.includes(":commit")));

// No access yet: saved, with the reason. Both stores at once: saying no leaves things as they are.
io = fake({ answers: [[/already connected/, "y"]], onOpen: (u) => u.includes("shell") && drop(), fetch: google(false), pkg: "com.demo.app" });
assert.equal(await connect("google", io), true); assert.match(io.said.join("\n"), /up to 24 hours/);
const before = JSON.stringify(readConfig());
io = fake({ answers: [[/App Store Connect is already/, "n"], [/Google Play is already/, ""]], fetch: () => assert.fail() });
assert.equal(await connect(undefined, io), false); assert.equal(JSON.stringify(readConfig()), before); assert.equal(io.opened.length, 0);

// A typed path works, a wrong one is explained, and a key Apple refuses is kept (it downloads only once).
const other = path.join(home, "my keys"); fs.mkdirSync(other); fs.writeFileSync(path.join(other, "AuthKey_TYPEDKEY01.p8"), ec());
io = fake({ answers: [[/already connected/, "yes"], [/Type its path/, "~/nope.p8"], [/Type its path/, `'${other}/AuthKey_TYPEDKEY01.p8'`], ...Array(4).fill([/Issuer ID/, ""])], fetch: () => res(401) });
assert.equal(await connect("apple", io), false);
assert.match(io.said.join("\n"), /No file at/); assert.ok(fs.existsSync(path.join(CONFIG_DIR, "AuthKey_TYPEDKEY01.p8"))); assert.equal(readConfig().apple.key_id, "NEWNEWNEW1");

// The Cloud Shell command is one valid bash line, and grants no project roles.
assert.ok(!CLOUD_SHELL.includes("\n")); assert.doesNotMatch(CLOUD_SHELL, /add-iam-policy-binding|--role/);
if (!win) { const b = spawnSync("bash", ["-n", "-c", CLOUD_SHELL], { encoding: "utf8" }); assert.equal(b.status, 0, b.stderr); }

// Without a terminal (an agent or CI) it explains itself and exits.
const index = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/index.js");
const run = (...a) => spawnSync("node", [index, ...a], { encoding: "utf8", input: "", timeout: 20000 });
let r = run("connect"); assert.equal(r.status, 2); assert.match(r.stderr, /in a terminal/);
r = run("connect", "amazon"); assert.equal(r.status, 2); r = run("connect", "--help"); assert.equal(r.status, 0); assert.match(r.stdout, /Usage/);
fs.rmSync(home, { recursive: true, force: true });
console.log("CONNECT: both stores, wrong IDs, no access yet, typed paths, saying no, and no terminal all behave");

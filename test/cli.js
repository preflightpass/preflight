// Terminal commands: scan prints the report and exits, bad input fails clearly, and stays offline.
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const index = path.join(here, "../src/index.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pfp-cli-"));
// Any network call from the CLI throws.
const guard = path.join(tmp, "offline.mjs");
fs.writeFileSync(guard, `import net from "node:net"; const no = () => { throw new Error("NETWORK CALL"); }; net.Socket.prototype.connect = no; globalThis.fetch = no;`);
const run = (args, cwd = tmp) => {
  const r = spawnSync("node", ["--import", "file://" + guard, index, ...args], { cwd, encoding: "utf8", timeout: 20000, input: "" });
  assert.ok(!r.error, `${args.join(" ")} did not exit`);
  return r;
};
const copy = (name) => { const d = path.join(tmp, name); fs.cpSync(path.join(here, "fixtures", name), d, { recursive: true }); fs.rmSync(path.join(d, ".preflight"), { recursive: true, force: true }); return d; };
const bad = copy("bad-app"), good = copy("good-app");

let r = run(["scan"], bad);
assert.equal(r.status, 1); assert.match(r.stdout, /## Verdict/); assert.match(r.stdout, /Not ready/);
assert.match(r.stdout, /preflightpass\.dev\/#pricing/); assert.doesNotMatch(r.stdout, /Next: run mock_review/);
assert.doesNotMatch(r.stdout + r.stderr, /NETWORK CALL/);
r = run(["scan", good]);
assert.equal(r.status, 0, r.stdout); assert.match(r.stdout, /Ready as far as/);
for (const name of ["flutter-app", "native-app"]) {
  r = run(["scan", copy(name)]);
  assert.equal(r.status, 0, r.stdout); assert.match(r.stdout, /Ready as far as/); assert.match(r.stdout, /reviewer-path checks/);
  assert.doesNotMatch(r.stdout + r.stderr, /NETWORK CALL/);
}
r = run(["scan", bad, "--ios"]);
assert.match(r.stdout, /- App Store:/); assert.doesNotMatch(r.stdout, /- Google Play:/, "no verdict for a store that was not checked");
const empty = path.join(tmp, "empty"); fs.mkdirSync(empty);
r = run(["scan", empty]); assert.equal(r.status, 2); assert.match(r.stderr, /No mobile app found/); assert.equal(r.stdout, "");
r = run(["scan", path.join(tmp, "nope")]); assert.equal(r.status, 2); assert.match(r.stderr, /Folder not found/);
r = run(["scan", "--wat"]); assert.equal(r.status, 2); assert.match(r.stderr, /Unknown option/);
r = run(["scna"]); assert.equal(r.status, 2); assert.match(r.stderr, /Unknown command/);
r = run(["--help"]); assert.equal(r.status, 0); assert.match(r.stdout, /Usage/);
r = run(["--version"]); assert.equal(r.stdout.trim(), JSON.parse(fs.readFileSync(path.join(here, "../package.json"))).version);
fs.rmSync(tmp, { recursive: true, force: true });
console.log("CLI: scan (Expo, Flutter, native), one store, wrong folder, typos, help and version all behave, offline");

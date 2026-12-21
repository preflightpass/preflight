// What a free user and a Ship Pass user really get, over a real MCP client.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pfp-plans-"));
const home = path.join(tmp, "home"), app = path.join(tmp, "bad-app"), other = path.join(tmp, "good-app");
fs.mkdirSync(home);
for (const d of [app, other]) { fs.cpSync(path.join(here, "fixtures", path.basename(d)), d, { recursive: true }); fs.rmSync(path.join(d, ".preflight"), { recursive: true, force: true }); }
const c = new Client({ name: "plans", version: "1.0.0" });
await c.connect(new StdioClientTransport({ command: "node", args: [path.join(here, "../src/index.js")], env: { ...process.env, HOME: home } }));
const call = async (name, args = {}) => (await c.callTool({ name, arguments: { project_path: app, ...args } })).content[0].text;
const GATE = /comes with a Ship Pass/;
const rejection = "Guideline 5.1.1(v) - Legal - Privacy - Data Collection and Storage. The app supports account creation but does not include an option to initiate account deletion.";

// Free
assert.match(await call("scan_project"), /## 1\. Fix before you submit/);
assert.match(await call("verify_fix", { rule_ids: ["permission-timing"] }), /STILL FAILING/);
assert.match(await call("check_listing", { apple: { name: "Best App" } }), /- \*\*/);
for (const t of ["mock_review", "review_packet", "privacy_forms"]) { const out = await call(t); assert.match(out, GATE, t); assert.ok(out.length < 900, `${t} leaks its output`); }
let out = await call("readiness_report");
assert.match(out, /App Store: \d+ of \d+ areas clear/); assert.match(out, GATE); assert.doesNotMatch(out, /\| Guideline \|/);
out = await call("explain_rejection", { rejection_text: rejection });
assert.match(out, /What it usually means/); assert.match(out, /\$249/); assert.match(out, GATE); assert.doesNotMatch(out, /## Reply draft|How to reply/);
assert.match(await call("pro_status"), /Free plan\./);

// Ship Pass for this app only
const ids = /"bundleIdentifier":\s*"([^"]+)"/.exec(fs.readFileSync(path.join(app, "app.json"), "utf8"));
const now = new Date().toISOString();
fs.mkdirSync(path.join(home, ".preflightpass"), { recursive: true });
fs.writeFileSync(path.join(home, ".preflightpass", "passes.json"), JSON.stringify([{ key: "SHIP-TEST", status: "active", checked_at: now, last_ok: now, app: { ids: [ids ? `ios:${ids[1]}` : `name:${JSON.parse(fs.readFileSync(path.join(app, "package.json"))).name}`], label: "SnapFit" } }]));
for (const t of ["mock_review", "review_packet", "privacy_forms", "readiness_report"]) assert.doesNotMatch(await call(t), GATE, t);
assert.match(await call("explain_rejection", { rejection_text: rejection }), /## Reply draft/);
assert.match(await call("mock_review", { project_path: other }), GATE, "another app stays locked");
assert.match(await call("pro_status"), /Ship Pass is active for SnapFit/);
await c.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log("PLANS: free, Ship Pass and other-app access all behave end to end");

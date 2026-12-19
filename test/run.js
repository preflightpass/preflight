// End-to-end test: start the server over stdio like Claude Code does, call every tool.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// These tests use every tool, so run as a Pro user in a throwaway home folder.
process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pfp-run-"));
fs.mkdirSync(path.join(process.env.HOME, ".preflightpass"));
const today = new Date().toISOString();
fs.writeFileSync(path.join(process.env.HOME, ".preflightpass", "license.json"), JSON.stringify({ key: "PFP-TEST", status: "active", checked_at: today, last_ok: today }));

const app = process.argv[2] || new URL("./fixtures/bad-app", import.meta.url).pathname;
fs.rmSync(`${app}/.preflight`, { recursive: true, force: true });
const client = new Client({ name: "test", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: ["src/index.js"] }));
const { tools } = await client.listTools();
console.log("TOOLS:", tools.map((t) => t.name).join(", "));
const call = async (name, args) => (await client.callTool({ name, arguments: args })).content[0].text;

const scanOut = await call("scan_project", { project_path: app });
console.log("\nSCAN first lines:\n" + scanOut.split("\n").slice(0, 4).join("\n"));

const packet = await call("review_packet", { project_path: app, purpose: "helps people plan outfits from photos of their own clothes", demo_email: "review@snapfit.app", demo_password: "Review2026!" });
console.log("\nPACKET:\n" + packet);

const ig = await call("ignore_finding", { project_path: app, rule_id: "sign-in-with-apple", reason: "Google login is only for staff accounts created by the company" });
console.log("\nIGNORE:", ig);
const rescan = await call("scan_project", { project_path: app });
console.log("RESCAN ignored section:", rescan.split("\n").filter((l) => l.startsWith("## Ignored") || l.includes("staff accounts")).join(" | "));
console.log("RULES:", (await call("rules_info", { project_path: app })).split("\n")[0]);
const bad = await client.callTool({ name: "ignore_finding", arguments: { project_path: app, rule_id: "nope", reason: "x" } });
console.log("BAD ID rejected:", bad.isError === true);

const r1 = await call("explain_rejection", { project_path: app, rejection_text: `Guideline 3.1.2 - Business - Payments - Subscriptions
The submission did not include all the required information for apps offering auto-renewable subscriptions. The app's metadata is missing a functional link to the Terms of Use (EULA).
Guideline 5.1.1(v) - Legal - Privacy - Data Collection and Storage
The app supports account creation but does not include an option to initiate account deletion.` });
console.log("\nROUND 1:\n" + r1);

const r2 = await call("explain_rejection", { project_path: app, rejection_text: `Guideline 4.3(b) - Design - Spam
We noticed your app shares a similar binary, metadata, and/or concept as apps already submitted to the App Store, with only minor differences.` });
console.log("\nROUND 2 (tail):\n" + r2.split("\n").slice(-16).join("\n"));
await client.close();

// ---- 0.3.0 tools ----
const c2 = new Client({ name: "test2", version: "1.0.0" });
await c2.connect(new StdioClientTransport({ command: "node", args: ["src/index.js"] }));
const call2 = async (name, args) => (await c2.callTool({ name, arguments: args })).content[0].text;
const mock = await call2("mock_review", { project_path: app });
console.log("\nMOCK REVIEW (sections):", mock.split("\n").filter((l) => l.startsWith("## ")).join(" | "));
console.log("MOCK first minute:", mock.split("## 2.")[1].split("## 3.")[0].trim().split("\n").join(" / "));
const forms = await call2("privacy_forms", { project_path: app });
console.log("\nPRIVACY FORMS (lines):", forms.split("\n").length, "| has Apple table:", forms.includes("| Data type | Purpose"), "| has Google table:", forms.includes("| Data type | Collected"));
const v = await call2("verify_fix", { project_path: app, rule_ids: ["permission-timing", "sign-in-with-apple", "subscription-disclosures"] });
console.log("\nVERIFY:\n" + v);
const again = await call2("scan_project", { project_path: app });
console.log("\nMEMORY + WATCH:", again.split("\n").filter((l) => l.startsWith("Since your last scan") || l.startsWith("You were rejected")).slice(0, 3).join(" | "));
const good = new URL("./fixtures/good-app", import.meta.url).pathname;
fs.rmSync(`${good}/.preflight`, { recursive: true, force: true });
const goodScan = await call2("scan_project", { project_path: good });
console.log("\nGOOD APP verdict:", goodScan.split("## Verdict")[1].split("\n").slice(1, 3).join(" | "));
console.log("GOOD APP findings:", (goodScan.match(/^### /gm) || []).length);
fs.rmSync(`${good}/.preflight`, { recursive: true, force: true });
await c2.close();

// ---- readiness ----
const c3 = new Client({ name: "test3", version: "1.0.0" });
await c3.connect(new StdioClientTransport({ command: "node", args: ["src/index.js"] }));
const call3 = async (name, args) => (await c3.callTool({ name, arguments: args })).content[0].text;
const lst = await call3("check_listing", { project_path: app, apple: { name: "SnapFit - Best AI Outfit App like ChatGPT", subtitle: "Free Android stylist", keywords: "outfit,ai,outfit,chatgpt" }, google: { name: "SnapFit #1 FREE Outfit", short: "Best outfit app", description: "\"Love it!\" - Sarah" } });
console.log("\nLISTING fixes:", (lst.match(/^- \*\*/gm) || []).length);
const ans = await call3("answer_questions", { project_path: app, answers: { kids: "no", money: "none", category: "none" } });
console.log("ANSWERS:", ans.split(";")[0]);
const badAns = await c3.callTool({ name: "answer_questions", arguments: { project_path: app, answers: { kids: "maybe" } } });
console.log("BAD ANSWER rejected:", badAns.isError === true);
const ready = await call3("readiness_report", { project_path: app });
console.log("READINESS:", ready.split("\n").filter((l) => l.startsWith("## ")).join(" | "));
fs.rmSync(`${app}/.preflight`, { recursive: true, force: true });
await c3.close();
await import("./stores.js");

// End-to-end test: start the server over stdio like Claude Code does, call every tool.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs";

const app = process.argv[2] || new URL("./fixtures/bad-app", import.meta.url).pathname;
fs.rmSync(`${app}/.preflightpass`, { recursive: true, force: true });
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

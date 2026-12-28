// Terminal use without any MCP setup: npx preflight-dev-mcp scan [folder]
// Same scan and report as the scan_project tool. Makes no network calls.
import fs from "node:fs";
import path from "node:path";
import { appRoot, isMobileApp } from "./project.js";
import { scan, formatReport, unsupported } from "./scan.js";

export const HELP = `PreflightPass: App Store and Google Play rejection checks that run on your machine.
https://preflightpass.dev

Usage
  npx preflight-dev-mcp scan [folder]   Scan an Expo, React Native, Flutter or native iOS/Android app and print the report
      --ios | --android                 Check one store only
  npx preflight-dev-mcp connect [apple|google]
                                        Connect App Store Connect or Google Play, step by step (optional)
  npx preflight-dev-mcp --version
  npx preflight-dev-mcp --help

With no command it starts the MCP server for Claude Code, Cursor, Codex or Gemini CLI.

Exit codes for scan: 0 nothing to fix, 1 issues to fix before you submit, 2 the scan could not run.`;

const NEXT = `Next: fix the items in group 1 and scan again. Not a developer? Paste this report into your AI builder and ask it to fix them.
To mark a finding as fine for this app, add a comment \`preflight-ignore: <rule-id>\` in the code.
The Ship Pass adds a mock review, the review packet, privacy form drafts and rejection replies: https://preflightpass.dev/#pricing`;

const fail = (msg) => ({ code: 2, err: `${msg}\n\nRun "npx preflight-dev-mcp --help" for usage.` });

function runScan(args) {
  const flags = args.filter((a) => a.startsWith("-"));
  const folders = args.filter((a) => !a.startsWith("-"));
  const unknown = flags.find((f) => f !== "--ios" && f !== "--android");
  if (unknown) return fail(`Unknown option: ${unknown}`);
  if (folders.length > 1) return fail("Pass one folder. If its name has spaces, put it in quotes.");
  const dir = path.resolve(folders[0] || ".");
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return fail(`Folder not found: ${dir}`);
  const { root } = appRoot(dir);
  // Without this, an unrelated folder would come back as "Ready".
  if (!isMobileApp(root)) return fail(`No mobile app found in ${dir}. Open the folder that has your app (package.json for Expo or React Native, pubspec.yaml for Flutter, or the Xcode or Gradle project), or pass its path.`);
  const ios = flags.includes("--ios"), android = flags.includes("--android");
  const res = scan(root, { platform: ios && android ? "both" : ios ? "ios" : android ? "android" : "auto" });
  const no = unsupported(res.project.framework);
  if (no) return fail(`Can't scan ${dir}: ${no}. PreflightPass works with Expo, React Native, Flutter and native iOS/Android apps.`);
  const notReady = Object.values(res.verdict).some((v) => v.startsWith("Not ready"));
  return { code: notReady ? 1 : 0, out: formatReport(res, { next: NEXT }) };
}

// Returns { code, out, err } for a terminal command, or null when the MCP server should start.
export function runCli(args, version) {
  const [cmd, ...rest] = args;
  if (cmd === "--help" || cmd === "-h" || cmd === "help" || ((cmd === "scan" || cmd === "connect") && rest.some((a) => a === "--help" || a === "-h"))) return { code: 0, out: HELP };
  if (cmd === "--version" || cmd === "-v") return { code: 0, out: version };
  if (cmd === "scan") {
    try { return runScan(rest); } catch (e) { return { code: 2, err: `Scan failed: ${e.message}` }; }
  }
  if (cmd && !cmd.startsWith("-")) return fail(`Unknown command: ${cmd}`);
  return null;
}

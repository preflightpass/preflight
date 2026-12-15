#!/usr/bin/env node
// PreflightPass MCP server: App Store and Google Play rejection checks that run locally.
import fs from "node:fs";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { scan, formatReport, writeIgnore, readIgnores } from "./scan.js";
import { reviewPacket } from "./packet.js";
import { explain } from "./rejections.js";
import { RULES, RULES_VERSION } from "./rules.js";

const server = new McpServer({ name: "preflightpass", version: "0.3.0" });
const text = (t) => ({ content: [{ type: "text", text: t }] });
const resolveRoot = (p) => path.resolve(p || process.cwd());

server.registerTool(
  "scan_project",
  {
    title: "Scan project for store rejection risks",
    description:
      "Scan an Expo or React Native project (also reads native iOS/Android config) for App Store and Google Play rejection risks. Runs locally; no code leaves the machine. First detects what the app is (stores targeted, sign-in, purchases, ads, AI, user content), then returns a per-store verdict and findings grouped into Fix before you submit, Check these, and Notes. Each finding has a confidence level, why it matters, the fix, and when it is safe to ignore. When presenting results, lead with the verdict and the Fix group; if a finding's 'safe to ignore if' condition clearly applies to this app, say so and offer ignore_finding instead of changing code.",
    inputSchema: {
      project_path: z.string().optional().describe("Absolute path to the app project. Defaults to the current folder."),
      platform: z.enum(["auto", "ios", "android", "both"]).optional().describe("Which stores to check. Default auto: the stores the project targets."),
    },
  },
  async ({ project_path, platform }) => {
    try {
      return text(formatReport(scan(resolveRoot(project_path), { platform: platform || "auto" })));
    } catch (e) {
      return { ...text(`Scan failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "review_packet",
  {
    title: "Prepare the App Review packet",
    description:
      "Build what the store reviewer reads: App Review notes, demo account section, steps to the core feature, IAP and AI disclosures, a pre-submit checklist and a screen recording script. Fill any fields you know; the rest are left as [brackets] for the developer. Ask the developer for missing details rather than inventing them.",
    inputSchema: {
      project_path: z.string().optional(),
      app_name: z.string().optional(),
      purpose: z.string().optional().describe("What the app does and for whom, one sentence."),
      demo_email: z.string().optional(),
      demo_password: z.string().optional(),
      demo_code: z.string().optional().describe("Fixed OTP code for the demo account, if login uses codes."),
      core_steps: z.array(z.string()).optional().describe("Steps a reviewer takes to see the main feature."),
      paywall_path: z.string().optional(),
      paid_features: z.string().optional(),
      ai_provider: z.string().optional(),
      ai_data: z.string().optional(),
      ai_consent_path: z.string().optional(),
      unique: z.string().optional().describe("Concrete features that set this app apart from similar ones."),
    },
  },
  async (input) => {
    try {
      return text(reviewPacket(resolveRoot(input.project_path), input));
    } catch (e) {
      return { ...text(`Packet failed: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "explain_rejection",
  {
    title: "Explain a rejection and draft the reply",
    description:
      "Paste the full rejection message from App Store Connect or Google Play. Returns what each cited guideline usually means, what to check, whether to reply or send a new build, and a numbered reply draft quoting the reviewer. If project_path is given, the round is saved in .preflightpass/cases.json so later rounds can spot newly added reasons.",
    inputSchema: {
      rejection_text: z.string().min(10),
      project_path: z.string().optional().describe("Save this round to the project's case history."),
    },
  },
  async ({ rejection_text, project_path }) => {
    let history = [];
    let file = null;
    if (project_path) {
      file = path.join(resolveRoot(project_path), ".preflightpass", "cases.json");
      try { history = JSON.parse(fs.readFileSync(file, "utf8")); } catch { history = []; }
    }
    const previous = history.flatMap((h) => h.ids || []);
    const result = explain(rejection_text, { previous });
    let out = result.text;
    if (file) {
      history.push({ round: history.length + 1, date: new Date().toISOString(), ids: result.ids, text: rejection_text.slice(0, 4000) });
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(history, null, 2));
        out += `\n\nSaved as round ${history.length} in .preflightpass/cases.json (add .preflightpass/ to .gitignore if you don't want it committed).`;
      } catch (e) {
        out += `\n\nCould not save case history: ${e.message}`;
      }
    }
    return text(out);
  }
);

server.registerTool(
  "ignore_finding",
  {
    title: "Mark a finding as fine for this app",
    description:
      "Record that a PreflightPass finding does not apply to this app, with the reason, so later scans list it under 'Ignored by you' instead of as a problem. Only call this after the developer confirms the finding's 'safe to ignore if' condition is true. Saved in .preflightpass/ignore.json. Pass remove: true to bring a finding back.",
    inputSchema: {
      rule_id: z.string().describe("The rule id shown in the report, e.g. sign-in-with-apple."),
      reason: z.string().optional().describe("Why it's fine, in the developer's words. Required unless remove is true."),
      remove: z.boolean().optional(),
      project_path: z.string().optional(),
    },
  },
  async ({ rule_id, reason, remove, project_path }) => {
    if (!RULES.some((r) => r.id === rule_id)) return { ...text(`Unknown rule id "${rule_id}". Valid ids: ${RULES.map((r) => r.id).join(", ")}`), isError: true };
    if (!remove && !reason) return { ...text("Give a reason so the decision is clear later."), isError: true };
    try {
      const all = writeIgnore(resolveRoot(project_path), rule_id, remove ? null : reason);
      return text(remove ? `${rule_id} will be checked again.` : `${rule_id} is now ignored for this app: ${reason}. ${Object.keys(all).length} finding(s) ignored in total (.preflightpass/ignore.json).`);
    } catch (e) {
      return { ...text(`Could not save: ${e.message}`), isError: true };
    }
  }
);

server.registerTool(
  "rules_info",
  {
    title: "Show PreflightPass's rules",
    description: "List every rule PreflightPass checks, with its guideline, store and severity, plus any findings ignored for this project.",
    inputSchema: { project_path: z.string().optional() },
  },
  async ({ project_path }) => {
    const ig = readIgnores(resolveRoot(project_path));
    const lines = [`PreflightPass rules dated ${RULES_VERSION} (${RULES.length} rules):`];
    RULES.forEach((r) => lines.push(`- ${r.id} · ${r.platform === "both" ? "both stores" : r.platform} · ${r.severity} · ${r.guideline}${ig[r.id] ? ` · IGNORED: ${ig[r.id].reason}` : ""}`));
    return text(lines.join("\n"));
  }
);

await server.connect(new StdioServerTransport());

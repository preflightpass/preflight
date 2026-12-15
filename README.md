# PreflightPass

Find App Store and Google Play rejections before the reviewer does, and prepare the reviewer so they approve.

PreflightPass is an MCP server. It runs on your own machine inside Claude Code, Codex or Gemini CLI. Your code is never uploaded.

## Tools

| Tool | What it does |
|---|---|
| `scan_project` | Works out what your app is (stores, sign-in, purchases, ads, AI, user content), then gives a verdict per store and groups findings into **Fix before you submit**, **Check these** and **Notes**. Every finding has a confidence level, why it matters, the fix, and when it's safe to ignore. |
| `ignore_finding` | Marks a finding as fine for your app, with your reason. Later scans list it under "Ignored by you". Saved in `.preflightpass/ignore.json`; a `preflightpass-ignore: <rule-id>` comment in code works too. |
| `review_packet` | Writes your App Review notes, demo account section, pre-submit checklist and a 60 to 90 second recording script. |
| `explain_rejection` | Paste the rejection. Get what it means, what to check, reply or new build, and a numbered reply draft. Keeps every round in `.preflightpass/cases.json` and flags reasons that are new this round. |
| `rules_info` | Lists every rule, its guideline and anything you've ignored. |

## Install

Needs Node 18 or later.

**Claude Code**
```bash
claude mcp add preflightpass -- npx -y preflightpass
```

**Codex** (`~/.codex/config.toml`)
```toml
[mcp_servers.preflightpass]
command = "npx"
args = ["-y", "preflightpass"]
```

**Gemini CLI** (`~/.gemini/settings.json`)
```json
{ "mcpServers": { "preflightpass": { "command": "npx", "args": ["-y", "preflightpass"] } } }
```

## Try it

In your agent, inside an app project:

- "Run PreflightPass on this project"
- "Make the review packet. Demo account is review@myapp.com / Test1234"
- "Apple rejected us, here's the message: ..."

## What it checks (31 rules, dated 2026-12-15)

- **Build and upload:** iOS 26 SDK requirement (Expo SDK 54+), Google Play 16 KB page sizes, target API 36, privacy manifest, export compliance setting
- **Completeness:** local or tunnel URLs in release code, premium unlocked in code, placeholder content, placeholder app name, website wrappers
- **Privacy:** permission purpose strings, background location, health data, account deletion, privacy policy link, AI data consent, App Tracking Transparency, advertising ID, Data safety SDKs, shipped secret keys, ATS and cleartext traffic
- **Sign-in:** Sign in with Apple (4.8), demo account readiness
- **Payments:** subscription disclosures, Restore Purchases, outside payment links
- **Safety:** user-generated content moderation (1.2), crypto rules, sensitive Android permissions, iPad testing

## Limits

It reads code and config only. It can't see App Store Connect or Play Console settings yet, so the packet's checklist covers those by hand. Results are guidance from known rejection patterns, not a guarantee of approval.

## Test

```bash
npm test
```

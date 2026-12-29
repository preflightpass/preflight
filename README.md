<p><img src="https://preflightpass.dev/logo.svg" width="72" alt="PreflightPass logo"></p>

# PreflightPass

Find App Store and Google Play rejections before the reviewer does, and prepare the reviewer so they approve.

PreflightPass is an MCP server. It runs on your own machine inside Claude Code, Codex or Gemini CLI, or on its own from the terminal. Your code is never uploaded.

It reads Expo and React Native apps, Flutter apps, and native iOS (Swift, Objective-C) and Android (Kotlin, Java) apps.

## Tools

| Tool | What it does |
|---|---|
| `connect_stores` | One-time setup (or run `npx -y preflight-dev-mcp connect` in a terminal for guided steps) for read-only access to your own App Store Connect and Google Play Console with API keys. Keys stay on your computer; only their paths are saved. |
| `sync_stores` | Reads your real listing and console settings: name, subtitle, keywords, descriptions, support and privacy URLs, age rating, category, demo account filled or not, in-app purchase states, Play contact details and release tracks. After a sync, the listing check uses it and the readiness report stops asking console questions. |
| `readiness_report` | The complete picture: every App Store guideline section and Google Play policy area for your app, each marked Fix, Risk, Answer needed, AI review, Pass or N/A. Code is checked by the scan, your store listing by `check_listing`, and things code can't show (kids, finance, IP, console settings) by short questions saved per app. |
| `check_listing` | Checks your store listing text: length limits, other platforms named, brand names, promotional words, keyword stuffing, testimonials, and features the listing claims that the code doesn't have. Reads EAS `store.config.json` or fastlane metadata, or text you paste. |
| `answer_questions` | Saves your answers to the readiness questions in `.preflight/answers.json`. |
| `mock_review` | Reviews your app the way Apple or Google would. PreflightPass maps every screen, the reviewer's first minute from launch, when each permission is asked and whether declining is handled, what each paywall shows and what data leaves the device, all with file:line evidence. Your AI agent then judges each guideline area (Pass, Risk or Reject with a confidence), gives an approval chance, the three fixes that matter most and draft review notes. |
| `privacy_forms` | Drafts Apple's App Privacy answers and Google Play's Data safety answers from your SDKs and code, and checks your libraries' native iOS code for required-reason APIs (prevents ITMS-91053). |
| `verify_fix` | Re-runs only the checks you name and says PASS or what's still failing. |
| `scan_project` | Works out what your app is (stores, sign-in, purchases, ads, AI, user content), then gives a verdict per store and groups findings into **Fix before you submit**, **Check these** and **Notes**. Every finding has a confidence level, why it matters, the fix, and when it's safe to ignore. Each scan also says what you fixed and what's new since the last one. |
| `ignore_finding` | Marks a finding as fine for your app, with your reason. Later scans list it under "Ignored by you". Saved in `.preflight/ignore.json`; a `preflight-ignore: <rule-id>` comment in code works too. |
| `review_packet` | Writes your App Review notes, demo account section, pre-submit checklist and a 60 to 90 second recording script. |
| `explain_rejection` | Paste the rejection. Get what it means, what to check, reply or new build, and a numbered reply draft. Keeps every round in `.preflight/cases.json`, flags reasons that are new this round, and from then on treats the related checks as blockers for this app. |
| `rules_info` | Lists every rule, its guideline and anything you've ignored. |

## Install

Needs Node 18 or later. `preflight-dev-mcp` is the official npm package of [PreflightPass](https://preflightpass.dev), with its source at [github.com/preflightpass/preflight](https://github.com/preflightpass/preflight).

**No setup: scan from the terminal**

In your app's folder:
```bash
npx -y preflight-dev-mcp scan
```
It prints the same report as `scan_project`, with nothing to configure. Add `--ios` or `--android` for one store, or a folder path. It exits with 1 when there is something to fix before you submit, so it also works in CI.

**Offline**

Every rule ships in the package and a scan makes no network calls. `npx` itself contacts npm when it starts, so for offline use install it once:
```bash
npm install -g preflight-dev-mcp
```
Then run `preflight-dev-mcp scan` with no internet.

For the mock review, review packet and the other tools, add it to your agent:

**Claude Code**
```bash
claude mcp add preflight -- npx -y preflight-dev-mcp
```

**Codex** (`~/.codex/config.toml`)
```toml
[mcp_servers.preflight]
command = "npx"
args = ["-y", "preflight-dev-mcp"]
```

**Gemini CLI** (`~/.gemini/settings.json`)
```json
{ "mcpServers": { "preflight": { "command": "npx", "args": ["-y", "preflight-dev-mcp"] } } }
```

## Listed on Glama

[![preflightpass/preflight MCP server](https://glama.ai/mcp/servers/preflightpass/preflight/badges/score.svg)](https://glama.ai/mcp/servers/preflightpass/preflight)

On the [PreflightPass page on Glama](https://glama.ai/mcp/servers/preflightpass/preflight) you can browse the tools and see the server's quality score before you install it.

## Try it

In your agent, inside an app project:

- "Run preflight on this project"
- "Make the review packet. Demo account is review@myapp.com / Test1234"
- "Apple rejected us, here's the message: ..."

## What it checks (40 rules, dated 2026-12-29)

- **Build and upload:** iOS 26 SDK requirement (Expo SDK 54+), Google Play 16 KB page sizes, target API 36, R8 code optimization, release signed with the debug key, privacy manifest, export compliance setting
- **Completeness:** local or tunnel URLs in release code, premium unlocked in code, placeholder content, placeholder app name, website wrappers
- **Privacy:** permission purpose strings (including the camera opened through an image picker), background location, health data, account deletion, privacy policy link, AI data consent, App Tracking Transparency, advertising ID, Data safety SDKs, shipped secret keys, ATS and cleartext traffic
- **Sign-in:** Sign in with Apple (4.8), demo account readiness
- **Payments:** subscription disclosures, Restore Purchases, outside payment links
- **Safety:** user-generated content moderation (1.2), crypto rules, sensitive Android permissions, contacts access on Android 17, iPad testing

Works on monorepos too: point it at the repo and it finds the app (apps/mobile, packages/app-mobile…) and also reads the workspace packages the app imports.

Flutter and native apps: it reads `pubspec.yaml`, the Xcode project (Info.plist, build settings, InfoPlist.strings, PrivacyInfo.xcprivacy, CocoaPods and Swift packages) and the Gradle app module (manifest, build files, version catalog, ProGuard rules), plus your Dart, Swift, Objective-C, Kotlin and Java code. The same SDK is recognised under its Flutter, CocoaPods, Swift Package and Gradle names. Three reviewer-path checks (when each permission is asked, a sign-in wall on launch, handling Don't Allow) read React Native screens only for now; the report says so.

## How it thinks

Every guideline is covered one of four ways: code (file:line evidence), the store listing text, a short question for what code can't show, or AI review with evidence in `mock_review`. Nothing is silently skipped: the readiness report lists every section.


The facts are collected by plain code on your machine, so they're the same every run and nothing is uploaded. Server code (supabase/, functions/, backend/) and mocks are read only to understand the app, never flagged as if they shipped in it. The judgement in `mock_review` is made by the AI agent you already use, which can open the files to confirm.

## Limits

Scans read code and config only. App Store Connect and Play Console settings are read only if you connect your stores and sync; otherwise the packet's checklist covers those by hand. Results are guidance from known rejection patterns, not a guarantee of approval.

## Test

```bash
npm test
```

## Connecting your stores (optional)

In your app's folder:

```bash
npx -y preflight-dev-mcp connect
```

It takes you through App Store Connect or Google Play step by step. PreflightPass only reads from your stores. The Google Play key is read-only; Apple has no read-only key, so keep that file private. Full guide: https://preflightpass.dev/guides/connect-app-store-connect-and-google-play

## Plans

Finding problems is free. Getting the review prepared for you is paid.

| | Free | Ship Pass | Pro |
|---|---|---|---|
| Price | $0 | $29 once | $12 a month or $99 a year |
| Apps | Any | One | Unlimited |
| All 40 checks, `verify_fix`, offline terminal scan, `check_listing` | ✓ | ✓ | ✓ |
| What a rejection means (`explain_rejection`) | ✓ | ✓ | ✓ |
| Full `readiness_report`, `mock_review`, `review_packet`, `privacy_forms`, rejection reply drafts | – | ✓ | ✓ |
| `sync_stores` (free for everyone until 31 January 2027) | – | – | ✓ |

Used PreflightPass before version 0.7.0? The tools that were free then stay free on your machine.

Get a key at https://preflightpass.dev/#pricing, then open your app's folder in your agent and say "Activate PreflightPass with key …" (`activate_pro`). A Ship Pass belongs to the app in that folder. One key works on up to 3 machines; `deactivate_pro` frees a slot. The key check sends only the key, a random install label and an activation id to Polar, at most once a week. Your code is never sent.

## License

MIT © PreflightPass. See [LICENSE](LICENSE).

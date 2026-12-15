# PreflightPass

Local MCP server that finds App Store and Google Play rejection risks in Expo / React Native apps and prepares the App Review packet. Positioning: "Others check your app. We prepare your reviewer."

## Layout
- src/index.js: MCP server (stdio), registers the tools
- src/project.js: reads the project from disk (package.json, app.json/app.config, Info.plist, AndroidManifest, gradle, sources)
- src/rules.js: the rulebook. One object per rule: id, platform, guideline, severity (blocker/warning/info), confidence (high/medium/low), why, ignoreIf, verified date, run(project, profile) returning findings with file:line evidence and a fix
- src/profile.js: detects what the app is (stores, auth, IAP, ads, AI, UGC, SDK versions) so rules only run where they apply
- src/scan.js: runs rules, applies the ignore list (.preflightpass/ignore.json and preflightpass-ignore comments), per-store verdict, grouped report
- src/packet.js: review_packet (review notes, demo account, checklist, recording script)
- src/rejections.js: explain_rejection (guideline map, reply draft, case history in .preflightpass/cases.json)
- test/run.js + test/fixtures: end-to-end test over a real MCP client (npm test)

## Rules for changes
- Code never leaves the user's machine. No network calls in scans.
- Every rule cites its guideline and carries a verified date; bump RULES_VERSION when rules change.
- Prefer plain code checks over AI; keep results repeatable.
- Avoid false alarms: test new rules against test/fixtures/good-app (should stay quiet) and bad-app.
- Never ask for App Store Connect or Play Console passwords. Future console checks use the user's own read-only API keys, stored locally.

## Next
1. Run on real apps (Draip, critter-city-taxi) and fix false positives/negatives.
2. Add rules from Noman's own rejection history.
3. Publish to npm as preflightpass, then install with `npx -y preflightpass`.
4. Licence key for the paid tier (small price).
5. Read App Store Connect settings with the user's API key (IAP attached, EULA, privacy URL).
6. Flutter and native rules.

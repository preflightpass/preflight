# Preflight MCP

Local MCP server that finds App Store and Google Play rejection risks in Expo / React Native apps and prepares the App Review packet. Positioning: "Others check your app. We prepare your reviewer."

## Layout
- src/index.js: MCP server (stdio), registers the tools
- src/project.js: reads the project from disk (package.json, app.json/app.config, Info.plist, AndroidManifest, gradle, sources)
- src/appmap.js: screens, the reviewer's first minute, permission timing (tap vs screen open), paywall contents, WebView share
- src/privacy.js: App Privacy and Data safety drafts from SDKs and code; required-reason API scan of node_modules
- src/guidelines.js: every Apple guideline section and Google Play policy area, how each is covered (code, listing, question, AI review), questions and answers, readiness report
- src/listing.js: store listing checks (EAS store.config.json, fastlane metadata, or pasted text)
- src/review.js: mock_review brief and reviewer rubric for the host agent
- src/rules.js: the rulebook. One object per rule: id, platform, guideline, severity (blocker/warning/info), confidence (high/medium/low), why, ignoreIf, verified date, run(project, profile) returning findings with file:line evidence and a fix
- src/profile.js: detects what the app is (stores, auth, IAP, ads, AI, UGC, SDK versions) so rules only run where they apply
- src/scan.js: runs rules, applies the ignore list (.preflight/ignore.json and preflight-ignore comments), scan memory (.preflight/last-scan.json), rejection watch list (.preflight/watch.json), per-store verdict, grouped report
- src/packet.js: review_packet (review notes, demo account, checklist, recording script)
- src/rejections.js: explain_rejection (guideline map, reply draft, case history in .preflight/cases.json)
- test/run.js + test/fixtures: end-to-end test over a real MCP client (npm test)

## Rules for changes
- Code never leaves the user's machine. No network calls in scans.
- Every rule cites its guideline and carries a verified date; bump RULES_VERSION when rules change.
- Prefer plain code checks over AI; keep results repeatable.
- Avoid false alarms: test new rules against test/fixtures/good-app (should stay quiet) and bad-app.
- Never ask for App Store Connect or Play Console passwords. Future console checks use the user's own read-only API keys, stored locally.

## Next
1. Keep testing on real apps (Draip, critter-city-taxi done for 0.3.0) and fix false positives/negatives.
2. Add rules from Noman's own rejection history.
3. Publish to npm as preflight-dev-mcp, then install with `npx -y preflight-dev-mcp`.
4. Licence key for the paid tier (small price).
5. Read App Store Connect settings with the user's API key (IAP attached, EULA, privacy URL).
6. Flutter and native rules.

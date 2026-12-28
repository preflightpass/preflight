# Preflight MCP

Local MCP server that finds App Store and Google Play rejection risks in Expo / React Native apps and prepares the App Review packet. Positioning: "Others check your app. We prepare your reviewer."

## Layout
- src/index.js: MCP server (stdio), registers the tools
- src/cli.js: terminal use without MCP (`npx preflight-dev-mcp scan [folder]`), same scan and report
- src/connect.js: `npx preflight-dev-mcp connect [apple|google]`, guided store setup in the terminal (opens pages, picks the key up from Downloads, files it in ~/.preflightpass, tests it)
- src/project.js: reads the project from disk (package.json, app.json/app.config, pubspec.yaml, Xcode project and Info.plist/InfoPlist.strings, Podfile and Swift packages, AndroidManifest and the Gradle app module, version catalog, gradle.properties, ProGuard rules, sources). framework is expo, react-native, flutter, native or unknown
- src/equivalents.js: the same SDK under its Flutter, CocoaPods/Swift Package and Gradle names; hasDep() uses it, so rules written with React Native package names also see Flutter and native apps (only from pubspec/Podfile/Gradle, never npm)
- src/appmap.js: screens, the reviewer's first minute, permission timing (tap vs screen open), paywall contents, WebView share
- src/privacy.js: App Privacy and Data safety drafts from SDKs and code; required-reason API scan of node_modules
- src/guidelines.js: every Apple guideline section and Google Play policy area, how each is covered (code, listing, question, AI review), questions and answers, readiness report
- src/listing.js: store listing checks (EAS store.config.json, fastlane metadata, or pasted text)
- src/stores.js: read-only App Store Connect (ES256 JWT) and Google Play (service account) access; key paths in ~/.preflightpass/stores.json; snapshot in .preflight/store-snapshot.json; console facts auto-answer readiness questions
- src/review.js: mock_review brief and reviewer rubric for the host agent
- src/rules.js: the rulebook. One object per rule: id, platform, guideline, severity (blocker/warning/info), confidence (high/medium/low), why, ignoreIf, verified date, run(project, profile) returning findings with file:line evidence and a fix
- src/profile.js: detects what the app is (stores, auth, IAP, ads, AI, UGC, SDK versions) so rules only run where they apply
- src/scan.js: runs rules, applies the ignore list (.preflight/ignore.json and preflight-ignore comments), scan memory (.preflight/last-scan.json), rejection watch list (.preflight/watch.json), per-store verdict, grouped report
- src/packet.js: review_packet (review notes, demo account, checklist, recording script)
- src/license.js: licence keys through Polar (activate, weekly validate, offline grace, deactivate). Pro = every app + store sync; Ship Pass (key prefix SHIP, bound locally to one app's IDs in ~/.preflightpass/passes.json) = readiness report, mock review, review packet, privacy forms, reply drafts. Launch-free date for store sync; early users (a .preflight folder older than PLANS_FROM) keep the Ship Pass tools free because 0.6.0 said "free forever"
- Set PLANS_FROM in src/license.js to the release day when publishing 0.7.0
- src/machine.js: this computer's ID, turned into a one-way fingerprint saved with the key so a copied licence file doesn't work elsewhere; stays local, never sent to Polar
- src/rejections.js: explain_rejection (guideline map, reply draft, case history in .preflight/cases.json)
- test/run.js + test/fixtures: end-to-end test over a real MCP client (npm test)
- test/recall.js: plants one known problem per rule in a copy of good-app and checks that rule fires (every rule needs a case); also QUIET cases, false alarms from real apps that must stay silent; Flutter and native cases on test/fixtures/flutter-app and native-app (both must scan Ready when clean)

## Repo
- GitHub: preflightpass/preflight (organisation). npm: preflight-dev-mcp. MCP Registry name: io.github.preflightpass/preflight.

## Rules for changes
- Code never leaves the user's machine. No network calls in scans. The only network calls are sync_stores/connect_stores and the connect command, run on request, going straight to Apple and Google with the user's own read-only keys, and the Pro licence check (src/license.js): activate_pro, deactivate_pro, and at most one validation a week, sending only the key, a random install label and the activation id to Polar's public licence-key API.
- Every rule cites its guideline and carries a verified date; bump RULES_VERSION when rules change.
- Prefer plain code checks over AI; keep results repeatable.
- Avoid false alarms: test new rules against test/fixtures/good-app (should stay quiet) and bad-app, add a recall case, and re-run the open-source sweep before a release.
- Monorepos: appRoot() picks the app inside; loadProject also reads the workspace packages the app depends on.
- Never ask for App Store Connect or Play Console passwords. Future console checks use the user's own read-only API keys, stored locally.

## Next
1. Keep testing on real apps (Draip, critter-city-taxi done for 0.3.0; Bluesky, Expensify, Mattermost, Artsy eigen, Rainbow swept for 0.5.1; plus Rocket.Chat, BlueWallet, MetaMask, Zulip, IO, Uniswap, Showtime, Obytes, Joplin, Standard Notes for 0.5.2; Draip re-run for 0.5.3; all 15 re-run for 0.7.0 and 0.8.0) and fix false positives/negatives.
2. Add rules from real rejection histories (the team's own first).
3. Publish to npm as preflight-dev-mcp, then install with `npx -y preflight-dev-mcp`.
4. Done in 0.6.0: Pro licence keys via Polar (src/license.js). Store sync free for everyone until 2027-02-01 (LAUNCH_FREE_UNTIL), then Pro only.
5. Done in 0.5.0: store sync. Google Play sync confirmed working on Draip with a read-only service account (0.5.5). Next: test against a real App Store Connect account; read build encryption and attached IAPs per version.
6. Check fine location against the Android 17 location button rule (the android-contacts rule covers contacts only).
7. Flutter and native: supported since 2026-12-28 (swept on lichess, FluffyChat, LocalSend, Saber, Open Food Facts, Ice Cubes, Mastodon iOS, Wikipedia iOS/Android, Home Assistant iOS/Android, Tusky, DuckDuckGo Android; then Nextcloud iOS, Element X iOS/Android, WordPress iOS, Bitwarden iOS/Android, Signal iOS/Android, Thunderbird, NewPipe, Firefox iOS, DuckDuckGo iOS, KotlinConf, Spotube, Immich, ente, AppFlowy, Hiddify). Still React Native only: the screen map (permission timing, login wall, denied path). Not yet for them: iOS 26 SDK and 16 KB checks (no reliable signal for Flutter/NDK versions).

## 0.9.2 (29 December 2026)

- New check (40 in all): a release build signed with the debug key, which Google Play refuses at upload. It stays quiet when EAS signs the build, when the debug key is only a fallback for a missing upload key, or when the "debug" config points at your real keystore, and it is a warning when fastlane, CI or a release script signs the bundle afterwards.
- Opening the camera through an image picker (Flutter image_picker, expo-image-picker, react-native-image-picker, react-native-image-crop-picker) now counts as camera use, so a missing or vague camera text is caught.

## 0.9.1 (29 December 2026)

- The npm and MCP Registry descriptions now name Flutter and native iOS and Android apps. No change to the checks.

## 0.9.0 (29 December 2026)

- Flutter apps and native iOS (Swift, Objective-C) and Android (Kotlin, Java) apps are now scanned, with the same checks, reports and tools as Expo and React Native.
- It reads `pubspec.yaml`, Xcode projects (including XcodeGen and workspaces), Info.plist and InfoPlist.strings, CocoaPods and Swift packages, Gradle modules and version catalogs, Kotlin Multiplatform apps and privacy manifests.
- Three checks read React Native screens: when a permission is asked, what happens after "Don't allow", and a login screen first. For Flutter and native apps the report says they weren't run, so you can check them on a device.
- Capacitor, Cordova and NativeScript apps are named and not called ready, because they aren't supported yet.
- Fewer false alarms, found by scanning 31 open-source Flutter and native apps: previews and sample data, local addresses that aren't servers, key-formatting code, newer Android R8 settings, and StoreKit 2 restores.
- Passing a file, or a folder that doesn't exist, now gets a clear message, and nothing is created.

## 0.8.2 (22 December 2026)

- Local addresses such as `http://localhost:3000`, other private network addresses and ngrok links are now caught. Some were missed before.
- A comment such as `// TODO: delete account` no longer hides a missing feature, and cookie or ad consent no longer counts as AI consent.
- Secret keys are hidden in reports, so an AI agent reading one doesn't see them. Gemini keys in app code are now found.
- Expo projects before SDK 54 are flagged when they rely on the default Android target, which is below API 36.
- A root `api/` folder is read as app code unless it handles server requests.
- Flutter and native projects no longer get a "Ready" verdict. They aren't supported yet, and the report says so.

## 0.8.1 (20 December 2026)

- New terminal command, `preflight-dev-mcp connect`, sets up App Store Connect or Google Play step by step. It opens the right pages, finds the key you download, stores it privately on your computer and tests it.
- The setup steps now say that Apple has no read-only key, so you know to keep that file private. PreflightPass only reads with it.

## 0.8.0 (19 December 2026)

- New check: code optimization (R8) that's off in Android release builds, or on with a setting that cancels part of it. Google Play measures this from 15 February 2027.
- New check: `READ_CONTACTS`, including when `expo-contacts` adds it for you. Google Play limits it from 27 January 2027 for apps targeting Android 17.

## 0.7.1 (19 December 2026)

- A licence key now belongs to the machine it was activated on, so copying the saved file to another machine no longer works. Activate the key there instead; one key still covers 3 machines.
- Activating the same key again on the same machine no longer uses another activation.

## 0.7.0 (19 December 2026)

- Scan from the terminal with `preflight-dev-mcp scan`. It needs no AI agent and works offline once installed.
- New Ship Pass: the full readiness report, mock review, review packet, privacy form drafts and rejection replies for one app, paid once. Pro includes them for every app.
- If you used PreflightPass before this version, those tools stay free on your machine.
- Checking one store no longer shows a verdict for the other.
- Two false alarms fixed: purpose strings with an apostrophe were cut short and called vague, and an event listener flag could look like a premium unlock.

## 0.6.0 (16 December 2026)

- PreflightPass Pro licence keys.
- Store sync free for everyone until 31 January 2027.

## 0.5 (15 to 16 December 2026)

- Read-only App Store Connect and Google Play sync.
- Monorepo support.
- Fewer false alarms, tested on 15 open-source apps.
- A test that plants a known problem for every check and confirms it's caught.

## 0.4.0 (15 December 2026)

- Readiness report covering every App Store guideline section and Google Play policy area.
- Store listing check.

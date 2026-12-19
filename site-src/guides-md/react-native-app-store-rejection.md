Apple and Google review a React Native app the same way they review any other app. The difference is where the problems come from. In Expo and React Native projects, a lot of rejections trace back to the native layer you rarely look at: the SDK version, `app.json`, the merged Android manifest, a permission plugin you installed and forgot, or an environment variable that exists on your laptop but not in the EAS build.

These are the checks that catch those problems, roughly in the order a reviewer would hit them.

## The release build behaves differently from development

The most common App Store rejection is Guideline 2.1: the reviewer saw a crash, an empty screen or a purchase that didn't load. With Expo, the build you tested in Expo Go or a development build is often not the build you shipped. Typical reasons:

- An `EXPO_PUBLIC_` variable is in your local `.env` but not in the EAS production environment, so the release build calls an empty URL.
- A native module needs a config plugin that isn't in `app.json`, so it works in a dev client and crashes in production.
- The layout was only checked on one phone size. Apple reviews iPhone apps on iPad too.

Build with `eas build --profile production`, install it through TestFlight or Play internal testing, and go through the app the way a reviewer would: launch, sign in with the demo account, use the main feature, open the paywall.

## The Expo SDK or React Native version is too old

Since April 2026, App Store uploads have to be built with Xcode 26 and the iOS 26 SDK, and older Expo SDKs often fail to build there or are refused at upload. Upgrading is usually the shortest path:

```bash
npx expo install expo@latest
npx expo install --fix
```

On Google Play, new apps and updates have to target API level 36 since 31 August 2026. From 1 February 2027, updates also need native code that works with 16 KB memory pages. Expo SDK 53 (from 53.0.14) and React Native 0.77 and later include 16 KB support, though some third-party native libraries lag behind.

More detail: [target API level 36](/guides/google-play-target-api-level) and [16 KB page size](/guides/google-play-16-kb-page-size).

On February 15, 2027, Google Play also starts checking [memory use and DEX optimization](/guides/google-play-memory-dex-optimization). The Expo and React Native templates leave R8 off, so larger apps have to turn it on.

## Privacy manifest warnings (ITMS-91053)

Some libraries call iOS APIs that Apple wants a reason for, such as UserDefaults, file timestamps, system boot time and free disk space. If neither the library nor your app declares a reason, App Store Connect emails you ITMS-91053 after upload.

In Expo, declare the reasons in `app.json` under `ios.privacyManifests.NSPrivacyAccessedAPITypes`, or upgrade the libraries to versions that ship their own `PrivacyInfo.xcprivacy`. The [ITMS-91053 guide](/guides/app-store-itms-91053-privacy-manifest) lists the reason codes.

## Permission text is missing or too vague

Every library that touches the camera, photos, location, contacts, microphone, Face ID or tracking needs an iOS purpose string that explains what the feature does with it. "This app needs camera access" gets rejected. "Take a photo of your receipt to add it to your expenses" doesn't.

In Expo, set the strings in `app.json`, or in the options of that library's config plugin:

```json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "NSCameraUsageDescription": "Take a photo of your receipt to add it to your expenses."
      }
    }
  }
}
```

If a permission library is installed but unused, remove it. Apple may ask what a purpose string is for when no feature uses it. See the [Guideline 5.1.1 permissions guide](/guides/app-store-guideline-5-1-1-permissions).

## Permissions are requested too early

A prompt that appears the moment a screen mounts, before the person has asked for anything, gets noticed in review. Request the permission in the handler of the button that needs it, then deal with a refusal:

```tsx
const takePhoto = async () => {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== "granted") {
    setNote("Camera is off. You can add items by name instead.");
    return;
  }
  await ImagePicker.launchCameraAsync();
};
```

## Google or Facebook login without Sign in with Apple

If the main login is Google or Facebook, Guideline 4.8 expects a private alternative of equal prominence. For most apps that means adding `expo-apple-authentication` and showing the Apple button next to the others on iOS. The [Guideline 4.8 guide](/guides/app-store-guideline-4-8-login-services) covers the exceptions.

## The paywall is missing required details

Reviewers open the paywall and try a purchase. They check for each plan's name, billing period and price, working Terms of Use and Privacy Policy links, and a Restore Purchases button. If you promote a free trial, the price after the trial has to be at least as visible as the trial.

With RevenueCat, two setup problems come up often. If you use RevenueCat's paywall templates, the Terms and Privacy links come from the dashboard, so set them there. And `Purchases.configure` needs the iOS key (`appl_`) on iOS and the Android key (`goog_`) on Android. If the key comes from an environment variable that isn't set in the production profile, the paywall loads empty.

See [Guideline 3.1.2](/guides/app-store-guideline-3-1-2-subscriptions) and [Guideline 3.1.1](/guides/app-store-guideline-3-1-1-in-app-purchase).

## Accounts can be created but not deleted

If people sign up through Supabase, Firebase Auth, Clerk, Auth0 or your own API, both stores require a delete option inside the app. It has to remove or de-identify the account on your server; signing out isn't enough. Google Play also wants a web page where people can request deletion. The [account deletion guide](/guides/app-store-guideline-5-1-1-v-account-deletion) has Expo code for it.

## AI features send data without asking

Sending someone's text, photos or files to OpenAI, Anthropic, Gemini or another provider counts as sharing their data with a third party. Before the first request, show which provider gets what, and ask for agreement. Save the answer and let people change it in settings. Routing the call through your own backend doesn't remove the requirement, since the data still reaches the provider.

If other people can see what the AI produces, the same reporting and blocking rules as other user content apply.

## Tracking SDKs without App Tracking Transparency

If an ads, attribution or analytics SDK can read the advertising identifier, add `expo-tracking-transparency`, set `NSUserTrackingUsageDescription`, and request permission before the SDK starts tracking. If you don't want to track, turn IDFA collection off in the SDK and answer the App Privacy questions to match.

## Leftovers from development

Reviewers find things that were meant to be temporary: lorem ipsum, "coming soon" tabs, `test@test.com` accounts, `localhost` or `192.168.x.x` URLs, ngrok tunnels, `const isPro = true`, and comments like "TODO: wire RevenueCat". Secret keys are a separate risk. An OpenAI `sk-` key or a Supabase `service_role` key in the bundle can be pulled out of the app by anyone who downloads it.

Keep local URLs behind `__DEV__`, set premium from the real purchase result, and move AI and payment keys to a server or an edge function.

## The store listing

Apple rejects listings that mention Android or Google Play (2.3.10), use another company's brand in the name or keywords, put "free", "#1" or "best" in the name or subtitle, or describe features the build doesn't have (2.3.1). Google has similar rules for the title and short description, and doesn't allow testimonials in the description. Both stores limit the app name to 30 characters.

## Pre-submit checklist

- [ ] Production build tested on a real iPhone and an Android device or emulator
- [ ] Demo account works on a fresh install, has data, and has no 2FA
- [ ] No placeholder text, local URLs or hardcoded premium flags
- [ ] Every purpose string describes the feature, and each prompt appears on tap
- [ ] Each permission request handles "Don't Allow"
- [ ] Account deletion removes the account on the server
- [ ] Paywall shows price, period, Terms, Privacy and Restore Purchases
- [ ] AI consent appears before the first request to a provider
- [ ] Tracking SDKs have the ATT prompt or don't track
- [ ] `targetSdkVersion` is 36 and native libraries support 16 KB pages
- [ ] Required-reason APIs are declared in `ios.privacyManifests`
- [ ] The listing doesn't mention other platforms, other brands or rankings

## Running these checks automatically

PreflightPass is an MCP server that does most of this checklist for you inside Claude Code, Cursor, Codex or Gemini CLI. It reads `app.json` or `app.config`, `Info.plist`, `AndroidManifest.xml`, Gradle files, your screens and your installed packages, and reports each problem with the file and line. It also drafts the App Privacy and Data safety answers and the notes for the reviewer. The scan is free; the drafts come with a [Ship Pass or Pro](/#pricing).

```
claude mcp add preflight -- npx -y preflight-dev-mcp
```

Then ask: "Run preflight on this project." It runs locally and uploads nothing.

Store-specific guides: [App Store rejection](/app-store-rejection) and [Google Play rejection](/google-play-rejection).

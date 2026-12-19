Before you run `eas submit`, check four places: app.json, eas.json, App Store Connect and Play Console. A build number that didn't change, an environment variable the production build never got, or a store form left half done can each stop a release. This checklist walks through each in the order you'll meet them, then ends with a list you can tick off.

## 1. app.json fields for the App Store and Google Play

These are the config keys the stores read. Expo's app config reference documents each one.

| Key | What it does | What to check |
| --- | --- | --- |
| `version` | User-facing version (CFBundleShortVersionString on iOS, versionName on Android) | Bump it for each store release |
| `ios.bundleIdentifier` | The app's ID on Apple's side | Matches the App ID in App Store Connect exactly |
| `ios.buildNumber` | CFBundleVersion | Higher than the last uploaded build, unless EAS manages it remotely |
| `android.package` | The app's ID on Google Play | Matches the app in Play Console. It can't change after the first upload. |
| `android.versionCode` | Integer build version | Higher than the last uploaded bundle, unless EAS manages it remotely |
| `ios.infoPlist` | Extra Info.plist entries | Every permission the app uses has a purpose string that says what it's for |
| `ios.privacyManifests` | Entries for PrivacyInfo.xcprivacy | Required reason APIs your code uses are declared |
| `ios.config.usesNonExemptEncryption` | Sets ITSAppUsesNonExemptEncryption | Set it once you know your encryption answer, so each build carries it |

A minimal production block looks like this:

```json
{
  "expo": {
    "name": "Your App",
    "version": "1.2.0",
    "ios": {
      "bundleIdentifier": "com.yourcompany.yourapp",
      "supportsTablet": false,
      "config": { "usesNonExemptEncryption": false },
      "infoPlist": {
        "NSCameraUsageDescription": "Take a photo of a receipt to add it to an expense."
      }
    },
    "android": {
      "package": "com.yourcompany.yourapp"
    }
  }
}
```

Only set `usesNonExemptEncryption` to false if your app uses no encryption or only encryption that's exempt under Apple's export compliance rules. Expo defaults `supportsTablet` to false. If you set it to true, the reviewer may test on iPad, so test there yourself.

## 2. eas.json production profile and environment variables

Two settings prevent most build-side surprises: remote versioning and a named environment.

```json
{
  "cli": { "appVersionSource": "remote" },
  "build": {
    "production": {
      "environment": "production",
      "autoIncrement": true
    }
  },
  "submit": {
    "production": {
      "ios": { "ascAppId": "1234567890" },
      "android": { "track": "internal" }
    }
  }
}
```

With `appVersionSource` set to `remote`, EAS stores `ios.buildNumber` and `android.versionCode` and `autoIncrement` bumps them on every production build. Expo's docs say the values in app config are then ignored, so you can remove them. `ascAppId` is the Apple ID shown under App Information in App Store Connect.

The `environment` field tells EAS Build which set of EAS environment variables to load. A value that only lives in your local `.env` file won't reach the cloud build. Create it in EAS:

```bash
eas env:set --name EXPO_PUBLIC_API_URL --value https://api.example.com --environment production --visibility plaintext
```

A missing variable in the release build is one of the causes of a Guideline 2.1 crash on launch. See the [2.1 guide](/guides/app-store-guideline-2-1-app-completeness).

## 3. EAS build and EAS submit commands

```bash
npm install --global eas-cli && eas login

eas build --platform ios --profile production
eas build --platform android --profile production

eas submit --platform ios
eas submit --platform android
```

You can also pass `--auto-submit` to `eas build` to hand the finished build to EAS Submit. On iOS, the build shows up in TestFlight after processing. `eas submit` uploads it; it doesn't send it for review. You still select the build on the app version in App Store Connect and submit it for review there. On Android, the production profile produces an `.aab`, which is what Play needs. Expo's docs say a first `eas submit` creates the first release on the internal testing track, and the app stays in draft until the store listing and setup tasks are done. EAS Submit needs a Google service account key uploaded to your Expo project for Android.

Install the TestFlight or internal testing build on a real device and go through every main screen before you submit for review.

## 4. App Store Connect before you submit for review

- App Privacy answers match what the app and its SDKs collect.
- Age rating questionnaire is complete.
- Privacy policy URL and support URL work and load without a login.
- Screenshots come from the current build and show real content.
- App Review Information has a contact, a demo account if sign-in is required, and notes for anything a reviewer can't find alone.
- In-app purchases are attached to this version if the app sells anything.
- Export compliance is answered, by the Info.plist key or in App Store Connect.

Apple says missing review information can delay review or lead to a rejection.

By January 12, 2027, every app also needs answers to two [new age rating questions](/guides/app-store-age-rating-shared-location-dating): Shared Location, and Dating and Relationships.

## 5. Play Console before you send for review

- App content: privacy policy, ads declaration, app access, content rating, target audience and Data safety are all complete, with nothing under Needs attention.
- App access has working test credentials if any part of the app is behind a login.
- Sensitive permission declarations are filled in if you request permissions Google treats as high risk.
- New personal accounts created after November 13, 2023 need a closed test with at least 12 testers opted in for at least 14 days before applying for production access. See [Google Play production access](/guides/google-play-production-access).
- The Data safety form matches your SDKs, not only your own code. See the [Data safety guide](/guides/google-play-data-safety).

## Expo app store submission checklist

- [ ] `version` bumped for this release
- [ ] `ios.bundleIdentifier` and `android.package` match the store records
- [ ] Build numbers increase, or `appVersionSource` is `remote` with `autoIncrement`
- [ ] Every permission in `ios.infoPlist` has a specific purpose string
- [ ] `ios.privacyManifests` covers required reason APIs your code uses
- [ ] `ios.config.usesNonExemptEncryption` set to the right answer
- [ ] Production profile has `"environment": "production"` and every variable exists in EAS
- [ ] Release build tested on a real iPhone and Android device
- [ ] No placeholder text, test accounts or localhost URLs left in the app
- [ ] Demo account works, has no 2FA and has sample data
- [ ] App Privacy and Data safety answers match the SDKs in the build
- [ ] Age rating and content rating questionnaires done
- [ ] Privacy policy reachable in the app and on the listing
- [ ] App Review notes and Play App access instructions written
- [ ] In-app purchases attached and reachable from the paywall
- [ ] Closed test complete and production access granted (new personal Play accounts)

For the rejection reasons themselves, see [React Native App Store rejections](/react-native-app-store-rejection). For timing, read [App Store and Google Play review times](/guides/app-review-time), and if a rejection comes back anyway, [how to reply to App Review](/guides/reply-to-app-review).

PreflightPass is an MCP server that runs locally next to your Expo project. Install it with `claude mcp add preflight -- npx -y preflight-dev-mcp`. `scan_project` runs 39 rule checks against your config and code, `privacy_forms` drafts App Privacy and Data safety answers from your SDKs, `check_listing` reviews your store listing, and `mock_review` rehearses the reviewer's first minute in your app. The scan is free; `privacy_forms` and `mock_review` come with a [Ship Pass or Pro](/#pricing).

## Official sources

- [Expo app config reference](https://docs.expo.dev/versions/latest/config/app/)
- [Submit to the Apple App Store with EAS Submit](https://docs.expo.dev/submit/ios/)
- [Submit to the Google Play Store with EAS Submit](https://docs.expo.dev/submit/android/)
- [App testing requirements for new personal developer accounts](https://support.google.com/googleplay/android-developer/answer/14151465)

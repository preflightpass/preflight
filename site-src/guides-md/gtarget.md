Google Play only accepts apps that target a recent version of Android. If your app's target API level is too low, Play Console blocks the release with an error, or warns that your app will stop reaching new users. This guide covers the current requirement and how to meet it in Expo and React Native.

## What the error looks like

When you upload a build, Play Console says your app currently targets API level [N] and must target at least API level 36 to be submitted. You may also see a warning on the dashboard about the target API level deadline.

## The current requirement

| Apps | Must target |
| --- | --- |
| New apps and updates (since 31 August 2026) | Android 16, API level 36, or higher |
| Wear OS and Android Automotive OS | API level 35 or higher |
| Android TV and Android XR | API level 34 or higher |
| Existing apps, to stay visible to new users on newer Android versions | API level 35 or higher |

Apps that target API 34 or lower are only offered to people whose devices run that Android version or older. Your current users keep the app, but new users on newer phones won't find it.

Google lets you request an extension to 1 November 2026 through Play Console.

## Fix it in Expo

Expo SDK 54 and later support Android API level 36. React Native 0.81 targets API level 36 by default.

1. **Upgrade the SDK.** Run `npx expo install expo@latest`, then `npx expo install --fix`, and follow the upgrade guide for each SDK version you skip.
2. **Or set the target directly** with `expo-build-properties`, if your SDK supports it:

```json
{
  "expo": {
    "plugins": [
      ["expo-build-properties", {
        "android": { "compileSdkVersion": 36, "targetSdkVersion": 36 }
      }]
    ]
  }
}
```

3. **Rebuild** with `eas build --platform android --profile production` and upload the new app bundle.

## Bare React Native

Set the values in `android/build.gradle`:

```groovy
buildscript {
  ext {
    compileSdkVersion = 36
    targetSdkVersion = 36
  }
}
```

Upgrading React Native itself is safer than only raising the number. The React Native Upgrade Helper shows the file changes between versions.

## What changes when you target a newer Android

Raising the target turns on newer Android behaviour for your app. Test these after the upgrade:

- **Edge-to-edge.** Android 16 shows apps edge-to-edge with no way to opt out. Check that headers and bottom buttons aren't hidden behind system bars. Use safe-area insets.
- **Permissions and background work.** Check notifications, foreground services, exact alarms and photo access on a real device.
- **Libraries.** Old native libraries may not build with the new SDK. Update them first.

## Checklist

- [ ] Target and compile SDK set to 36
- [ ] All native libraries updated for your Expo or React Native version
- [ ] Tested on an Android 16 device or emulator
- [ ] Screens checked for edge-to-edge layout
- [ ] App also supports 16 KB page sizes (see the related guide)

## Sources

- [Meet Google Play's target API level requirement](https://developer.android.com/google/play/requirements/target-sdk)
- [React Native 0.81 release notes](https://reactnative.dev/blog/2025/08/12/react-native-0.81)
- [Expo BuildProperties](https://docs.expo.dev/versions/latest/sdk/build-properties/)

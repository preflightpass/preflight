Newer Android devices can use a 16 KB memory page size instead of the old 4 KB, and apps with native code have to be built for it. Google Play shows a warning when an app bundle isn't compatible. Google's documentation says that from 1 February 2027, updates that don't support 16 KB page sizes can't be released.

## What the warning looks like

In Play Console, the App bundle explorer or the release page says your app doesn't support 16 KB memory page sizes. On a 16 KB device or emulator, an incompatible app may show a compatibility warning or crash on launch.

## Who is affected

Any app that includes native code, meaning `.so` libraries. That covers almost every React Native and Expo app, because React Native itself and many popular libraries ship native code. Apps written only in Java or Kotlin, with no native libraries, already work.

Google's requirement applies to apps targeting Android 15 (API level 35) and higher, on 64-bit devices.

## Which versions are ready

| Stack | 16 KB ready from |
| --- | --- |
| Expo | SDK 53 with `expo` 53.0.14 or newer, and SDK 54 and later |
| React Native | 0.77 and later |
| Android Gradle Plugin | 8.5.1 or higher |
| NDK | r28 or higher builds 16 KB aligned by default |

Third-party libraries with their own native code also have to be rebuilt by their authors, and one old library is enough to fail the check.

## Fix it in Expo

1. **Upgrade** to Expo SDK 53 (53.0.14 or newer) or later: `npx expo install expo@latest`, then `npx expo install --fix`.
2. **Update native libraries.** `npx expo install --fix` updates the Expo-managed ones. For the rest, look on npm or GitHub for a release with 16 KB support.
3. **Rebuild** with EAS and upload the new bundle.

## Check your build yourself

Before uploading, check the APK or app bundle:

- **Android Studio:** Build > Analyze APK, open the `lib` folder, and look at the Alignment column. Misaligned `.so` files are flagged.
- **Command line:** `zipalign -v -c -P 16 4 your-app.apk` should end with "Verification successful".
- **On a device or emulator:** use an Android 15+ image with 16 KB pages. `adb shell getconf PAGE_SIZE` should print `16384`. Install your release build and run through the main flows.

```bash
# Find which native libraries are in your build
unzip -l app-release.apk | grep "\.so$"
```

When a library fails, its file name usually points to the npm package it came from.

## If a library isn't ready

- Update to the newest version. Many libraries added 16 KB support in 2025.
- Look for an open issue about 16 KB on its GitHub repository.
- Replace it with a maintained alternative if there's no fix.
- For your own native code, as a last resort, rebuild with NDK r28 or add the linker flags Google documents.

Two weeks later, on February 15, 2027, Google Play adds [memory and DEX code limits](/guides/google-play-memory-dex-optimization). Testing both in one release saves a round.

## Checklist

- [ ] Expo SDK 53.0.14+ or React Native 0.77+
- [ ] Every native library updated
- [ ] APK Analyzer shows no alignment warnings
- [ ] Tested on a 16 KB emulator
- [ ] Target API level meets Google Play's current requirement

## Sources

- [Support 16 KB page sizes (Android Developers)](https://developer.android.com/guide/practices/page-sizes)
- [Android 16 KB page sizes in Expo apps](https://github.com/expo/fyi/blob/main/android-16kb-page-sizes.md)

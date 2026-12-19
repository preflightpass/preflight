From February 15, 2027, Google Play measures two new things: how much memory your app uses on real devices, and how much of its Java and Kotlin code (DEX) is shrunk, optimized and obfuscated. Apps with more than 10 MB of DEX code need at least 25% on each available optimization measure. Both the Expo and React Native templates leave R8, the tool that does this, switched off in release builds, so check yours.

## The code rule: 25% for larger apps

| | Apps | Games |
| --- | --- | --- |
| Applies when DEX code is over | 10 MB | 50 MB |
| Shrinking | 25% | 25% |
| Optimization | 25% | 25% |
| Obfuscation | 25% | 25% |

DEX is your compiled Java and Kotlin code, including every native library's Android part. Your JavaScript bundle isn't DEX. A small app can still pass 10 MB once it includes React Native and several SDKs.

You don't need to guess. Upload a build to Play Console, open the **app bundle explorer**, and it shows the DEX size and the percentages for that bundle. Google only evaluates figures that are available for your build.

## Turn on R8 in Expo

Install `expo-build-properties` and add it to your app config:

```json
{
  "expo": {
    "plugins": [
      [
        "expo-build-properties",
        {
          "android": {
            "enableMinifyInReleaseBuilds": true,
            "enableShrinkResourcesInReleaseBuilds": true
          }
        }
      ]
    ]
  }
}
```

The first option turns on R8. The second also removes unused resources, and only works together with the first.

**Check your SDK version too.** The Expo SDK 58 template uses `proguard-android-optimize.txt`. The SDK 55 and 57 templates use `proguard-android.txt`, and Android's documentation says that file contains `-dontoptimize`, which turns the optimization step off. On those versions you can have R8 on and still score low on optimization, so look at the figure in Play Console.

## Turn on R8 in bare React Native

In `android/app/build.gradle`, change the flag the template sets to false:

```groovy
def enableProguardInReleaseBuilds = true
```

Then check that `proguardFiles` points to the optimize version:

```groovy
proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"
```

Older projects may still have `proguard-android.txt` here.

## Test before you ship it

R8 removes code it thinks nobody uses. Code that's only reached by reflection can disappear, and the app then crashes in release builds only. Before you roll out:

1. Build a release version and install it on a real device. A debug build doesn't show these problems.
2. Go through sign-in, purchases, push notifications, maps, camera and anything else that uses a native SDK.
3. If something crashes, look for the missing class in `adb logcat` and add the keep rule from that SDK's documentation. In Expo, use `extraProguardRules` in the same plugin.
4. Release to an internal or closed track first, then roll out in stages.

Your crash reporter also needs the mapping file to show readable stack traces. Play Console picks it up from the app bundle; other services usually have their own upload step.

## The memory rule

Google Play looks at your daily 90th percentile over a rolling seven days in Android vitals. Put simply, nine out of ten measurements should be under the limit. These are the limits for apps; games get more room.

| Device RAM | App open | Background or user-perceived service |
| --- | --- | --- |
| 4 GB | 2 GB | 1 GB |
| 6 GB | 2.25 GB | 1.25 GB |
| 8 GB | 2.25 GB | 1.5 GB |
| 12 GB | 3.25 GB | 1.75 GB |
| 16 GB | 4.25 GB | 2 GB |

Bitmaps have their own limit when the app isn't on screen: 200 MB in the background or in a user-perceived service, and 400 MB when cached. The figures come from phones and tablets on Android 16 and higher, and all your app versions with data count, not only the newest one.

Most apps stay well under these limits. The ones at risk keep many full-size images in memory, play video in lists, or leak memory on every screen change.

## Lower memory use in React Native

- Load images at the size you show them. A 4000 pixel photo in a 200 pixel thumbnail costs the full photo's memory.
- Use a virtualized list for long feeds, not `ScrollView` with hundreds of children.
- Pause and release video players when they leave the screen.
- Clean up listeners, timers and subscriptions in the function your `useEffect` returns.
- Open and close the same screen 20 times and watch memory in the Android Studio profiler. If it keeps climbing, that screen leaks.

## What happens if you miss it

Google says that going over the memory limits or missing the code requirement may affect your app's visibility and publishing capabilities on Google Play. It [first announced them on August 26, 2026](https://android-developers.googleblog.com/2026/08/app-quality-memory-optimization-secure-onboarding.html), and Play Console's deadline list added the DEX details on December 9. Turn on R8 first: it's the bigger job to test.

## How PreflightPass helps

The free PreflightPass scan tells you if R8 is off in your release builds, in Expo config or Gradle. When R8 is on, it looks for settings that cancel part of it: the older `proguard-android.txt` file, `-dontoptimize`, `-dontobfuscate` and `-dontshrink`. It can't measure your DEX size, percentages or memory, which come from Play Console, and it doesn't know which ProGuard file your Expo SDK's template uses. It also covers [target API level](/guides/google-play-target-api-level) and [16 KB page size](/guides/google-play-16-kb-page-size), which are due around the same time. Run it with `npx preflight-dev-mcp scan`. For the other dates, see [every 2027 deadline](/guides/app-store-google-play-2027-deadlines).

## Official sources

- [Google Play: Memory and DEX code optimization](https://support.google.com/googleplay/android-developer/answer/18852573)
- [Google Play: Developer Program Deadlines](https://support.google.com/googleplay/android-developer/table/12921780)
- [Android: Memory usage in Android vitals](https://developer.android.com/google/play/vitals/memory-usage)
- [Android: Enable app optimization](https://developer.android.com/topic/performance/app-optimization/enable-app-optimization)
- [Expo: BuildProperties](https://docs.expo.dev/versions/latest/sdk/build-properties/)

Google Play asks for a sensitive permissions declaration when your app bundle includes a high-risk permission such as `QUERY_ALL_PACKAGES`, `MANAGE_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `USE_EXACT_ALARM`, background location, SMS or call log. You either justify it in the Permissions Declaration Form in Play Console, or remove it from the manifest. In React Native apps these permissions often come from a library, so find where each one came from before deciding.

## How the Permissions Declaration Form works

Play Console checks permissions when you add an app bundle to a release. If the bundle requests a permission that needs a declaration and you haven't provided one, the form appears in the release flow and an alert shows under App content. Until you deal with it, you can't publish any changes to the app, including store listing changes. That includes bundles on internal, closed and open testing tracks.

The form asks for the app's core functionality, instructions for the reviewer, a video demonstration (YouTube link preferred) and sign-in details if the feature is behind a login. Google says the review can take up to several weeks, during which the release is pending. If you need to ship urgently, Google's advice is to remove the permission and roll out a new release, which only gets the standard review.

## The permissions Google restricts

| Permission | Allowed when | Usual alternative |
| --- | --- | --- |
| `QUERY_ALL_PACKAGES` | The core purpose needs to see any and all installed apps: device search, antivirus, file managers, browsers | `<queries>` entries for the specific packages or intents you need |
| `MANAGE_EXTERNAL_STORAGE` | File managers, backup and restore, antivirus, document management and a few similar core uses | Storage Access Framework, MediaStore, app-specific storage |
| `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO` | Apps targeting Android 13+ whose core function needs broad photo or video access, such as gallery apps | The Android photo picker or another system picker |
| `USE_EXACT_ALARM` | Alarm and timer apps, and calendar apps that show event notifications | `SCHEDULE_EXACT_ALARM`, which the user grants, or inexact alarms |
| `ACCESS_BACKGROUND_LOCATION` | Background location is core to the app and gives the user clear benefit | Foreground location while the app is visible |
| SMS and Call Log groups (`READ_SMS`, `SEND_SMS`, `RECEIVE_SMS`, `READ_CALL_LOG` and others) | The app is the default SMS, Phone or Assistant handler | SMS Retriever API for one-time codes, manual entry |

A few details from Google's policy pages:

- For photo and video access, a custom picker doesn't qualify by itself. You still have to explain why the Android photo picker isn't enough. Full compliance with this policy has been mandatory since May 28, 2025.
- `SCHEDULE_EXACT_ALARM` isn't pre-granted on fresh installs of apps targeting Android 13 or higher, and the user can revoke it, so check `canScheduleExactAlarms()` before scheduling.
- Apps that aren't the default SMS, Phone or Assistant handler may not declare the SMS or Call Log permissions in the manifest at all, even as placeholders.
- Background location needs a declaration for one feature, a short video, a privacy policy and an in-app prominent disclosure before the runtime prompt. See [Google Play prominent disclosure](/guides/google-play-prominent-disclosure).
- Location rules change on January 27, 2027: apps targeting Android 17 (API 37+) must use the Android location button for one-time or infrequent location requests, and `ACCESS_FINE_LOCATION` will need a Play Console declaration explaining why coarse location or the location button isn't enough. `READ_CONTACTS` gets a similar rule on the same day. See [Google Play contacts and location rules for 2027](/guides/google-play-contacts-location-permissions-2027).

## Find which library added a permission

The permissions in your final app come from the merged manifest: your own `AndroidManifest.xml` plus the manifest of every Android library in `node_modules`. A permission you never wrote can still end up in the bundle.

Check the built bundle or APK first, since that's what Google sees:

```bash
# Android App Bundle from EAS or Gradle
bundletool dump manifest --bundle app-release.aab | grep uses-permission

# APK
aapt dump permissions app-release.apk
```

Then find the source. Search the library manifests:

```bash
grep -rl --include=AndroidManifest.xml "QUERY_ALL_PACKAGES" node_modules
```

In a bare project, or after `npx expo prebuild -p android`, open the `android` folder in Android Studio, open `app/src/main/AndroidManifest.xml` and click the Merged Manifest tab. It shows the merged result and which manifest each element came from.

Don't forget Expo config plugins. Some plugins add permissions through `app.json` options, such as `isAndroidBackgroundLocationEnabled` in the expo-location plugin, which adds `ACCESS_BACKGROUND_LOCATION`.

## Remove a permission in Expo

Expo's docs say the only way to remove a permission added by a library's own `AndroidManifest.xml` is `android.blockedPermissions` in your app config, using the full permission name:

```json
{
  "expo": {
    "android": {
      "blockedPermissions": [
        "android.permission.QUERY_ALL_PACKAGES",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.ACCESS_BACKGROUND_LOCATION"
      ]
    }
  }
}
```

Rebuild with EAS and check the new bundle with `bundletool` again. Block only what you don't use: removing a permission a feature needs breaks that feature at runtime.

## Remove a permission in bare React Native

Add `tools:node="remove"` to a `uses-permission` entry in `android/app/src/main/AndroidManifest.xml`. The `xmlns:tools` namespace has to be declared on the `manifest` element:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.QUERY_ALL_PACKAGES" tools:node="remove" />
    <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" tools:node="remove" />
    <uses-permission android:name="android.permission.USE_EXACT_ALARM" tools:node="remove" />

</manifest>
```

If you removed `QUERY_ALL_PACKAGES` and still need to open specific apps, such as a maps app or WhatsApp, declare them in a `<queries>` block instead.

## After you remove it

The old bundle still counts. Google reviews bundles on every active track, so roll out the new release on each track with the old version under "Not included", or deactivate tracks you no longer use. If the app was already rejected or removed, see [app removed from Google Play](/guides/google-play-app-removed-suspended). Update your [Data safety form](/guides/google-play-data-safety) if the data you collect changed, and check your [target API level](/guides/google-play-target-api-level), since several of these rules depend on it.

## How PreflightPass helps

PreflightPass is a local MCP server for Expo and React Native apps. Its `android-sensitive-permissions` rule lists the restricted permissions declared in your `app.json` and `AndroidManifest.xml`, skips ones you've removed with `blockedPermissions` or `tools:node="remove"`, and says what each one needs. `android-contacts` covers `READ_CONTACTS`, `location-always` flags background location setup and `android-target-sdk` checks your target API level. Permissions added only by a library manifest still need the merged manifest check above. Install it with `claude mcp add preflight -- npx -y preflight-dev-mcp` and run `scan_project`. The scan is free.

## Official sources

- [Permissions and APIs that Access Sensitive Information](https://support.google.com/googleplay/android-developer/answer/16558241)
- [Declare permissions for your app](https://support.google.com/googleplay/android-developer/answer/9214102)
- [Expo: Permissions guide](https://docs.expo.dev/guides/permissions/)
- [Android: Manage manifest files](https://developer.android.com/build/manage-manifests)

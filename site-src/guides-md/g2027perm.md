From January 27, 2027, Google Play limits `READ_CONTACTS` and precise location. Apps targeting Android 17 (API level 37) or higher should use the Android Contact Picker and the Android location button unless a core feature really needs more, and have to justify broader access in a Play Console declaration. If your app still targets API 36, the Android 17 parts don't apply to you yet, but they will when you raise your target.

## What changes and who it affects

| Permission | New rule | Applies to |
| --- | --- | --- |
| `READ_CONTACTS` | Only if the Contact Picker isn't enough for a core feature, with a declaration | Apps targeting API 37 or higher |
| `ACCESS_FINE_LOCATION`, one-time use | Use the Android location button | Apps targeting API 37 or higher |
| `ACCESS_FINE_LOCATION`, anything else | Only if the location button and coarse location can't support the feature, with a declaration | Coarse location is an alternative on all versions; the button from API 37 |
| `READ_CALL_LOG` | Verifying an account by phone call is no longer an accepted reason | All apps that use it |
| Foreground service for geofencing | No longer an approved use; use the Geofence API | Apps that do this |

Google said it would start prompting developers whose apps carry `READ_CONTACTS` in September 2026, so you may already see a notice in Play Console.

## Contacts: do you still need READ_CONTACTS?

Google's guidance splits it roughly like this:

- **Usually not allowed:** picking a contact to invite, refer, share a file with or send money to. The picker covers these.
- **Can qualify:** contact managers, dialers and messaging apps, caller ID and spam blocking, contact backup, and features that find which contacts already use your app.

Building your own contact list screen isn't a reason to keep the permission. Google says a custom picker doesn't qualify.

### In Expo

The `expo-contacts` config plugin adds both `READ_CONTACTS` and `WRITE_CONTACTS` to your Android manifest. So an app that only opens a picker still ends up declaring them.

If you only let people choose a contact, test your flow with the permissions blocked:

```json
{
  "expo": {
    "android": {
      "blockedPermissions": [
        "android.permission.READ_CONTACTS",
        "android.permission.WRITE_CONTACTS"
      ]
    }
  }
}
```

Expo's changelog for `expo-contacts` 59 adds two things made for this rule: `Contact.pickDetails`, which returns chosen fields without the contacts permission, and a `readContactsAndroid` plugin option that keeps `READ_CONTACTS` out of the manifest. SDK 59 was still on npm's `next` tag on December 19, 2026, so check the version you're on.

### In bare React Native

On Android 17 and higher, open the picker with the `ContactsPickerSessionContract.ACTION_PICK_CONTACTS` intent. You name the fields you want, such as phone or email, and receive only what the user selects. Then remove the permission from the manifest with `tools:node="remove"`.

## Location: coarse, button or fine?

Start from the smallest one that works:

1. **Coarse location** is enough for weather, city-level content and most "near me" lists.
2. **The location button** fits one-time precise actions: filling in a delivery address, a check-in, or sending your position once.
3. **Fine location** is for features that need precise location over time, such as navigation, delivery tracking or recording a run. This is the one that needs the declaration.

`expo-location` declares both coarse and fine location in its own manifest. If coarse is enough for you, block the fine one:

```json
{
  "expo": {
    "android": {
      "blockedPermissions": ["android.permission.ACCESS_FINE_LOCATION"]
    }
  }
}
```

The location button comes from an Android Jetpack library that Google still marks as experimental. It needs the `USE_LOCATION_BUTTON` permission, and an app that uses only the button adds `android:usesPermissionFlags="onlyForLocationButton"` to its `ACCESS_FINE_LOCATION` entry. We didn't find support for it in `expo-location` as of December 19, 2026, so for now it means native code.

## How to write the declaration

Reviewers compare your answer with the app, so describe a screen they can open. Say which feature needs the permission, what breaks without it, and why the smaller option isn't enough.

> Feature: Run tracking. The app records the user's route from the Start button until they press Stop and shows distance and pace. Coarse location only gives an approximate area, so it can't draw a route. The location button gives access for a single moment, and a run lasts 20 to 60 minutes. To test: sign in with the account below, open Run, tap Start.

Replace the details with your own. If you use location in the background, you also need the separate [background location declaration and prominent disclosure](/guides/google-play-prominent-disclosure).

## Check your app in ten minutes

1. Find your target: look for `targetSdkVersion`, or check your Expo SDK. Expo SDK 58 targets API 36 by default.
2. List what your built app really declares, including permissions added by libraries: see [sensitive permissions](/guides/google-play-sensitive-permissions).
3. For each of contacts, fine location and call log, name the screen that uses it. No screen means remove it.
4. Update your [Data safety form](/guides/google-play-data-safety) if you stop collecting something.

## How PreflightPass helps

The free PreflightPass scan lists restricted Android permissions in your `app.json` and `AndroidManifest.xml`, such as call log and background location, and checks your target API level. It also tells you if your app declares `READ_CONTACTS`, including when `expo-contacts` adds it for you, and whether your code reads the address book or only opens a picker. It doesn't yet check fine location against the new Android 17 rules, so use the steps above for that. Run it with `npx preflight-dev-mcp scan`. For the other dates, see [every 2027 deadline](/guides/app-store-google-play-2027-deadlines).

## Official sources

- [Google Play: Developer Program Deadlines](https://support.google.com/googleplay/android-developer/table/12921780)
- [Google Play: Preview of the updated permissions policy](https://support.google.com/googleplay/android-developer/answer/16909972)
- [Google Play: Restricted permissions with minimum scope alternatives](https://support.google.com/googleplay/android-developer/answer/16935362)
- [Android: Contact picker](https://developer.android.com/about/versions/17/features/contact-picker)
- [Android: Location button](https://developer.android.com/guide/topics/permissions/private-alternatives/location-button)
- [Expo: Contacts](https://docs.expo.dev/versions/latest/sdk/contacts/)

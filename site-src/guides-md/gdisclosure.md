A Google Play prominent disclosure is an in-app screen that tells the user what personal or sensitive data your app collects, how it's used, and whether it's shared. You show it right before the Android permission prompt or consent request. Google requires it when the data use might surprise the user, and location collected in the background is one of the cases Google names.

## When the prominent disclosure and consent requirement applies

The requirement is part of Google Play's User Data policy. It applies when your app's access, collection, use or sharing of personal and sensitive data may not be within what the user expects from the feature. Google's own example is data collected in the background while the user isn't using the app.

Google's policy and help pages name these cases:

- Location in the background (`ACCESS_BACKGROUND_LOCATION`)
- The list of installed apps (`QUERY_ALL_PACKAGES` and similar)
- Contacts and phone book data
- Call log and SMS data
- Screen recording
- The Accessibility Service API
- SDKs that collect personal and sensitive data by default

The SDK point matters for React Native apps. If an SDK in your app collects this kind of data by default, Google can ask you for evidence that your app meets the requirement, and you have 2 weeks to provide it unless the request gives you longer.

## What the disclosure must contain

The User Data policy says the in-app disclosure:

- Must be inside the app, not only in the store description or on a website
- Must appear during normal use of the app, without the user going into a menu or settings
- Must describe the data being accessed or collected
- Must explain how the data is used and shared
- Can't only be placed in a privacy policy or terms of service
- Can't be combined with other disclosures unrelated to personal and sensitive data

The consent request that follows must be clear, must need an affirmative action such as tapping a button or ticking a box, and must not treat tapping away, Back or Home as consent. Auto-dismissing or expiring messages don't count. And you can't start collecting until the user has granted consent.

## Background location disclosure rules

Google's background location help page adds specific wording rules. The disclosure must:

- Include the word "location"
- Say it happens in the background, using one of these phrases: "background", "when the app is closed", "always in use" or "when the app is not in use"
- List every feature that uses location in the background
- Say "used to provide ads", "support advertising" or "support ads" if location is also used for ads

Google recommends this format:

```
[This app] collects location data to enable [feature], [feature], and [feature]
even when the app is closed or not in use.
```

For background location, the same page says the disclosure itself doesn't need an "accept" button, because consent comes from the runtime permission prompt that follows. Google's best practices page still recommends two choices, such as "Agree" and "Not now", so the user can decline and you can ask again later.

Background location also needs a Permissions Declaration Form in Play Console (App content > Sensitive app permissions > Location permissions). You declare one feature only, and attach a short video showing the feature, the disclosure and the runtime prompt. Google recommends 30 seconds or less. See [Google Play sensitive permissions](/guides/google-play-sensitive-permissions).

From January 27, 2027, precise location has its own rules for apps targeting Android 17. See [contacts and location rules for 2027](/guides/google-play-contacts-location-permissions-2027).

## Example prominent disclosure text

For a running app that tracks routes:

```
Location access

RunLog collects location data to record your route and distance during a run,
even when the app is closed or not in use.

Your location is sent to our servers so you can see past runs on any device.
We don't share it with advertisers.

[Not now]   [Agree]
```

The first sentence follows Google's format. The second explains where the data goes, which the policy also asks for.

## React Native example with expo-location

The disclosure is a normal screen or modal that runs before any `request...PermissionsAsync` call. Only call the permission API after the user taps Agree.

```tsx
import { useState } from 'react';
import { Modal, View, Text, Pressable, Linking } from 'react-native';
import * as Location from 'expo-location';

export function useBackgroundLocationConsent() {
  const [visible, setVisible] = useState(false);

  async function start() {
    const fg = await Location.getForegroundPermissionsAsync();
    const bg = await Location.getBackgroundPermissionsAsync();
    if (fg.granted && bg.granted) return true;
    setVisible(true); // show the disclosure first, never the system prompt
    return false;
  }

  async function onAgree() {
    setVisible(false);
    const fg = await Location.requestForegroundPermissionsAsync();
    if (!fg.granted) return false;
    // On Android 11+ this opens the system screen where the user picks "Allow all the time"
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (!bg.granted && !bg.canAskAgain) Linking.openSettings();
    return bg.granted;
  }

  const disclosure = (
    <Modal visible={visible} transparent animationType="fade">
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0008' }}>
        <View style={{ backgroundColor: '#fff', borderRadius: 12, padding: 20 }}>
          <Text style={{ fontSize: 18, fontWeight: '600' }}>Location access</Text>
          <Text style={{ marginTop: 12 }}>
            RunLog collects location data to record your route and distance during a run,
            even when the app is closed or not in use.
          </Text>
          <Text style={{ marginTop: 8 }}>
            Your location is sent to our servers so you can see past runs on any device.
            We don't share it with advertisers.
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20, gap: 16 }}>
            <Pressable onPress={() => setVisible(false)}><Text>Not now</Text></Pressable>
            <Pressable onPress={onAgree}><Text style={{ fontWeight: '600' }}>Agree</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );

  return { start, disclosure };
}
```

Call `start()` when the user taps "Start run", not on app launch, and render `disclosure` in that screen. If the user picks Not now, keep the feature usable in the foreground or explain what won't work. Google's permissions policy expects you to accommodate users who decline.

For background location to work in an Expo build, enable it in the expo-location config plugin:

```json
{
  "expo": {
    "plugins": [
      ["expo-location", { "isAndroidBackgroundLocationEnabled": true }]
    ]
  }
}
```

That option adds `ACCESS_BACKGROUND_LOCATION` to the manifest, which is what makes Play Console ask for the declaration. If you don't need background location, leave it off.

## Checklist

- [ ] Disclosure appears in normal app flow, right before the permission prompt
- [ ] It names the data, the feature, how it's used and whether it's shared
- [ ] Background location text includes "location" and "even when the app is closed or not in use"
- [ ] It isn't merged with terms of service or other notices
- [ ] Declining doesn't break the app
- [ ] The declaration video shows the disclosure and the runtime prompt

## How PreflightPass helps

PreflightPass is a local MCP server for Expo and React Native apps. Its `permission-timing` rule flags permission requests that fire when a screen opens instead of after a user action, `permission-denied-path` checks that the app handles a denied permission, and `location-always` flags background location. Install it with `claude mcp add preflight -- npx -y preflight-dev-mcp` and run `scan_project`. If Google already rejected the app, paste the message into `explain_rejection`. For removals, see [app removed from Google Play](/guides/google-play-app-removed-suspended). The scan is free; the reply draft from `explain_rejection` comes with a [Ship Pass or Pro](/#pricing).

## Official sources

- [User Data policy: Prominent Disclosure & Consent Requirement](https://support.google.com/googleplay/android-developer/answer/10144311)
- [Understanding location in the background permissions](https://support.google.com/googleplay/android-developer/answer/9799150)
- [Best practices for prominent disclosure and consent](https://support.google.com/googleplay/android-developer/answer/11150561)
- [expo-location](https://docs.expo.dev/versions/latest/sdk/location/)

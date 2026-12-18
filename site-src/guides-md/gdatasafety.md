The Data safety section is the form in Play Console where you describe what data your app collects and shares, and Google shows it on your store listing. A rejection or policy warning about it usually means Google saw data leaving your app that the form doesn't mention, or the form is missing something required, such as a privacy policy.

## What the warning looks like

In Play Console you'll see a policy status or email mentioning "User Data policy" and "Data safety section", often saying the declaration is inaccurate or incomplete. Sometimes Google names the data type, for example "Device or other IDs" or "Approximate location", and sometimes the SDK that collected it.

## Who has to fill it in

Every app on Google Play, including apps on closed, open and production testing tracks. Apps that are only on internal testing are exempt. An app that collects nothing still has to complete the form and add a privacy policy link.

## Collected or shared?

| Term | Counts | Doesn't count |
| --- | --- | --- |
| **Collected** | Data sent off the device by your code, an SDK, or a WebView your app controls | Data processed only on the device; data end-to-end encrypted so you can't read it |
| **Shared** | Data passed to a third party, including another app on the device | Transfers to a service provider working only for you; legally required transfers; transfers the user starts or agrees to; fully anonymized data |

Data held in memory only to answer a request and then thrown away can be declared as processed ephemerally. You still list it in the form, but Google leaves it out of the public section. If you use it for ads or profiles, it no longer qualifies.

## SDKs are your responsibility

You have to declare the data that SDKs in your app collect or share. Typical examples:

| SDK | Data it commonly collects |
| --- | --- |
| Firebase Analytics / Google Analytics | App interactions, device or other IDs |
| Crashlytics, Sentry, Bugsnag | Crash logs, diagnostics, device IDs |
| AdMob and other ad networks | Device or other IDs (advertising ID), approximate location, app interactions |
| RevenueCat | Purchase history, user IDs |
| Expo Notifications (via Firebase Cloud Messaging) | Device or other IDs (push token) |
| AI APIs you call with user text or photos | Messages, photos, or other user content |

Check each SDK's own Data safety guidance. Google Play's SDK Index links to many of them.

## Fix it step by step

1. **List every SDK in the app.** Go through `package.json` and anything that adds native code, including analytics that came with a template.
2. **Look up what each one collects** in its Data safety documentation.
3. **Add your own data**: account email, name, uploaded photos, messages sent to your server or to an AI API.
4. **Fill in the purposes accurately**: app functionality, analytics, advertising, fraud prevention, account management.
5. **Answer the security questions.** Is data encrypted in transit? With HTTPS, yes. Can people request deletion? If your app has accounts, it should offer deletion in the app and through a web link.
6. **Check the advertising ID declaration.** If you target Android 13 or higher and use the advertising ID, the `AD_ID` permission and your Data safety answers must match.
7. **Submit the form**, then send the app for review again if an update was rejected.

## Remove what you don't use

If you don't need an SDK, removing it is the easiest fix. Unused analytics or ad SDKs left over from a template make the form longer and the review harder.

```bash
npx expo install --check     # see outdated or unused packages
npm ls --depth=0             # list what is actually installed
```

## Checklist

- [ ] Every SDK's data is in the form
- [ ] Data sent to AI APIs is declared as user content
- [ ] Privacy policy link works and matches the form
- [ ] Deletion is offered in the app and by web link if you have accounts
- [ ] Advertising ID answer matches whether you use it

## Sources

- [Provide information for Google Play's Data safety section](https://support.google.com/googleplay/android-developer/answer/10787469)

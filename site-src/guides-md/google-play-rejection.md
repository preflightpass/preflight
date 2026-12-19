Google sends a rejection by email and shows it in Play Console under Policy status. The notice names the policy, lists the version codes it applies to, and for Data safety problems often names the SDK it thinks is collecting data. Until every listed issue is fixed, you can't publish that release.

On Google Play, few rejections are about bugs. Most are about configuration or declarations: the target API level is too old, the Data safety form leaves out an SDK, a permission is used without a declaration, or the app asks for location without explaining why first. New personal developer accounts also have to get through a closed test before they're allowed into production.

## What a Google Play rejection looks like

The email and the Policy status page tell you:

- which policy the app broke, for example Data safety, Permissions, Target API level, Store listing or User-generated content
- which tracks and version codes are affected (fix all of them; fixing one doesn't clear the others)
- for Data safety, the SDKs or data types Google detected
- in some cases a deadline, after which the app can be removed

Check what kind of notice you have. A rejected update, an app removed from Play, and a refused production access application each need a different response. In all three cases, uploading the same bundle again won't help.

## Common Google Play rejection reasons

| Reason | Policy | What usually causes it | Guide |
| --- | --- | --- | --- |
| Target API level too old | Target API level | `targetSdkVersion` below 36, often from an older Expo SDK | [Target API level 36](/guides/google-play-target-api-level) |
| Native code not ready for 16 KB pages | 16 KB page size | Older React Native or native libraries built for 4 KB pages | [16 KB page size](/guides/google-play-16-kb-page-size) |
| Data safety form doesn't match the app | User Data | An analytics, crash reporting, ads or auth SDK that isn't declared | [Data safety](/guides/google-play-data-safety) |
| Sensitive permission without a declaration | Permissions | SMS, call log, background location, all files access, exact alarms, package visibility | [See below](#sensitive-permissions-and-prominent-disclosure) |
| No prominent disclosure | User Data | Location or other personal data collected without an in-app explanation first | [See below](#sensitive-permissions-and-prominent-disclosure) |
| No account deletion | User Data | Sign-up in the app but no delete option and no web deletion page | [Account deletion](/guides/app-store-guideline-5-1-1-v-account-deletion) |
| Production access refused | Testing requirements | Closed test with fewer than 12 testers for 14 days, or testers who didn't use the app | [Production access](/guides/google-play-production-access) |
| Listing breaks metadata rules | Store listing | "Best", "#1" or "free" in the title, keyword lists, misleading screenshots | [See below](#store-listing-payments-and-user-generated-content) |
| Public user content with no moderation | User-generated content | Posts or chat with no report or block option | [See below](#store-listing-payments-and-user-generated-content) |
| Digital goods sold outside Play billing | Payments | Stripe or a web checkout for digital features, outside the regions where alternative billing is allowed | [See below](#store-listing-payments-and-user-generated-content) |
| Reviewer can't get in | App access | Login required but no working credentials in Play Console | [See below](#account-deletion-privacy-policy-and-app-access) |
| Privacy policy missing or unusable | User Data | No URL in Play Console, or a link that's broken, behind a login, or a PDF | [See below](#account-deletion-privacy-policy-and-app-access) |

Google also rejects apps for impersonation, for crypto or financial features without the right account type and licenses, and for near-duplicate apps. A person reviews those, not an automated check, so be ready to explain your licenses and what your app does differently.

## The main rejections in more detail

### Target API level and 16 KB pages

Since 31 August 2026, new apps and updates have to target Android 16 (API level 36). In a bare project, check `targetSdkVersion` in `android/app/build.gradle`. In Expo, you can set it with the `expo-build-properties` plugin in `app.json`:

```json
{
  "expo": {
    "plugins": [
      ["expo-build-properties", { "android": { "targetSdkVersion": 36 } }]
    ]
  }
}
```

Raising the number is the quick fix. The lasting one is upgrading the Expo SDK and testing the edge-to-edge and permission changes that come with Android 16.

Native code also has to work on devices that use 16 KB memory pages. Google's documentation says updates without 16 KB support can't be released from 1 February 2027. Expo SDK 53 (from 53.0.14) and React Native 0.77 and later support it, but individual native libraries may not.

### Data safety form

Google treats data collected by an SDK in your app as data your app collects. If you ship Firebase Analytics, Sentry, an ads SDK or RevenueCat, the form has to declare the data types they collect, whether they're shared, and why. A missing SDK is the usual cause of an "Invalid Data safety form" notice. The email often names the SDK, so start with that one.

If an SDK in the list is one you no longer use, remove the dependency instead of declaring it.

### Sensitive permissions and prominent disclosure

Some Android permissions need a declaration in Play Console and a core feature that depends on them: SMS and call log, background location, all files access, package visibility, accessibility services, exact alarms, and broad photo and video access. Libraries often add these to the manifest without you noticing, so read the merged manifest and remove what you don't need. In Expo, `android.blockedPermissions` in `app.json` removes a permission that a library added.

Background location and other sensitive data also need a prominent disclosure: a screen in the normal flow of the app, before the system prompt, that says what you collect and why, with a way to decline. What it says has to match your Data safety answers.

### Account deletion, privacy policy and app access

If people can create an account, Play requires a way to delete it inside the app and a web page where they can ask for deletion without reinstalling. Add the web link in Play Console under Data deletion.

The privacy policy URL in Play Console has to open a public web page: no login, no geo-blocking, and not a PDF. Link the same policy from inside the app.

If the app needs a login, put working credentials under App content > App access. Use an account that has realistic data in it. If login only works with one-time codes, give the reviewer a fixed code or another way in.

### Production access for new personal accounts

Personal developer accounts created after 13 November 2023 have to run a closed test with at least 12 testers, opted in for 14 days in a row, before applying for production. Google also looks at whether the testers used the app. If you're refused, keep the test running, ship an update based on tester feedback, and explain in the next application where the testers came from and what changed.

### Store listing, payments and user-generated content

The title and short description can't contain ranking or price claims like "best", "#1" or "free", and the full description can't be a list of keywords or user testimonials. Screenshots have to show the app.

Digital goods and subscriptions used inside the app have to go through Google Play's billing system, apart from the regions and programs where Google allows alternative billing. A Stripe link for unlocking features in the app will be flagged.

If people can see each other's content, including shared AI output, the app needs reporting, blocking and filtering, a published moderation contact, and a content rating that matches.

## Fixing the problem and resubmitting

1. Read the whole email and the Policy status page, and write down each policy and version code.
2. Fix each one in code or config.
3. If you added or removed SDKs, update the Data safety form and the advertising ID declaration.
4. Build a new release and test it. For 16 KB pages, use an Android 15 or newer emulator image with 16 KB pages; `adb shell getconf PAGE_SIZE` should print `16384`.
5. Upload the new bundle to every affected track. The rejected bundle can't be published.
6. Check the pre-launch report and Policy status before rolling out.

Google Play has more changes coming, including [contacts and location rules](/guides/google-play-contacts-location-permissions-2027) on January 27 and [memory and DEX limits](/guides/google-play-memory-dex-optimization) on February 15. See [every 2027 deadline](/guides/app-store-google-play-2027-deadlines).

## Appealing a Google Play rejection

If you've fixed a real problem, the new release is usually all you need. If you think Google got it wrong, use the appeal link in the email or in Play Console. Name the policy and version code, explain what the app does and why it complies, and attach evidence such as screenshots, a video or the relevant config. Keep it about the policy you were cited for.

Removals and policy strikes have their own appeal process and deadlines, listed in the email.

## Before you upload

- `targetSdkVersion` is 36, and native libraries support 16 KB pages.
- Every SDK that collects data is in the Data safety form.
- The merged manifest has no permissions you don't use.
- A disclosure screen appears before any background location or sensitive data request.
- Accounts can be deleted in the app and through a web page.
- Working demo credentials are in App access.
- The title and short description have no promotional words.
- On a new personal account, the 14-day closed test is planned in advance.

## Checking your project before Google does

PreflightPass is an MCP server for Expo and React Native that runs on your machine. It checks the target SDK, 16 KB readiness, manifest permissions, cleartext traffic, account deletion, paywall terms and the SDKs that need to be in your Data safety form, and drafts the form answers for you. The scan is free; the form drafts come with a [Ship Pass or Pro](/#pricing).

```
claude mcp add preflight -- npx -y preflight-dev-mcp
```

Ask your agent to run preflight on the project. Nothing is uploaded during a scan.

For iOS, see the [App Store rejection guide](/app-store-rejection).

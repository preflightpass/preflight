An AI-generated app gets rejected under the same guidelines as any other app, because Apple and Google review the app you submit, whatever tool wrote it. What changes is where the gaps are. Code generators like Cursor, Bolt and Lovable aim at a working preview or dev build, so the problems show up in the release build, the store listing and the privacy rules a preview never exercises.

## Why a vibe coded app passes in preview and fails review

A preview runs with your local `.env` and your test account. The reviewer gets a production build on a real device and signs in with the account in your review notes. Each section below is a gap between the two.

## 4.3 spam: the app looks like a template

Ask for "a habit tracker" and you get the layout and wording everyone else asking got. Guideline 4.3(b) says Apple won't accept apps that are "indistinguishable from what's already widely available" in saturated categories unless they offer a meaningfully different experience.

Put the one feature that sets your app apart on the first screen, rewrite the generated copy, and rebuild the first screenshots around that feature. The full fix is in [Guideline 4.3 spam](/guides/app-store-guideline-4-3-spam).

## 2.1 crash on launch from missing environment variables

Guideline 2.1(a) says Apple will "reject incomplete app bundles and binaries that crash or exhibit obvious technical problems". A frequent cause in generated Expo apps: the API URL or Supabase key lives in a local `.env` file. Expo's docs point out that `.env` files are usually not committed, so they aren't available to EAS Build on a remote server. The release build starts with `undefined` and the first network call fails.

Set the values for the production environment in EAS (`eas env:create`), and fail loudly when one is missing instead of crashing later:

```ts
// lib/config.ts
const apiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiUrl) {
  throw new Error('EXPO_PUBLIC_API_URL is not set for this build');
}

export const config = { apiUrl };
```

Reference each variable as `process.env.EXPO_PUBLIC_NAME` with dot notation. Expo only inlines that exact form; destructuring from `process.env` doesn't work. Test a production build from TestFlight on a real device before you submit. More in [Guideline 2.1 app completeness](/guides/app-store-guideline-2-1-app-completeness).

## Placeholder content left from the scaffold

The same guideline says "placeholder text, empty websites, and other temporary content should be scrubbed before submission." Generated projects tend to carry sample users, "Lorem ipsum", "Coming soon" tabs and a privacy policy URL that goes nowhere.

## Hardcoded premium flags

Generated code often unlocks premium with something like `const isPro = true` to make testing easy. If that ships, the reviewer never sees the paywall. Guideline 2.1(b) requires in-app purchases to be "visible to the reviewer and functional", and 3.1.1 says paid features must be unlocked through in-app purchase. Read the entitlement from your purchase library or backend, and remove any debug unlock before the production build.

## Exposed API keys in the bundle

Expo's documentation warns that `EXPO_PUBLIC_` variables "will be visible in plain-text in your compiled application." A generated app that calls OpenAI directly from the client usually puts a key starting with `sk-` in one of those variables or in the source. Anyone with the app binary can pull it out and spend on your account.

No guideline names this, but fix it anyway: move the call to your own server, keep the key there, and rotate the one that shipped.

```bash
grep -rnE "sk-[A-Za-z0-9_-]{20,}|sk_live_|service_role" app src components lib --include=*.{ts,tsx,js,jsx}
```

## Missing account deletion

If people can create an account in your app, Apple's guideline 5.1.1(v) says you "must also offer account deletion within the app." Google Play's User Data policy has the same requirement and adds a web link where people can request deletion, which you enter in the Data safety form. Generated auth flows usually include sign up and sign out, and stop there. See [Guideline 5.1.1(v) account deletion](/guides/app-store-guideline-5-1-1-v-account-deletion).

## AI consent under guideline 5.1.2

Since November 2025, guideline 5.1.2(i) says you must disclose where personal data is shared with third parties, "including with third-party AI", and get explicit permission first. Sending prompts or photos to a provider with no consent screen falls under it. The consent screen and code are in [Guideline 5.1.2 data use and sharing](/guides/app-store-guideline-5-1-2-data-use-sharing).

## Vague purpose strings

Generated configs keep defaults like "Allow $(PRODUCT_NAME) to access your camera". Guideline 5.1.1(ii) asks for purpose strings that describe your use of the data completely. Write what the app does with it, in `ios.infoPlist` or the library's config plugin. If App Store Connect emails you ITMS-90683, see [ITMS-91061 and ITMS-90683](/guides/app-store-itms-91061-90683).

## Checks before you submit an AI-built app

- [ ] A production build installed from TestFlight or an internal testing track opens and loads data on a real device.
- [ ] Every `EXPO_PUBLIC_` variable has a value in the production environment.
- [ ] No secret keys in the source or in `EXPO_PUBLIC_` variables.
- [ ] No lorem ipsum, TODO, sample users, coming soon tabs or `localhost` URLs.
- [ ] The paywall appears for a new account, and purchases work in the sandbox.
- [ ] Account deletion is reachable from Settings.
- [ ] AI features ask for consent before the first request.
- [ ] Each purpose string says what the app does with the data.
- [ ] The first screen after sign-in shows what makes the app different.
- [ ] The review notes include a demo account with data already loaded.

```bash
grep -rniE "lorem|ipsum|todo|coming soon|isPro *= *true|localhost|127\.0\.0\.1" app src components lib --include=*.{ts,tsx,js,jsx}
```

For the wider list of App Store and Google Play rejections, see [App Store rejection](/app-store-rejection) and [React Native App Store rejection](/react-native-app-store-rejection).

## Check it with PreflightPass

PreflightPass is an MCP server that runs locally in the same AI assistant you build with. Install it with `claude mcp add preflight -- npx -y preflight-dev-mcp`. `scan_project` runs rules for these gaps, including `exposed-secrets`, `hardcoded-unlock`, `placeholder-content`, `dev-urls`, `account-deletion`, `ai-data-consent`, `ios-purpose-strings` and `review-demo-account`. `mock_review` gives your assistant a reviewer's brief and rubric to test the app against, and `review_packet` drafts the review notes, demo account details, a checklist and a recording script. The scan is free; `mock_review` and `review_packet` come with a [Ship Pass or Pro](/#pricing).

## Official sources

- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Environment variables in Expo](https://docs.expo.dev/guides/environment-variables/)
- [Environment variables in EAS](https://docs.expo.dev/eas/environment-variables/)
- [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)

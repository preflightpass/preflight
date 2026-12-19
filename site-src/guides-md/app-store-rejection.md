When App Review rejects a build, you get a message in App Store Connect that names a guideline, says what the reviewer saw, and sometimes attaches a screenshot or a crash log. Start with the guideline number. It tells you whether you need a new build, a change to the listing, or only a reply.

Most rejections come from the same handful of problems: a demo account that doesn't sign in, a paywall without its terms, a vague permission prompt, or a crash that only shows up in the release build. This page goes through them in the order you're most likely to meet them, with the fix for a React Native or Expo app.

## What an App Store rejection looks like

Open App Store Connect, then your app, then the Resolution Center under App Review. The message usually has a heading such as "Guideline 3.1.2 - Business - Payments - Subscriptions", a sentence or two about what the reviewer found ("The app did not include a functional link to the Terms of Use (EULA)"), and sometimes a screenshot, video or crash log. Look at the attachment before you touch any code. It often shows the exact screen where the reviewer got stuck.

The type of rejection decides what you do next:

| Type | What happened | What to do |
| --- | --- | --- |
| Binary rejection | The reviewer hit a crash, a broken flow or an unfinished feature in the build | Fix it and upload a new build |
| Metadata rejection | The name, subtitle, keywords, screenshots or description break Guideline 2.3 | Edit the listing in App Store Connect and resubmit; the build can usually stay |
| Information needed | The reviewer wants an answer, a video or working login details | Reply in the Resolution Center, answering each point in order |
| In-app purchases not found | Products aren't attached to the version, aren't ready, or the Paid Apps Agreement isn't active | Fix the product setup in App Store Connect, then resubmit |

## Common App Store rejection reasons

| Reason | Guideline | What usually causes it | Guide |
| --- | --- | --- | --- |
| Crash, empty screen or unfinished feature | 2.1 | Release build never tested on a device, missing production environment variables, failed API calls | [Guideline 2.1](/guides/app-store-guideline-2-1-app-completeness) |
| Reviewer can't sign in | 2.1 | Demo account missing, expired, protected by 2FA, or empty | [Guideline 2.1](/guides/app-store-guideline-2-1-app-completeness) |
| In-app purchases can't be found | 2.1(b) | Products not attached to this version or not in "Ready to Submit" | [Guideline 2.1](/guides/app-store-guideline-2-1-app-completeness) |
| Listing doesn't match the app | 2.3.1 | Description or screenshots show features the build doesn't have | [Guideline 2.3](/guides/app-store-guideline-2-3-accurate-metadata) |
| Name, subtitle or keywords break the rules | 2.3.7 | "Free", "#1" or "best" in the name, a competitor's brand, a name over 30 characters | [Guideline 2.3](/guides/app-store-guideline-2-3-accurate-metadata) |
| Listing mentions Android | 2.3.10 | "Also on Google Play" in the description or screenshots | [Guideline 2.3](/guides/app-store-guideline-2-3-accurate-metadata) |
| Digital content sold outside Apple | 3.1.1 | Stripe checkout, a "buy on our website" link, unlock codes | [Guideline 3.1.1](/guides/app-store-guideline-3-1-1-in-app-purchase) |
| Subscription paywall missing details | 3.1.2 | No price or billing period, no Terms of Use or Privacy Policy link, trial shown louder than the price | [Guideline 3.1.2](/guides/app-store-guideline-3-1-2-subscriptions) |
| No Restore Purchases | 3.1.1 | Subscriptions or non-consumables with no restore option | [Guideline 3.1.1](/guides/app-store-guideline-3-1-1-in-app-purchase) |
| Vague or missing permission text | 5.1.1 | "This app needs camera access", or no `NSCameraUsageDescription` at all | [Guideline 5.1.1](/guides/app-store-guideline-5-1-1-permissions) |
| Sign-up without account deletion | 5.1.1(v) | No way to delete the account from inside the app | [Guideline 5.1.1(v)](/guides/app-store-guideline-5-1-1-v-account-deletion) |
| No privacy policy in the app | 5.1.1(i) | The privacy URL is only in App Store Connect | [Guideline 5.1.1](/guides/app-store-guideline-5-1-1-permissions) |
| Data sent to an AI provider without consent | 5.1.1(i), 5.1.2(i) | Calls to OpenAI, Anthropic or Gemini with no screen naming the provider | See [Guideline 5.1.2](#guideline-5-1-2-data-use-and-sharing) below |
| Tracking without the ATT prompt | 5.1.2 | Ad or attribution SDKs that read the advertising identifier | See [Guideline 5.1.2](#guideline-5-1-2-data-use-and-sharing) below |
| App is a website in a wrapper | 4.2 | Most screens are WebViews, or the app has one thin feature | [Guideline 4.2](/guides/app-store-guideline-4-2-minimum-functionality) |
| App looks like many others | 4.3 | Template or generated app, or near-identical apps on one account | [Guideline 4.3](/guides/app-store-guideline-4-3-spam) |
| Google or Facebook login with no private option | 4.8 | Social login offered without Sign in with Apple or an equivalent | [Guideline 4.8](/guides/app-store-guideline-4-8-login-services) |
| Public user content with no moderation | 1.2 | Posts, chat or shared AI output with no report or block option | See [Guideline 1.2](#guideline-1-2-user-generated-content) below |
| Upload warning about required-reason APIs | ITMS-91053 | A library uses APIs that need a declared reason in the privacy manifest | [ITMS-91053](/guides/app-store-itms-91053-privacy-manifest) |

Less common, but they turn up: marketing push notifications without opt-in (4.5.4), third-party ads or analytics in a Kids category app (1.3 and 5.1.4), HealthKit without both purpose strings (5.1.3), a layout that breaks on iPad (2.4.1), and using another company's name or artwork without permission (5.2).

## The main rejections in more detail

### Guideline 2.1 - App Completeness

A Guideline 2.1 rejection means the reviewer couldn't finish checking the app: it crashed, a screen was empty, the login failed or a purchase didn't load. Install the exact build you submitted, through TestFlight, on a real device. Sign in with the demo account from your review notes and go through every tab. In Expo apps, a common cause is an `EXPO_PUBLIC_` variable that exists in your local `.env` but not in the EAS production environment, so the release build talks to nothing.

If the app needs an account, put working credentials with realistic data in App Review Information. If login uses one-time codes, give the reviewer a fixed code for that account. Keep the backend running for the whole review.

### Guideline 2.3 - Accurate Metadata

A Guideline 2.3 rejection means your App Store listing doesn't match the app, or breaks Apple's rules for names, keywords and screenshots. Screenshots have to show the app in use, the description can only mention features that are in this version, and the name and subtitle can't use words like "free", "best" or "#1", or another company's brand. Anything that mentions Android or Google Play will be flagged.

You can usually fix a metadata rejection without a new build. Edit the listing, save, and resubmit.

### Guideline 3.1.1 and 3.1.2 - Payments and subscriptions

Anything digital that's unlocked inside the app has to be bought through Apple's in-app purchase. A Stripe link or a "subscribe on our website" button for digital content gets a 3.1.1 rejection. So does a hardcoded `isPro = true` left over from testing, because the reviewer can reach paid features without paying.

For subscriptions, the reviewer looks at the paywall itself. Each plan needs its name, length and billed price. The Terms of Use (EULA) and Privacy Policy links have to work. If you show a free trial, the price after the trial can't be smaller or fainter than the trial text. There also has to be a Restore Purchases option. On a first submission, every product needs a review screenshot and has to be attached to the version.

### Guideline 5.1.1 - Privacy, permissions and account deletion

Each permission prompt should say what the feature does with the access: "Take a photo of your receipt to add it to your expenses" rather than "This app needs camera access". Ask when the person taps the feature, not when the app or a screen opens, and handle "Don't Allow" so the app still works another way.

If people can create an account, they need to be able to delete it from inside the app, and the deletion has to remove or de-identify the data on your server. Signing out doesn't count. The privacy policy has to be linked inside the app as well as in App Store Connect.

### Guideline 5.1.2 - Data use and sharing

This comes up in two situations. The first is tracking: if an ad, analytics or attribution SDK can read the advertising identifier, you need the App Tracking Transparency prompt (`expo-tracking-transparency` plus `NSUserTrackingUsageDescription`), or you configure the SDK not to track.

The second is AI. If text, photos or files go to a model provider such as OpenAI or Anthropic, tell the person which provider receives what, and get their agreement before the first request. Calling the provider from your own server doesn't change this, because the data still ends up with the provider.

### Guideline 4.2 and 4.3 - Minimum functionality and spam

A 4.2 rejection means the app feels like a website in a wrapper, or too thin to be an app. Build the core flow natively and make sure the reviewer reaches it in the first minute.

A 4.3 rejection means Apple thinks the app is too close to others in the store, or to another app on your account. New colors or new screenshots won't change the decision. The reviewer needs to see something the other apps don't do, and see it early.

### Guideline 4.8 - Login services

Guideline 4.8 is the rule that requires a private login option alongside social login. If Google or Facebook sign-in is the main way into the app, Apple expects an equally prominent private option, which in practice means Sign in with Apple through `expo-apple-authentication`. There are exceptions for company and school accounts, government ID logins and apps that are a client for one specific service.

### Guideline 1.2 - User-generated content

If people can see each other's posts, messages, images or AI output, the app needs a way to report content, block users and filter objectionable material, plus a contact for moderation. Describe how moderation works in your review notes, so the reviewer doesn't have to guess.

## Replying or resubmitting

| The rejection is about | Next step |
| --- | --- |
| A crash, broken flow or paywall behavior | Fix it and upload a new build with a higher build number |
| Name, subtitle, keywords, screenshots or description | Edit the listing and resubmit |
| A question from the reviewer | Answer in the Resolution Center, point by point |
| Missing in-app purchases | Attach the products to the version and resubmit |
| A decision you think is wrong | Reply with evidence and a screen recording, or appeal to the App Review Board |

A good reply quotes the reviewer's sentence, says what you changed, names the device and iOS version you tested on, and repeats the demo login. A few lines is enough.

## Before you submit

- Install the production build on a real device and go through launch, sign-in, the main feature and the paywall.
- Sign in with the demo account on a fresh install, and check it has data and no 2FA.
- Look for placeholder text, local URLs and buttons that do nothing.
- Open the paywall and check the price, period, Terms, Privacy link and Restore Purchases.
- Read every permission string and check when each prompt appears.
- Read the listing for mentions of Android, ranking claims and other brands.
- Move AI and payment secret keys out of the app and onto your server.

New rules are on the way as well. [The 2027 deadlines](/guides/app-store-google-play-2027-deadlines) start on January 12 with two new age rating questions that every app has to answer.

## Checking your project before the reviewer does

PreflightPass is an MCP server that runs on your machine inside Claude Code, Cursor, Codex or Gemini CLI. It checks your Expo or React Native project for the code patterns behind these rejections and points to the file and line for each one. It also drafts your review notes, demo account section, App Privacy answers and a screen recording script. The scan is free; the drafts come with a [Ship Pass or Pro](/#pricing).

```
claude mcp add preflight -- npx -y preflight-dev-mcp
```

Then ask your agent to run preflight on the project. Your code isn't uploaded anywhere.

For Android, see the [Google Play rejection guide](/google-play-rejection).

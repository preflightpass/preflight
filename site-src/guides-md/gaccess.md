If Google Play rejected your app because the reviewer couldn't sign in, the fix is in Play Console under App content, in the section for app access. Google's help pages now call it Sign-in details. You give the reviewer working, reusable credentials and instructions for every part of the app that's behind a login, a paywall, a location check or any other gate, then send the app for review again.

## Where to find app access in Play Console

Go to Monitor and improve > Policy and programs > App content. Under "Sign-in details", click Start declaration, or Manage if you've filled it in before. Then click "+ Add new instructions" and enter the access details. You can add up to five sets of instructions, which helps when the app has more than one role, such as a customer account and a driver account.

If the whole app is open without signing in, you declare that instead. Sensitive permission declarations have their own access question too: in the Permissions Declaration Form you either provide test credentials or select "All functionality is available without special access".

## What Google requires from the sign-in details

Google's requirements page lists the rules. Your sign-in details must:

- Work at all times, be reusable and stay valid regardless of the reviewer's location
- Stay maintained without errors. If the password expires, Google may not be able to review the app and may reject it
- Be in English. If your login is normally in another language, provide an English version
- Come as a static URL you upload to Play Console if the login is a QR code or barcode
- Include clear instructions if the user sets their own PIN or password to reach content
- Include full account details and instructions if sign-in goes through another account, such as Google or Facebook
- Work from any location if your app normally uses a location-dependent login. Google suggests "master" credentials for this
- Give the reviewer free access to content behind a subscription paywall, even if the app has no login

Google also says to provide only accounts made for testing, never a real user's credentials.

## OTP, 2FA and magic links

If your app normally sends a one-time password or a 2-step verification code, Google asks you to provide reusable credentials that bypass that step. The reviewer won't have your test phone or inbox.

A few ways to do this in your backend:

- A review account whose email or phone number is allowlisted to accept a fixed code
- A review account with 2FA turned off
- For phone OTP, a test number with a fixed code. Firebase Authentication, for example, lets you add test phone numbers with set verification codes in the console

Use the "Any other instructions" field to explain anything unusual about the login: a one-time password, multi-factor authentication, or a login form with more than two fields.

```
Review account
Email: playreview@yourapp.com
Password: [password]

This account skips the SMS code. If the app asks for one, enter 123456.
Sample data is loaded: 3 orders, 1 saved address, an active subscription.

Premium features: open Profile > Plan. The account already has Premium,
no purchase is needed.
```

## Geo-restricted apps

If your app only works in certain countries or checks the user's location before letting them in, the reviewer may be somewhere else. Google's requirement is that sign-in details stay valid regardless of location. Give the review account a server-side flag that skips the region check, and say in the instructions that it does.

The same applies to apps that require an invite, a membership number, a company email domain or hardware. Give a way past each gate and write down the steps.

## Why reviewers can't sign in

Common causes in Expo and React Native projects:

- The review account was created on staging and the release build points at production
- The password was changed or expired after you filled in the form
- Rate limiting or bot protection blocked repeated logins from Google's devices
- The account still needs email verification
- Sign in with Google or Apple is the only option and there's no test account for it
- The backend was redeployed or paused during review

## Fix it and resubmit

You can do this without contacting the policy support team.

1. Log in with the review account on a release build, on a real Android device, from a network outside your office.
2. Go to App content > Sign-in details > Manage, update the details and save.
3. Open Publishing overview. The change shows under "Changes ready to send for review".
4. Click Send for review.

If the app was removed rather than rejected, see [app removed from Google Play](/guides/google-play-app-removed-suspended). New personal accounts also need to meet testing requirements before production; see [Google Play production access](/guides/google-play-production-access).

## Checklist

- [ ] Review account works on the production backend
- [ ] No OTP, 2FA, email verification or expiry, or a fixed bypass code is documented
- [ ] Works from any country
- [ ] Paywalled content is unlocked for the account
- [ ] Every role has its own set of instructions
- [ ] Sample data is loaded so screens aren't empty
- [ ] Account deletion won't remove the review account during review

If you have accounts, Google Play also requires an in-app and web way to delete them. The App Store has a similar rule, covered in [App Store guideline 5.1.1(v)](/guides/app-store-guideline-5-1-1-v-account-deletion).

## How PreflightPass helps

PreflightPass is a local MCP server for Expo and React Native apps. The `login-first` rule flags apps that show a login wall before the reviewer sees anything, `review-demo-account` reminds you to set up a demo account when the app has sign-in and warns when the login seems to use SMS or email codes, and `account-deletion` checks for in-app deletion. `review_packet` drafts the review notes and a demo account checklist you can paste into Sign-in details. Install it with `claude mcp add preflight -- npx -y preflight-dev-mcp`. If you already have the rejection, paste it into `explain_rejection`. The scan is free; `review_packet` and the reply draft from `explain_rejection` come with a [Ship Pass or Pro](/#pricing).

## Official sources

- [Requirements for providing sign in details for review](https://support.google.com/googleplay/android-developer/answer/15748846)
- [Prepare your app for review](https://support.google.com/googleplay/android-developer/answer/9859455)
- [Declare permissions for your app](https://support.google.com/googleplay/android-developer/answer/9214102)

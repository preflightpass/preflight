If your app was removed from Google Play, the version on the store is gone until you upload an update that fixes the policy problem, but your developer account is still in good standing. A suspension is more serious: it counts as a strike against your account, and enough strikes can get the whole Google Play developer account terminated. Read the email Google sent, find out which of the four outcomes you got, and fix the app before you touch the appeal button.

## Rejected, removed, suspended or terminated

Google uses specific words for each enforcement action, and they mean different things for your users and your account.

| Action | What happens to the app | What happens to your account |
| --- | --- | --- |
| Rejection | The new app or update isn't published. If it was an update, the previous version stays live. | No impact on account standing |
| Removal | The app and all its previous versions are taken off Google Play and the listing disappears. Users, statistics and ratings come back once a compliant update is approved. | No immediate impact, but multiple removals can lead to a suspension |
| Suspension | The app is taken down, you can no longer use its APK or app bundle, and you lose its users, statistics and ratings | Counts as a strike. Multiple strikes can terminate the account |
| Account termination | Every app in your catalog is removed and you can't publish new ones | Related developer accounts are terminated too |

You may also see limited visibility (the app stays up but is harder to discover), limited regions, or a restricted developer account, which removes all your apps and blocks publishing until you fix the violations. Unless the email says otherwise, these actions apply in all regions.

## Policy warnings and deadlines

A warning means Google found a violation and gave you time to fix it. It doesn't affect your account standing, but the app is removed after the number of days stated in the warning email. There's no fixed number to plan around, so read your email. If the app is suspended after a warning, you'll need an appeal to get it back.

Google says it isn't required to warn you before a suspension or termination, so don't count on getting one. Google's fair warnings page also says that launching a second app that does the same thing, instead of fixing the first, will almost certainly lead to a suspension or termination.

After a removal or suspension, users may get a Google Play Protect notification telling them the app was taken down and offering to uninstall it.

## Fix the app before you resubmit

For a rejection or removal you can usually fix the problem yourself. You don't need to appeal or wait for support.

1. Open the policy email and the Policy status page in Play Console. Read the policy it names, then check the rest of the app too. Google says its notices may not list every violation, and leftover problems can cause more enforcement.
2. Fix the code, the listing or the App content declarations, whichever the notice points to.
3. Upload the compliant app bundle to every track that has a release, including internal, closed and open testing.
4. Deactivate the non-compliant bundles. In each track, create a new release and make sure the old version sits under "Not included". If the old bundle stays active, your resubmission fails.
5. Roll the release out to 100% in each track.

If the notice points to a declaration, such as a Data safety form that doesn't match the SDKs in the app, sign-in details that stopped working, or a sensitive permission without an approved declaration, see [Google Play Data safety](/guides/google-play-data-safety), [Google Play app access](/guides/google-play-app-access) and [sensitive permissions](/guides/google-play-sensitive-permissions).

## How to appeal a Google Play suspension or removal

Appeal when you believe Google made a mistake and your app doesn't violate the policy. If it does, fix it and resubmit instead. The appeal form is linked from the enforcement email and from Google's "Contact Google Play about an account termination, app removal, or suspension" page.

- You get one appeal per removal, suspension or other enforcement action, and one per account termination. Make it count.
- Google answers appeals only in Chinese, English, Japanese and Korean.
- Since January 28, 2026, you have 180 days from the termination date to appeal an account termination. After that, the case is closed.
- Abusive or inappropriate messages to support can make you ineligible for email support.

A good appeal is short and specific. Name the policy, say why your app complies or what you changed, and point to where the reviewer can see it.

```
App: [app name] ([package name])
Policy cited: [policy name from the email]

We believe this action was made in error. [One or two sentences on why the
app complies, with the exact screen or setting the reviewer can check.]

Or, if you changed something:
We have fixed the issue: [what changed]. Version [versionCode] is live on
all tracks and the previous non-compliant bundles are deactivated.

Sign-in details for review: [username] / [password] (no 2FA)
```

## What not to do

- Don't create a new developer account to get around a termination. Google says any new account you open will be terminated as well, without a refund of the registration fee, and related accounts are terminated along with the original.
- Don't republish the same app under a new package name. That's the "second app that does the same thing" case.
- Don't resubmit a removed app until every violation is fixed. Repeated rejections and removals can turn into a suspension.
- Don't leave an old non-compliant bundle active on a test track you forgot about.

## Check before Google does

PreflightPass is a local MCP server that scans your Expo or React Native project for issues that lead to Google Play rejections and removals, including sensitive permissions (`android-sensitive-permissions`), background location (`location-always`), account deletion, SDKs missing from Data safety (`data-safety-sdks`), the advertising ID (`android-ad-id`) and target SDK (`android-target-sdk`). If you already have the email, paste it into `explain_rejection` to get what it means, the fix and a reply draft. Install it with `claude mcp add preflight -- npx -y preflight-dev-mcp`. For other Play rejections, see [Google Play rejection](/google-play-rejection). The scan is free; the reply draft comes with a [Ship Pass or Pro](/#pricing).

## Official sources

- [Enforcement Process](https://support.google.com/googleplay/android-developer/answer/9899234)
- [My app has been removed from Google Play](https://support.google.com/googleplay/android-developer/answer/2477981)
- [Understanding Google Play developer account terminations](https://support.google.com/googleplay/android-developer/answer/2491922)
- [Account termination appeal time limit](https://support.google.com/googleplay/android-developer/answer/16659089)

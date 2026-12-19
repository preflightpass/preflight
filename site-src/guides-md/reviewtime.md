Apple says App Review aims to review at least 50% of submissions in under 24 hours and 90% in under 48 hours. Google says Play review can take anywhere from a few hours to seven days, and longer in exceptional cases, with new developer accounts more likely to wait. Longer waits come from account history, missing review information or features that need extra checks, and you can act on each of those.

## How long App Store review takes

Apple's App Review Help page states the goal as "at least 50% of submissions in less than 24 hours and 90% in less than 48 hours," and says App Review works around the clock. Updates with minor changes and bug fixes typically move through quickly. Apple doesn't publish an average, so plan around the 48 hour figure.

## App Store review statuses

| Status | What it means | What you can do |
| --- | --- | --- |
| Waiting for Review | Apple has your submission but hasn't started | Edit some metadata or remove the build. You can't change screenshots or previews. |
| In Review | A reviewer is working on it | Wait, or remove it from review |
| Unresolved Issues / Rejected | One or more items were rejected | Read the message in the App Review section and reply or resubmit |
| Metadata Rejected | The build is fine, the listing isn't | Edit the metadata and reply to the message |
| Pending Developer Release | Approved, waiting for you to release | Release it when you're ready |
| Processing for Distribution | Approved and being prepared | Apple says it'll be ready within 24 hours |
| Ready for Distribution | Approved and live, or ready to go live | Check your agreements are in effect if it doesn't appear |

If you chose manual release, Pending Developer Release means the review is done and Apple is waiting for you to release.

## Why some App Store reviews take longer

Apple lists the cases that need more time:

- Apps with little or no prior review history, which includes your first app on a new account.
- Apps that need documentation Apple must check: licenses, authorizations, partnership agreements.
- Regulated content, new platform capabilities, enabled entitlements and other sensitive features.
- Incomplete review information. Apple says a missing demo account or missing instructions can delay review or cause a rejection.
- Investigations into fraud or manipulation, such as misrepresented identity or hidden features.

Apple's advice for all of these: complete App Review Information before you submit, with a working demo account, notes and any documents attached. The [Guideline 2.1 guide](/guides/app-store-guideline-2-1-app-completeness) covers what reviewers need.

## How to request an expedited App Store review

Apple accepts expedite requests for genuine urgency, and names two cases: a critical bug fix and a release tied to an event you're directly associated with.

1. Submit the build for review in App Store Connect first. Only submissions already with App Review can be expedited.
2. Put the reason in the Notes field. For a bug fix, include steps to reproduce the bug in the current version. For an event, include the event, its date and how your app is connected to it.
3. Fill out the request form at [developer.apple.com/contact/app-store/?topic=expedite](https://developer.apple.com/contact/app-store/?topic=expedite), choosing the app and platform.

Apple expedites "as allowed by availability and demand," so a request isn't a guarantee. Don't use it for a launch you could have scheduled, and don't send expedite requests through the Reply to App Review field or an appeal. Apple asks you to use the form for both.

## What to do if your app is stuck in Waiting for Review

- Check the App Review page in App Store Connect for a message asking for more information, and answer it there.
- Confirm your contact details in App Review Information are current, in case Apple tries to call.
- Don't remove and resubmit to jump the queue. Resubmitting starts a new review, and Apple doesn't describe any benefit from doing it.
- Don't file an App Review Board appeal for a status update. Apple says appeals aren't for that and points you to the Contact Us forms.
- If you're past 48 hours with no message and a genuine deadline, an expedite request is the right channel.

## How long Google Play review takes

Google's Play Console Help says app changes are processed in "a few hours or up to seven days (or longer in exceptional cases)," depending on the review time your app is subject to. It also says certain developer accounts get a more thorough review, which can mean up to seven days or longer. Google recommends leaving at least a week between submitting and your planned go live date.

Play Console Help doesn't describe an expedite request. To protect a launch date, submit early and use managed publishing.

## Google Play review statuses and managed publishing

Your update shows one of these on the Publishing overview page:

- Changes not yet sent for review: you saved changes, but Google hasn't seen them.
- In review: Google is reviewing the update.
- Update rejected or App rejected: something failed policy. You can fix and resubmit, or appeal.
- Changes ready to publish: approved and held by managed publishing until you publish.

Managed publishing lets you time a release, but Google says you can't use it for an app's first publish.

## Google Play app in review for a week

If a Play update has been in review for seven days, check these first:

1. Open Publishing overview and confirm the changes were sent. After a rejection, Google doesn't send your fixes for review automatically. You have to click Send for review.
2. Open App content and clear anything under Needs attention. Missing declarations such as Data safety, app access or sensitive permissions hold up publishing. The [Data safety guide](/guides/google-play-data-safety) covers the form.
3. On a new personal account, confirm the app has production access. See [Google Play production access](/guides/google-play-production-access).
4. Check your inbox and Play Console notifications for a policy message you missed.

If everything is sent and complete and you're past seven days, use the Help page inside Play Console to contact support.

A rejection adds a second wait on top of the first. The [Expo submission checklist](/guides/expo-app-store-submission-checklist) covers what to fill in before you submit, and the [reply guide](/guides/reply-to-app-review) covers when you can answer a rejection without a new build. Common causes are in [App Store rejections](/app-store-rejection) and [Google Play rejections](/google-play-rejection).

PreflightPass is an MCP server that runs locally next to your code. Install it with `claude mcp add preflight -- npx -y preflight-dev-mcp`. Before you submit, `readiness_report` shows what's still missing for each store, and `review_packet` drafts your review notes, a demo account checklist and a recording script, so the reviewer has what they need on the first pass. The scan is free; the full `readiness_report` and `review_packet` come with a [Ship Pass or Pro](/#pricing).

## Official sources

- [Track a submission's review status (Apple)](https://developer.apple.com/help/app-review/after-submitting-for-review/review-status)
- [Request an expedited review (Apple)](https://developer.apple.com/help/app-review/after-submitting-for-review/request-expedited-review)
- [Publish your app (Google Play)](https://support.google.com/googleplay/android-developer/answer/9859751)
- [Control when app changes are reviewed and published (Google Play)](https://support.google.com/googleplay/android-developer/answer/9859654)

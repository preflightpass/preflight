To reply to an App Store rejection, open the App Review section of your app in App Store Connect and use Reply to App Review on the rejection message. Reply when the fix doesn't need a new build: missing information, a broken demo account, a misunderstanding. If you changed code, upload the new build and resubmit instead, with a short note on what you fixed.

## Reply or resubmit

Apple's own guidance draws the line like this:

| Situation | What to do |
| --- | --- |
| App Review asked for more information and nothing else is wrong | Reply in App Store Connect. No new build. |
| You fixed it with metadata or a server change, like reactivating the demo account | Make the change, then reply. |
| You were offered a Bug Fix Submission and want to accept | Reply to accept it. |
| The rejection is about the build and you fixed the code | Upload the new build and resubmit. |
| You think the reviewer got it wrong after you've replied | Appeal to the App Review Board. |

Two details matter here. Resubmitting starts a new review, and after that App Review can't reply to the old message thread. And if you resubmit while an appeal is open, the appeal is closed. Pick one path at a time.

## How to write a Resolution Center reply

The Resolution Center is now the App Review page in App Store Connect, but the message thread works the same way. A specialist familiar with your app reads your reply, so write for someone who has seen the app once and has a queue behind you.

- Open with the guideline number from the rejection so the reviewer can match it.
- Say what you changed or what they missed, in one or two lines.
- Give exact steps: which screen, which button, which account.
- Attach a screenshot or a screen recording if the feature is hard to reach.
- Keep one topic per reply. If they cited two guidelines, answer both in the same message, in order.

Apple asks you to be specific about what you're asking and to add context if you believe the app was misunderstood. If you need more help after their reply, you can ask for a phone call in the same thread. Include your time zone and confirm your contact details in App Review Information first. Apple says calls are typically completed within three to five business days.

## Reply templates for app rejections

Swap every bracket for your own details. Delete anything that isn't true for your app.

### Crash fixed, new build submitted

```
Hello App Review team,

Thank you for the report under Guideline 2.1.

Cause: [one line, e.g. the app crashed on launch on iPad because of a missing config value]
Fix: [one line on what changed]

We tested the fix in a release build on [device] running [iOS version].
The new build, [version (build)], has been submitted for review.
```

### Demo account didn't work

```
Hello App Review team,

Sorry the demo account didn't work during your review. It's now active:

Username: [email]
Password: [password]

The account has no two-factor authentication or email verification, and
sample data is already loaded. We've also updated App Review Information
with these details. No new build is needed for this fix.
```

### Feature clarification or Guideline 4.3 differences

```
Hello App Review team,

Thank you for the review under Guideline [4.3 / 4.2 / other].

[App name] is [one sentence on what it does and who it's for].
The features that set it apart:
1. [Feature]: [where to find it, e.g. Home > Plan]
2. [Feature]: [where to find it]
3. [Feature]: [where to find it]

We've attached a short screen recording showing these from launch.
We don't publish other apps built from the same code or template.
```

The last line only belongs there if it's true. The [Guideline 4.3 guide](/guides/app-store-guideline-4-3-spam) covers what to change when the app does share a template.

### Disagreeing politely

```
Hello App Review team,

Thank you for the review. We'd like to clarify how the app meets
Guideline [number]:

- The guideline asks for [requirement, quoted or paraphrased].
- In the app, [how the app meets it, with the screen and steps].

Could you let us know if we've misunderstood the concern? We're
happy to change anything that's still unclear.
```

### Answering a request for information

```
Hello App Review team,

Here is the information you asked for:

1. [Question 1 from Apple]: [answer]
2. [Question 2 from Apple]: [answer]

[If documents were requested:] We've attached [document] to
App Review Information.
```

## App Review Board appeal process

If you've replied and still think the rejection is wrong, you can appeal. Apple says to reply to the rejection in App Store Connect first and only appeal if that clarification doesn't settle it.

1. Go to Apple's appeal form at [developer.apple.com/contact/app-store/?topic=appeal](https://developer.apple.com/contact/app-store/?topic=appeal).
2. Cite the specific guideline and explain point by point how the app meets it.
3. Include only information relevant to the rejection.
4. Wait for the App Review Board's message in App Store Connect. They may ask for more information or schedule a call.

Apple allows one appeal per rejected app, and asks you to cover every cited guideline in that one appeal. Don't appeal a request for information, a status question or an expedite request, and don't appeal after you've already fixed and resubmitted. Apple's own example of a weak appeal is "This app is important to my business and shouldn't have been rejected." A complete appeal doesn't guarantee the decision changes.

## Google Play appeals

Google Play has no reply thread like Apple's. When an update is rejected, Google's help pages say you can fix the issue and resubmit, or submit an appeal. The appeal link is in the rejection email and on the [Google Play removal and appeals page](https://support.google.com/googleplay/android-developer/answer/2477981). Google allows one appeal per enforcement action and responds to appeals only in Chinese, English, Japanese and Korean. Explain which policy was cited and why your app complies, using the same structure as an Apple appeal. If the rejection was right, fix it in every track, not only production, before you resubmit. The [Google Play rejection guide](/google-play-rejection) lists the common causes.

## What not to do

- Don't resubmit the same build without changes and hope for another reviewer. Apple says resubmitting with unresolved issues delays review and gets the same result.
- Don't use the reply field to appeal or to ask for an expedited review. Apple has separate forms for both.
- Don't argue about other apps on the store. Apple won't discuss other developers' apps.
- Don't send long, emotional messages. A reviewer can act on steps and evidence.
- Don't promise a fix in a future version unless Apple offered a Bug Fix Submission.

If you're still waiting on a first review, see [App Store and Google Play review times](/guides/app-review-time). For the full list of what to set up before the next submission, see the [Expo submission checklist](/guides/expo-app-store-submission-checklist), and for the most common Apple rejections, the [App Store rejection guide](/app-store-rejection).

PreflightPass is an MCP server that runs locally next to your code. Install it with `claude mcp add preflight -- npx -y preflight-dev-mcp`. Paste a rejection into `explain_rejection` and it maps the message to the guideline, suggests a fix, drafts a reply and keeps a case history for the app. `review_packet` drafts review notes and a demo account checklist for the resubmission. The scan is free; `review_packet` and reply drafts come with a [Ship Pass or Pro](/#pricing).

## Official sources

- [Contact App Review for help with a submission](https://developer.apple.com/help/app-review/after-submitting-for-review/contact-app-review)
- [Track a submission's review status: when to resubmit](https://developer.apple.com/help/app-review/after-submitting-for-review/review-status)
- [Appeal to the App Review Board](https://developer.apple.com/help/app-review/after-submitting-for-review/appeal-to-the-app-review-board)
- [My app has been removed from Google Play](https://support.google.com/googleplay/android-developer/answer/2477981)

If Google denied production access after your closed test, the test most likely didn't show that real people used the app. Reaching 12 testers for 14 days only unlocks the application. Google then reviews how the test went, and it can refuse a test where testers installed the app and never came back.

## The rule

- You must run a **closed test** with at least **12 testers**.
- Those testers must stay **opted in continuously for at least 14 days** before you apply.
- A tester who opts out before 14 days doesn't count. If someone opts out and back in, their 14 days start again.
- Until you meet this, the Production and Pre-registration pages in Play Console stay locked.
- Internal testing doesn't count toward the 14 days. Only the closed testing track does.

## What happens after you apply

1. You apply from the Dashboard in Play Console and answer a set of questions.
2. Google reviews the application. Google says this usually takes seven days or less, but it can take longer.
3. The account owner gets an email with the result.
4. If approved, the Production and Open testing pages unlock.
5. If not, Google may ask you to keep running the closed test. The reasons Google gives include fewer than 12 opted-in testers and insufficient tester engagement.

## The questions Google asks

| Section | What Google wants to know |
| --- | --- |
| Your closed test | How easy it was to recruit testers; how engaged they were (did they use all the features, and did their use look like real use); a summary of their feedback and how you collected it |
| Your app | Who it is for; what value it gives users; how many installs you expect in the first year |
| Production readiness | What you changed because of the test; how you decided the app is ready |

If your app needs a login, Google also asks for working test credentials. Check that the app follows Google Play's content policies before you apply. The review isn't there to find problems for you.

## Why applications get denied

- Testers installed once and never came back. Google weighs engagement as well as the opt-in count.
- Testers dropped out. If the count falls below 12 at any point, the 14 days are no longer continuous.
- The test ran on the wrong track. Weeks spent on internal testing don't count.
- The answers were vague. "Friends tested it and it worked" gives Google nothing to judge.
- Nothing changed during the test. A test with no updates suggests nobody reported anything.
- The reviewer couldn't log in because test credentials were missing or expired.

## A 14-day plan that holds up

| Day | What to do |
| --- | --- |
| Before day 1 | Recruit 15 to 20 testers so a few dropouts don't break the count. Set up a feedback channel (a form, email or group chat). |
| Day 1 | Send the opt-in link and a short list of things to try. Remind everyone to stay opted in for 14 days. |
| Day 3 | Check the opted-in count in Play Console. Replace anyone who left. |
| Day 5 | Send a second task list covering features they haven't tried. Collect feedback. |
| Day 7 | Ship an update that fixes what testers reported. Tell them what changed. |
| Day 10 | Ask for final feedback. Check the count again. |
| Day 12 | Ship a second small update if anything is still open. |
| Day 14 or later | Apply, using your feedback notes to answer each question. |

## Where to find testers

Google suggests your personal and professional networks, communities where your target users gather, and social media. Pick people who match your audience, since Google asks whether their use looked like real use. Developer groups where people test each other's apps can fill the count, but those testers often open the app once and leave, which brings back the engagement problem. Paid tester services also exist. Whichever route you take, describe your recruitment as it happened.

## Example answers

Swap every detail for what happened in your own test.

```
How easy was it to recruit testers?
Moderately easy. We recruited 16 testers: 10 from a fashion community where our
target users gather, 6 from our beta signup list.

How engaged were testers?
Most testers opened the app several times a week, created outfits, saved them and
used the AI suggestions. Usage was highest in the first and second week.

Summarize the feedback and how you collected it.
We collected feedback through a Google Form and Play's private feedback. Testers
reported a crash on the camera screen on Android 13 and found sign-up too long.

What did you change based on the test?
Version 1.0.2 fixed the camera crash. Version 1.0.3 cut sign-up to two fields.

How did you decide the app was ready?
No crashes in the last week of testing, all reported bugs fixed, and testers
completed the main flow without help.
```

## If you're denied again

Keep the same closed test running, fix whichever of the reasons above apply, and run at least another 14 days with engaged testers. In the next application, give more detail: where testers came from, what they reported, and what you changed.

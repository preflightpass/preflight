Apple has added two questions to the App Store age rating questionnaire: does your app include Shared Location, and does it include Dating and Relationships? Every app must have both answered by January 12, 2027, including apps where the answer to both is no. You also need to answer them when you submit an update or change your age rating. It's done in App Store Connect and doesn't need a new build.

## What counts as Shared Location

Apple's definition is sharing a real-world location with another person or group. It covers a one-time or ongoing location, live or background sharing, and precise or approximate positions.

| Feature | Answer |
| --- | --- |
| Live location on a map for friends or family | Yes |
| Sending "I'm here" to a chat | Yes |
| A driver's position shown to the customer | Likely yes: one person sees where another one is |
| Finding nearby shops, with the location used only by the app | Likely no: no other person sees it |
| Weather for the current city | Likely no |

The last three are our reading of Apple's definition, not examples Apple gives. The test is simple: can another person see where this user is?

## What counts as Dating and Relationships

Apple's definition has two parts, and the second catches people out:

- Features that connect real people for dating or a relationship, such as profiles, matching or introductions.
- A virtual companion that takes part in sexual or romantic content. That includes a persistent character, avatar or chatbot, whether its lines are scripted or generated.

So an AI companion app with romantic conversations answers yes, even though no two people ever meet. As we read it, a general chatbot or an app for finding hobby partners answers no, as long as it isn't built for dating.

## What each answer does to your rating

| Answer | Most regions | Brazil |
| --- | --- | --- |
| Dating and Relationships: yes | Minimum 18+ | A18 |
| Shared Location: yes | May not change your rating in some regions | A16 |
| Both no | No change from these two questions | No change from these two questions |

If your app shares location specifically between parents and children, Apple says you can ask Brazil's Ministry of Justice for an official rating. Once it's verified, that rating is shown on the App Store in Brazil.

## How to answer

1. Open your app in [App Store Connect](https://appstoreconnect.apple.com).
2. Go to App Information and find Age Rating.
3. Open the questionnaire, go through it and answer the two new questions.
4. Check the calculated rating for each region before you save.

Repeat this for each app in your account. While you're there, check the older answers too, such as user-generated content, messaging and chat, and unrestricted web access. They should match what the app does today.

## Don't pick an answer to keep a lower rating

Guideline 2.3.6 asks you to answer the age rating questions honestly. A reviewer who sees a live map of friends in an app that says it has no shared location has an easy reason to reject it under [accurate metadata](/guides/app-store-guideline-2-3-accurate-metadata). Make sure your answers match your App Review notes, your screenshots and your [App Privacy answers](/guides/app-store-guideline-5-1-2-data-use-sharing).

## If your app shares location

A yes here often means other rules apply as well:

- The location [purpose string](/guides/app-store-guideline-5-1-1-permissions) should say that other people will see the location, and who they are.
- Background location needs a feature that clearly depends on it.
- If people can message or find strangers, you need a way to report and block them, and the reviewer needs [two demo accounts](/guides/app-store-guideline-2-1-app-completeness) to test it.

## Questions people ask

### What happens if I miss January 12?

Apple's post says all apps must have the answers completed by that date, but doesn't say what happens to apps that don't. With the previous round of questions, due January 31, 2026, Apple said answering on time avoids an interruption when submitting updates. Answer before your next release and you avoid the question entirely.

### Do I need to submit a new version?

No. The age rating is part of your app's information, so you can answer the questions without uploading a build.

### Is this the same as the January 2026 change?

No. That round introduced the 13+, 16+ and 18+ ratings with questions about in-app controls, capabilities, medical topics and violence. These are two further questions, added in November 2026.

## How PreflightPass helps

PreflightPass doesn't check these two answers: they live in App Store Connect. It can help with what sits around them. The free scan flags vague or missing location purpose strings, background location, and user content with no way to report or block. Run it in your app's folder with `npx preflight-dev-mcp scan`. For the other dates, see [every 2027 deadline](/guides/app-store-google-play-2027-deadlines).

## Official sources

- [Apple: New age rating content descriptors in App Store Connect](https://developer.apple.com/news/?id=yxkh08us)
- [Apple: Age rating values and definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)
- [App Review Guideline 2.3.6](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata)

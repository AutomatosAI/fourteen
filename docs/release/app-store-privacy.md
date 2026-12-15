# App Store Connect: App Privacy answers

The answers for App Store Connect > Fourteen (`com.automatos.fourteen`) > App Privacy, from
[store-facts.md](store-facts.md). They match the app's privacy manifest, `app.json`
`ios.privacyManifests` (`docs/native-modules.md`, "Privacy manifest"): the same eight collected
types, each linked to the person, none used for tracking, each for App Functionality only. A change
to one changes the other in the same PR, and a manifest change costs an iOS build.

## Before you start

- **Privacy Policy URL:** `https://<server>/privacy` (`server/src/legal/words.ts`; the app links it
  from Welcome and the consent step). Leave "User Privacy Choices URL" empty, or give
  `https://<server>/delete-account` if Apple asks for one.
- Answer for the whole app, its SDKs included (Clerk, Expo). Data the coaches' model providers
  receive is collected data: Apple has no exemption for service providers.

## Step 1: Data collection

"Do you or your third-party partners collect data from this app?" > **Yes, we collect data from
this app.**

## Step 2: Data types

Tick these eight and no others:

- Contact Info: Name, Email Address
- Health & Fitness: Health, Fitness
- User Content: Photos or Videos, Other User Content
- Identifiers: User ID, Device ID

## Step 3: Each type

For each ticked type: purpose **App Functionality** only; **linked to the user: Yes**; **used for
tracking: No**.

| Category         | Data type               | Collected | Purposes          | Linked | Tracking | Why (store-facts row)                                                                                                                                                                                                                                                                                                            |
| ---------------- | ----------------------- | --------- | ----------------- | ------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact Info     | Name                    | Yes       | App Functionality | Yes    | No       | The display name the group sees (row 2).                                                                                                                                                                                                                                                                                         |
| Contact Info     | Email Address           | Yes       | App Functionality | Yes    | No       | Sign-up and sign-in by email code; Clerk holds it (row 1).                                                                                                                                                                                                                                                                       |
| Contact Info     | Phone Number            | No        | —                 | —      | —        | Never asked for.                                                                                                                                                                                                                                                                                                                 |
| Contact Info     | Physical Address        | No        | —                 | —      | —        | Never asked for.                                                                                                                                                                                                                                                                                                                 |
| Contact Info     | Other User Contact Info | No        | —                 | —      | —        | None.                                                                                                                                                                                                                                                                                                                            |
| Health & Fitness | Health                  | Yes       | App Functionality | Yes    | No       | Workouts read from Apple Health and sent as check-ins (kind, minutes, start), and the dry-day answers (rows 5 and 7). Weight, steps, distance, sleep and resting heart rate are read from Apple Health but never leave the phone, so they are not collected (rows 6 and 15).                                                     |
| Health & Fitness | Fitness                 | Yes       | App Functionality | Yes    | No       | Check-ins, typed or from Apple Health (row 4).                                                                                                                                                                                                                                                                                   |
| Financial Info   | Payment, Credit, Other  | No        | —                 | —      | —        | Nothing is sold.                                                                                                                                                                                                                                                                                                                 |
| Location         | Precise, Coarse         | No        | —                 | —      | —        | No location usage key. The group's time zone is not a location (row 13). Clerk records sign-in sessions' IP addresses for its own security.                                                                                                                                                                                      |
| Sensitive Info   | Sensitive Info          | No        | —                 | —      | —        | None of Apple's listed kinds; health data is declared under Health.                                                                                                                                                                                                                                                              |
| Contacts         | Contacts                | No        | —                 | —      | —        | No contacts usage key.                                                                                                                                                                                                                                                                                                           |
| User Content     | Emails or Text Messages | No        | —                 | —      | —        | No email or SMS. The group chat and coach chats are Other User Content.                                                                                                                                                                                                                                                          |
| User Content     | Photos or Videos        | Yes       | App Functionality | Yes    | No       | Photos the person adds to the group chat, to a check-in or for a coach, taken with the camera or picked with the system picker; kept up to 90 days (row 14). A coach is sent one only while `COACH_PHOTOS` is on and only when the person sends it. `NSPhotoLibraryUsageDescription` is a notice only: the app reads no library. |
| User Content     | Audio Data              | No        | —                 | —      | —        | No microphone use; the camera takes photos only.                                                                                                                                                                                                                                                                                 |
| User Content     | Gameplay Content        | No        | —                 | —      | —        | Not a game.                                                                                                                                                                                                                                                                                                                      |
| User Content     | Customer Support        | No        | —                 | —      | —        | Reports are declared under Other User Content (store-facts.md, owner decision 3).                                                                                                                                                                                                                                                |
| User Content     | Other User Content      | Yes       | App Functionality | Yes    | No       | Group posts, private coach chats, the pint button's line, reports, targets, the group's name and forfeit, the memories, the consent record, workouts and recipes in the book, plans, cheers (rows 8, 9, 10, 12).                                                                                                                 |
| Browsing History | Browsing History        | No        | —                 | —      | —        | No WebView; links open Safari.                                                                                                                                                                                                                                                                                                   |
| Search History   | Search History          | No        | —                 | —      | —        | No search.                                                                                                                                                                                                                                                                                                                       |
| Identifiers      | User ID                 | Yes       | App Functionality | Yes    | No       | The Clerk user id, the server's product id, a group's `memberId` (row 3).                                                                                                                                                                                                                                                        |
| Identifiers      | Device ID               | Yes       | App Functionality | Yes    | No       | The Expo push token, with notification permission (linked); the update check's random install id (not linked) (row 11). No advertising identifier.                                                                                                                                                                               |
| Purchases        | Purchase History        | No        | —                 | —      | —        | Nothing is sold.                                                                                                                                                                                                                                                                                                                 |
| Usage Data       | Product Interaction     | No        | —                 | —      | —        | No analytics; no taps, screens or launches recorded.                                                                                                                                                                                                                                                                             |
| Usage Data       | Advertising Data        | No        | —                 | —      | —        | No advertising.                                                                                                                                                                                                                                                                                                                  |
| Usage Data       | Other Usage Data        | No        | —                 | —      | —        | None.                                                                                                                                                                                                                                                                                                                            |
| Diagnostics      | Crash Data              | No        | —                 | —      | —        | No crash reporting (TEMPLATE.md, rule 13.9).                                                                                                                                                                                                                                                                                     |
| Diagnostics      | Performance Data        | No        | —                 | —      | —        | None.                                                                                                                                                                                                                                                                                                                            |
| Diagnostics      | Other Diagnostic Data   | No        | —                 | —      | —        | Release builds log nothing (`src/lib/logger.ts`).                                                                                                                                                                                                                                                                                |
| Surroundings     | Environment Scanning    | No        | —                 | —      | —        | No scanning: the camera takes a photo only when the person chooses Take a photo (row 14).                                                                                                                                                                                                                                        |
| Body             | Hands, Head             | No        | —                 | —      | —        | None. `NSFaceIDUsageDescription` and `NSMotionUsageDescription` are notices only.                                                                                                                                                                                                                                                |
| Other Data       | Other Data Types        | No        | —                 | —      | —        | Nothing outside the types above.                                                                                                                                                                                                                                                                                                 |

## Tracking: No

Fourteen tracks no one: no analytics, advertising or attribution SDK, no advertising identifier, no
`NSUserTrackingUsageDescription` (`src/release/__tests__/dependency-audit.test.ts`,
`sdk-telemetry.test.ts`), and the manifest says `NSPrivacyTracking: false` with no tracking domains.
No App Tracking Transparency prompt is needed.

## Kept in step with the manifest

| App Privacy type   | `NSPrivacyCollectedDataType…` |
| ------------------ | ----------------------------- |
| Email Address      | `EmailAddress`                |
| Name               | `Name`                        |
| User ID            | `UserID`                      |
| Fitness            | `Fitness`                     |
| Health             | `Health`                      |
| Photos or Videos   | `PhotosorVideos`              |
| Other User Content | `OtherUserContent`            |
| Device ID          | `DeviceID`                    |

`docs/native-modules.md` describes `Health` as the check-in read from Apple Health; this page also
files the dry-day answers there (store-facts.md, owner decision 1). The manifest's entry does not
change either way.

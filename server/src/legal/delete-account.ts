// The words of GET /delete-account, as data in legal/words.ts's shape: the page Google Play links to
// for deleting an account, in the app or without it. Plain text: the page escapes it. It must stay
// true to what delete all does (people/erase.ts, people/erase-store.ts, people/erased.ts, the
// migrations' ON DELETE rules, safety/reports-store.ts, the Automatos end-user erase and the Clerk
// delete) and to the privacy policy's days, so a change to any of them changes these words:
//
// - the in-app steps use the app's own labels word for word (APP_LABELS; the page's test reads the
//   app's strings files and fails when a label there changes);
// - the days are the privacy policy's (REPORT_RETENTION_DAYS, 90 on the live service);
// - there is no promised time for a request by email: none is set anywhere, so none is given;
// - a request by email is carried out as docs/release/delete-requests.md says: the same mark delete
//   all sets, then the server's own job (src/__tests__/erase-by-hand.test.ts runs its commands).

import { LEGAL_PATHS, PRIVACY, UPDATED, type LegalPage } from './words.js';

/** The app's name, as the stores show it (src/brand/strings.ts APP_NAME). */
export const APP_NAME = 'Fourteen';
/** Who makes and runs it, as the privacy policy names them. */
export const DEVELOPER = 'Automatos AI';

/** The app's labels on the way to delete all, word for word. Where each is, at the repository's root:
 * me: src/places/strings.ts PLACE_COPY.me.label (the bar at the bottom);
 * settings: src/me/strings.ts ME_COPY.settings;
 * row, confirm, deleting, tryAgain: src/erase/strings.ts ERASE_COPY;
 * confirmLabel: src/erase/strings.ts ERASE_COPY.confirmLabel, with CONFIRM_WORD (the word typed). */
export const APP_LABELS = Object.freeze({
  me: 'Me',
  settings: 'Settings',
  row: 'Delete all my data',
  confirmLabel: 'Type delete to confirm',
  confirmWord: 'delete',
  confirm: 'Delete all my data',
  deleting: 'Deleting your data',
  tryAgain: 'Try again',
});

const L = APP_LABELS;
/** The days a report keeps the words it was made about: the privacy policy's. */
export const REPORT_KEPT_DAYS = 90;

export const IN_APP_STEPS: readonly string[] = [
  `Open ${APP_NAME} on your phone, signed in to the account you want to delete.`,
  `Tap ${L.me} in the bar at the bottom of the screen.`,
  `Tap ${L.settings}.`,
  `At the end of ${L.settings}, tap ${L.row}.`,
  `Read what goes and what stays. Under "${L.confirmLabel}", type ${L.confirmWord}, then tap ${L.confirm}.`,
  `"${L.deleting}" shows until everything is deleted. Then this phone is cleared and you are back at the start. If it stops, tap ${L.tryAgain}.`,
];

export const DELETE_ACCOUNT: LegalPage = {
  title: `${APP_NAME}: delete your account and data`,
  updated: UPDATED,
  contact: PRIVACY.contact,
  sections: [
    {
      heading: 'Whose app this is',
      lines: [
        `${APP_NAME} is an app made and run by ${DEVELOPER}. This page says how to delete your ${APP_NAME} account and your data, in the app or by writing to us, and what is kept afterwards.`,
        `${APP_NAME} runs on an iPad too: where this page says your phone, or an iPhone, the same is true of an iPad. On a wide iPad screen, ${L.me} is at the side rather than the bottom.`,
      ],
    },
    { heading: 'In the app', lines: IN_APP_STEPS, ordered: true },
    {
      heading: 'Without the app',
      lines: [
        `Write to ${PRIVACY.contact} from the email address you sign in to ${APP_NAME} with, and ask us to delete your account.`,
        'We will reply and delete it, with everything this page says is deleted.',
      ],
    },
    {
      heading: 'Signing out is not deleting',
      lines: [
        `Signing out, or deleting the app from your phone, does not delete your account or anything we keep. Only ${L.row} in the app, or writing to us, does.`,
      ],
    },
    {
      heading: 'What is deleted',
      lines: [
        `Your ${APP_NAME} account and your sign-in, with your email.`,
        'Your name, your place in every group you are in, your targets, your dry-day answers, your check-ins, your presses of the pint button, and the scores worked out from them.',
        'Your private chats with the coaches, and what they remember about you.',
        'Your photos: the ones in your groups, on your check-ins and the ones you sent a coach.',
        'Your weight percent, if you shared one with a group.',
        'Your steps or distance for each week, if you shared either with a group, and the figure you added to a group’s goal.',
        "Your workouts and recipes, in your book and in your groups', your dinners and programmes, the days you said you plan to train, the big nights you told a group about, and your cheers.",
        'Your place in a room you trained in with a group, the dinners you shared with a group, with their list, and what you added to someone else’s. What you ticked there stays ticked, with no name.',
        'Your place in your group’s team in a league, and what we counted of your week.',
        'The words of your messages in the group chat: each one shows as removed.',
        "Your consent, your notification and sharing settings, whether you had stepped back from a group, your phone's notification address, and blocks you made or that were made of you.",
        'If you owned a group, the member who joined first after you becomes its owner; if you were its last member, the group goes too.',
        'If a step cannot finish at once, the app or our server tries it again until it is done.',
      ],
    },
    {
      heading: 'What is kept, and for how long',
      lines: [
        `A report: if someone reported a message you wrote or a photo you shared, the report keeps those words, or a copy of the photo, for up to ${REPORT_KEPT_DAYS} days, no longer linked to your account. A report you made is kept for up to ${REPORT_KEPT_DAYS} days, no longer linked to your account either. Both count from the day the report was made.`,
        "A report on a coach's private reply goes to Automatos AI, which keeps it.",
        'What other people and the coaches wrote in the group chat stays, even where it names you.',
        'A copy someone else saved of a workout or recipe you shared stays in their book.',
        'For about an hour, a scrambled form of your sign-in id, which cannot be turned back into it, so that an old sign-in cannot open the account again.',
        'Totals of how many people used Fourteen in a week, which hold no name, no group and nothing that leads back to you, for up to two years.',
        'Backups can hold deleted data for a few months, until they expire.',
      ],
    },
    {
      heading: 'What never reached us',
      lines: [
        `Your weight in kilos never left your phone. ${APP_NAME} writes nothing to Health Connect, and only one thing to Apple Health: a workout you do with your Apple Watch. ${L.row} in the app clears what ${APP_NAME} kept on the phone, your weight included; what Apple Health or Health Connect holds stays there, for you to keep or delete.`,
        'From a workout, only its kind, its length and its time were sent to us, as a check-in, and, if you switched that on, that you had started one, or, when you trained together with a group, the move you were on. All of it is deleted with the rest.',
        'The distance of a single session, the kilos you lifted, the drinks you did not have and what one costs were never sent to us. The money you kept was not either, unless you added it to a group’s goal, and then only that one figure, which is deleted with the rest.',
        'A big night you kept to yourself stayed on your phone, but for its date when you asked for a plan of that week, which we did not keep.',
        "Your sleep and resting heart rate were never sent to us either, unless you let the coaches see your week on an iPhone, and nor were your steps unless you did that or shared them with a group. For the coaches, the week's averages went with each message for that one reply, and we kept none of them. For a group, only the week's total was sent, and it is deleted with the rest.",
      ],
    },
  ],
  links: [{ label: 'Privacy policy', path: LEGAL_PATHS.privacy }],
};

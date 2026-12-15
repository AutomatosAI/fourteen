// The words of the two legal pages (GET /privacy, GET /terms), as data (GET /delete-account's are
// legal/delete-account.ts's, in the same shape). Plain text: the page
// escapes it. They say what the app and this server do today and no more, so a change to what is
// kept, who handles it or for how long changes these words with it:
//
// - the AI companies are the ones the app's consent step names (src/consent/ai-companies.json at the
//   repository's root; the app's wording test holds the two together);
// - the days are AUTOMATOS_RETENTION_DAYS (Automatos deletes what is older once a day: memories,
//   private chats and the person's own words in the group) and REPORT_RETENTION_DAYS, both 90 on the
//   live service: a change to either changes the page;
// - photos: kept 90 days at most (PHOTO_KEPT_DAYS, src/photos/store.ts), and a coach is sent one
//   only while COACH_PHOTOS is on (src/photos/coach-picture.ts);
// - the alcohol line and the group rules are the app's, word for word (src/welcome/strings.ts).

export interface LegalSection {
  heading: string;
  lines: readonly string[];
  /** Steps to follow in order: a numbered list. */
  ordered?: boolean;
}

/** A link to another page of this server, by its path. */
export interface PageLink {
  label: string;
  path: string;
}

export interface LegalPage {
  title: string;
  updated: string;
  sections: readonly LegalSection[];
  /** The address the last line gives. */
  contact: string;
  /** Links to the server's other pages, after the sections. */
  links?: readonly PageLink[];
}

/** Where the server serves each page (app.ts). */
export const LEGAL_PATHS = Object.freeze({ privacy: '/privacy', terms: '/terms', deleteAccount: '/delete-account' });

export const UPDATED = 'Last updated: 15 December 2026';

export const PRIVACY: LegalPage = {
  title: 'Fourteen: privacy policy',
  updated: UPDATED,
  contact: 'privacy@automatos.app',
  sections: [
    {
      heading: 'Who runs Fourteen',
      lines: [
        'Fourteen is made and run by Automatos AI. It is for adults, 18 and over, in private groups that people join by invite.',
      ],
    },
    {
      heading: 'What we keep',
      lines: [
        'Your email, to sign you in. Clerk, our sign-in provider, holds it.',
        'The name your group sees, your group, your targets, your dry-day answers, your check-ins (the kind of session, how long and when) and the scores worked out from them.',
        'What you post in your group, and what you say to Auto, Trainer and Chef.',
        "The workouts and recipes in your book, the ones you share with your group, the days you say you plan to train, and your cheers.",
        'Photos you add to your group, to a check-in or for a coach. We take out the hidden details a photo can carry, such as where and when it was taken, before we keep it.',
        'What the coaches remember from your private chats. You can read it and make them forget it in the app.',
        'A press of the pint button, with a line in your group only if you choose to tell them.',
        "Your phone's notification address, if you allow notifications.",
        'Reports you make, and the people you block.',
      ],
    },
    {
      heading: 'Why, and your consent',
      lines: [
        'We use it to run Fourteen for you and your group, and for nothing else. We do not sell it, show ads or track you across other apps.',
        'Dry days and training say something about your health, so we ask for your consent after you sign in, before any of your answers, check-ins or chats are kept. You can withdraw it at any time by deleting your data in Settings.',
      ],
    },
    {
      heading: 'What stays on your phone',
      lines: [
        'Your weight. It is never sent to us.',
        'Your steps, the distance of a session, your hours asleep and your resting heart rate, if you choose to see them. Fourteen asks for each one on its own, reads it on your phone and shows it only to you.',
        'The kilos you lifted, the drinks you did not have and the money you kept.',
        'Your workouts as Apple Health or Health Connect holds them. Fourteen reads the kind, the length and the time to make a check-in, and sends only that.',
      ],
    },
    {
      heading: 'What your group sees',
      lines: [
        'Your name, check-ins, dry days, sessions and score, and what you post, photos included. Settings shows what the group sees and lets you turn parts of it off: a check-in photo is hidden with your check-ins.',
        'Your group never sees your private chats with the coaches.',
      ],
    },
    {
      heading: 'Who handles it for us',
      lines: [
        'The Automatos AI platform runs the coaches, the group chat and what the coaches remember.',
        "Anthropic: its models write the coaches' replies, so it receives what you say to them. A press of the pint button is sent to Auto as a message from you, saying you are thinking about having a drink.",
        'A photo you send a coach (a food photo for Chef, or one with a group post that asks a coach) goes to Automatos AI and Anthropic with that one message, so the coach can see it. Automatos AI does not keep it. Any other photo you post to your group, and any you add to a check-in, is never sent to a coach.',
        'When someone asks a coach something in the group, and for the Sunday round-up, Anthropic also receives the recent group chat, the names the group sees, the latest check-ins and who leads, holds the crown or met their target that week.',
        'OpenRouter and Google: models that pick out, and later look up, what is worth remembering from your private chats, so they receive those words.',
        'Clerk: sign-in. Railway: the servers and databases.',
        'Expo: app updates, which send it a random number made on this phone and not your account; and, with Apple or Google, notifications, if you allow them.',
        'Some of these companies are outside the UK and the EU, including in the United States.',
      ],
    },
    {
      heading: 'How long',
      lines: [
        'What you write in the group, your private chats and what the coaches remember: up to 90 days.',
        'Your account, your targets, your dry days, your check-ins and your scores: until you delete your data.',
        'Your workouts and recipes: until you delete them or your data. The days you plan to train: about a week after the day.',
        'Your photos: up to 90 days, kept privately. You can delete one at any time, and they go when you leave your group or delete your data, the ones you sent Chef too. A photo you never use is deleted within a day. If someone reported a photo, a copy of it stays with the report for up to 90 days, even after the photo is deleted.',
        "A report keeps the words, or the photo, that were reported for up to 90 days, even if the person who wrote them deletes their data. A report on a coach's private reply goes to Automatos AI, which keeps it.",
        'Backups can hold deleted data for a few months, until they expire.',
      ],
    },
    {
      heading: 'Your rights',
      lines: [
        'Delete all my data, in Settings, removes your account and everything above except a report and what is still in a backup. What other people and the coaches wrote in the group stays, even where it names you, and so does a copy someone saved of a workout or recipe you shared.',
        'For about an hour after that we keep a scrambled form of your sign-in id, which cannot be turned back into it, so that an old sign-in cannot open the account again.',
        'You can also ask us for a copy of your data, to correct it, or to stop using it. If you are not happy with our answer, you can complain to your data protection authority.',
        'Without the app, you can ask us to delete your account by writing to the address below from the email address you sign in with. The page on deleting your account, linked below, has the steps.',
      ],
    },
    {
      heading: 'If this changes',
      lines: ['We change this page and its date. If what we do with your data changes, the app asks for your consent again.'],
    },
  ],
  links: [{ label: 'Delete your account and data', path: LEGAL_PATHS.deleteAccount }],
};

export const TERMS: LegalPage = {
  title: 'Fourteen: terms',
  updated: UPDATED,
  contact: 'legal@automatos.app',
  sections: [
    {
      heading: 'What Fourteen is',
      lines: [
        'An app for a group of friends to train and keep dry days together. Automatos AI makes and runs it. By using it you agree to these terms.',
        'This is a test version. It may change, break or stop, and scores or messages may be lost.',
      ],
    },
    { heading: 'Who can use it', lines: ['Adults, 18 and over. One account each, and it is yours to keep safe.'] },
    {
      heading: 'It is not medical advice',
      lines: [
        'This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous.',
        'Training and food ideas are general. Stop if something hurts, and ask a doctor if you are ill, injured, pregnant or not sure.',
        'Fourteen is not an emergency service. In an emergency, call your local emergency number.',
      ],
    },
    {
      heading: 'The coaches are AI',
      lines: ['Auto, Trainer and Chef are AI, not people. They can be wrong. Check anything that matters.'],
    },
    {
      heading: 'The group rules',
      lines: [
        'Keep it kind: banter is about effort, never about bodies, weight or a slip.',
        'What’s said in the group stays in the group.',
        'Be honest: a slip costs that day, not the season.',
        'No harassment, nothing against the law, and no using someone else’s account. You can report a message or block a person in the app, and we can remove people who break these rules.',
      ],
    },
    {
      heading: 'Forfeits',
      lines: ['A forfeit is between you and your mates. Fourteen handles no money and does not enforce one.'],
    },
    {
      heading: 'What you write',
      lines: [
        'It stays yours, photos included. You let us store it, show it to your group and pass it to the coaches, so the app works.',
        'Only post photos you have the right to share, and never one of someone who has not agreed to it.',
      ],
    },
    {
      heading: 'Our responsibility',
      lines: [
        'We offer this test version as it is, with no promise that it is always available or free of mistakes.',
        'Nothing here takes away rights the law gives you, or our responsibility where the law does not let us limit it.',
      ],
    },
    {
      heading: 'Leaving',
      lines: ['You can stop at any time: Settings, then Delete all my data.'],
    },
    { heading: 'If this changes', lines: ['We change this page and its date.'] },
  ],
};

export const LEGAL_PAGE_WORDS = { questions: 'Questions:' } as const;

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
// - the shared percent: one figure a membership, gone when sharing stops, on leaving, on delete all,
//   when the next season begins and 30 days after its season ends (weight/store.ts);
// - the week's averages: from an iPhone only, passed on with one private message and kept nowhere here
//   (US-305); a phone that reads Health Connect is refused one (routes/coaches.ts);
// - nothing read from Health Connect reaches a coach: a check-in from there is kept with its origin and
//   left out of what a coach mentioned in a group and Auto's round-up are given, and out of who leads,
//   holds the crown or met a target there (scoring/health-connect.ts, chat/facts.ts, chat/audience.ts);
// - steps and distance shared: one total a week a kind, gone when sharing stops, on leaving, on
//   delete all and 30 days after its season ends (activity/store.ts); never scored, never sent on;
// - the week ahead (PRD-004): a week plan's days go at noon the day before or once gone by
//   (plans/week-job.ts), a told big night two days after its date (big-nights/jobs.ts), the week's
//   dinners 14 days after their week (dinners/store.ts), a start of a workout after 2 hours
//   (training/store.ts), a goal and its figures 30 days after the season or their last change
//   (goals/store.ts), the weekly marks when the week is counted and the totals after two years
//   (usage/); which facts Auto is given are chat/ahead-facts.ts and leagues/words.ts;
// - what people do together (PRD-009): a room and everyone's progress in it a day after it ends
//   (ROOM_KEPT_MS, together/schemas.ts), a group's dinners and their list 14 days after their week
//   (GROUP_DINNERS_KEPT_DAYS, dinners/shared-schemas.ts); no coach is given either (chat/audience.ts);
// - a workout with the watch (PRD-009): the watch saves it to Apple Health and shows its heart rate,
//   which is in nothing that crosses to the iPhone (docs/watch-link.md, "What may never cross");
// - an iPad is said once, at the top, and not at every "phone" (US-906);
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

export const UPDATED = 'Last updated: 23 December 2026';

export const PRIVACY: LegalPage = {
  title: 'Fourteen: privacy policy',
  updated: UPDATED,
  contact: 'privacy@automatos.app',
  sections: [
    {
      heading: 'Who runs Fourteen',
      lines: [
        'Fourteen is made and run by Automatos AI. It is for adults, 18 and over, in private groups that people join by invite.',
        'Fourteen runs on an iPad too. Where this page says your phone, or an iPhone, the same is true of an iPad, and what stays on your phone stays on that iPad.',
      ],
    },
    {
      heading: 'What we keep',
      lines: [
        'Your email, to sign you in. Clerk, our sign-in provider, holds it.',
        'The name your groups see, the groups you are in (five at most), your targets, your dry-day answers, your check-ins (the kind of session, how long and when, and that it came from Health Connect if it did) and the scores worked out from them.',
        'What you post in a group, and what you say to the coaches: Auto, Trainer, Chef, Physio and Sleep.',
        'If you share your weight as a percent with a group: the figure its board shows and the week before’s, only while you share it. Never your weight itself.',
        'If you share your steps or your distance with a group: one total a week (your steps, or the kilometres of your sessions), only while you share it. Never a single day or session.',
        'Your settings for each group: what it sees, whether you have stepped back from its boards, and whether it is muted.',
        "The workouts and recipes in your book, the ones you share with a group, the dinners Chef plans for your week and the programmes Trainer writes, if you keep them, the days you say you plan to train, and your cheers.",
        'A big night ahead, only if you choose to tell a group about it: its date and what kind of night it is.',
        'That you started a workout, if you switch on telling a group: for two hours.',
        'If you train together with a group: the workout, that you joined, the move you’re on and when you finish.',
        'If you share your dinners with a group, or use the list of someone who did: the dinners, the list, what you ticked and what you added.',
        'Whether you count for your group’s team in a league, if you say “Count me in”.',
        'If you add the money you kept to a group’s goal: that one figure, only while you add it. Never how many drinks you did not have or what one costs.',
        'Each week, yes or no to four things: whether you opened Fourteen, checked in by hand, answered the dry question and talked to a coach. Once the week is counted we keep only totals, with no names and no groups in them. Settings has the switch that stops it.',
        'Photos you add to a group, to a check-in or for a coach. We take out the hidden details a photo can carry, such as where and when it was taken, before we keep it.',
        'What the coaches remember from your private chats. You can read it and make them forget it in the app.',
        'A press of the pint button, with a line in a group only if you choose to tell them.',
        "Your phone's notification address, if you allow notifications.",
        'Reports you make, and the people you block.',
      ],
    },
    {
      heading: 'Why, and your consent',
      lines: [
        'We use it to run Fourteen for you and your group, and the weekly totals above to see whether Fourteen works. We use it for nothing else. We do not sell it, show ads or track you across other apps.',
        'Dry days and training say something about your health, so we ask for your consent after you sign in, before any of your answers, check-ins or chats are kept. You can withdraw it at any time by deleting your data in Settings.',
        'Some things are asked for on their own, and stay off until you turn them on: sharing your weight with a group as a percent, sharing your steps or your distance with a group, letting the coaches see your week (on an iPhone only), telling a group when you start a workout, counting for your group’s team in a league, and adding the money you kept to a group’s goal. You can turn each off again at any time.',
      ],
    },
    {
      heading: 'What stays on your phone',
      lines: [
        'Your weight in kilos. It is never sent to us. If you choose to share it with a group as a percent, your phone works out the change since the season began and sends only that.',
        'Your steps, the distance of a session, your hours asleep and your resting heart rate, if you choose to see them. Fourteen asks for each one on its own, reads it on your phone and shows it only to you. None of it is sent to us unless you let the coaches see your week, which only an iPhone offers, and then only as averages, or you share your steps or your distance with a group, and then only that week’s total. Your hours asleep and your resting heart rate are never shared with a group.',
        'The kilos you lifted, how far you have stepped up a programme, the drinks you did not have and what one costs. The money you kept too, unless you add it to a group’s goal, and then only that one figure is sent.',
        'A big night you keep to yourself. If you ask for a plan of a week with one in it, your phone sends its date and nothing else, so the plan can leave the next morning free, and we do not keep it.',
        'What you tick on your own shopping list, and the reminders of the days you plan to train.',
        'Your workouts as Apple Health or Health Connect holds them. Fourteen reads the kind, the length and the time to make a check-in, and sends only that.',
        'Your heart rate in a workout: it is shown on your watch and kept in Apple Health. We never receive it.',
        'A workout done with your watch is saved to Apple Health. We receive what a check-in is now: when, how long and what kind.',
        'What Fourteen puts on your Apple Watch, if you use it there: your week, your group’s name and its table by initial and score, workouts to start, and how far the others are when you train together. Your iPhone hands it to your watch and we have no part in it. Signing out, leaving your last group or deleting your data clears it.',
        'What a home-screen widget shows, if you add one: your group, its week and your sessions, as the app last read them. Anyone who can see your home screen can see it.',
        "What your phone's app store says about your age, where it can say. Fourteen reads it once before you sign up, goes no further if it says you are under 18, and never sends it to us.",
      ],
    },
    {
      heading: 'What your group sees',
      lines: [
        'Your name, check-ins, dry days, sessions and score, and what you post, photos included. Settings shows what the group sees and lets you turn parts of it off: a check-in photo is hidden with your check-ins.',
        'A check-in, a dry day and a plan to train count in each group you are in. What you post and your photos go only to the group you choose. No group is told that you are in another.',
        "If you share your weight as a percent, the group's board shows the change since the season began, at most 1% a week of it.",
        "If you share your steps or your distance, the group's Steps or Distance board shows your week's total. It never counts towards the score or the crown, and the coaches never get it.",
        'The days you plan to train, while you share your check-ins, so your group can see who is in together. A big night you tell it about. That you are training now, if you switched that on.',
        'If you train together: that you joined, the move you’re on and when you finish.',
        'If you share your dinners: the dinners, the shopping list, what you ticked and what you added.',
        'If you add the money you kept to your group’s goal: the total, and how many add to it. If only you add to it, the total is your figure.',
        'If your group is in a league, the other groups see your group’s name, its team score each week and its crowns. They never see your name or your figures. Your score counts in the team’s average only if you say “Count me in”.',
        'If you step back from a group, you are off its boards and still in its chat, and the app tells nobody.',
        'Your group never sees your private chats with the coaches.',
      ],
    },
    {
      heading: 'Who handles it for us',
      lines: [
        'The Automatos AI platform runs the coaches, the group chat and what the coaches remember.',
        "Anthropic: its models write the coaches' replies, so it receives what you say to them. A press of the pint button is sent to Auto as a message from you, saying you are thinking about having a drink.",
        'Nothing Fourteen reads from Health Connect, on Android, goes to a coach. A workout it reads there makes a check-in for you and your groups, and that check-in is left out of what we send Automatos AI and Anthropic. A check-in you type in by hand is not, and nor is what you write yourself.',
        'On an iPhone, if you let the coaches see your week, your averages for the last seven days (sessions and minutes, hours asleep, resting heart rate and steps) go to Automatos AI and Anthropic with each private message to Auto, Trainer, Physio or Sleep, for that one reply. We do not keep them. What a coach says back is kept, as every reply is, and may mention one. Your weight never goes, and Chef and your group never get any of it.',
        'A photo you send a coach (a food photo for Chef, one of what is in your kitchen for a recipe, or one with a group post that asks a coach) goes to Automatos AI and Anthropic with that one message, so the coach can see it. Automatos AI does not keep it. Any other photo you post to your group, and any you add to a check-in, is never sent to a coach.',
        'When you ask Trainer or Chef for a workout, a programme, a recipe or a week of dinners, Automatos AI and Anthropic receive what you chose and typed on that form.',
        'When someone asks a coach something in the group, and for the Sunday round-up, Anthropic also receives the recent group chat, the names the group sees, the latest check-ins, who leads, holds the crown or met their target that week, who plans to train on which day, the big nights told to that group, and how your group stands in its league, with the name of another group in it. Never the goal’s figures, and nothing that rests on a workout read from Health Connect.',
        'OpenRouter and Google: models that pick out, and later look up, what is worth remembering from your private chats, so they receive those words.',
        'Clerk: sign-in. Railway: the servers and databases.',
        'wger, an open database of exercises and foods: Fourteen keeps its own copy of it, and recipes may show calories and protein a portion, worked out by Fourteen from its food data (from Open Food Facts). Fourteen sends wger nothing about anyone.',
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
        'A big night you told a group about: two days after it. The week’s dinners: two weeks after their week. A programme: until you delete it or your data.',
        'A room you trained in: a day. A group’s dinners: two weeks after their week.',
        'The figure you add to a goal: until you stop adding it, leave the group or delete your data, and at most until 30 days after the season ends, or after the goal last changed if that is later.',
        '“Count me in” a league: until you turn it off, your group leaves the league, or you leave the group or delete your data.',
        'What we count of your week: about eight days. The totals with no names in them: two years.',
        'A weight percent you share: until you stop sharing it, leave the group or delete your data, and at most until 30 days after the season ends.',
        'The week’s steps or distance you share: until you stop sharing it, leave the group or delete your data, and at most until 30 days after the season ends.',
        'Your photos: up to 90 days, kept privately. You can delete one at any time, and the ones in a group go when you leave it. They all go when you leave your last group or delete your data, the ones you sent Chef too. A photo you never use is deleted within a day. If someone reported a photo, a copy of it stays with the report for up to 90 days, even after the photo is deleted.',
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
      lines: [
        'Auto, Trainer, Chef, Physio and Sleep are AI, not people. They can be wrong. Check anything that matters.',
        'Physio and Sleep give general ideas about moving and resting. They are not a physiotherapist or a doctor, and do not say what is wrong with you.',
      ],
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
        'It stays yours, photos included. You let us store it, show it to the group you post it in and pass it to the coaches, so the app works.',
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

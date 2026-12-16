# Deleting an account on request (by email)

For whoever answers a request sent to the privacy address. The public page `/delete-account`
(`server/src/legal/delete-account.ts`) promises: "We will reply and delete it, with everything this
page says is deleted." This page is how that promise is kept. It gives no time limit, and neither
does the page.

The server has a command for it: `npm run erase` (`server/src/erase-cli.ts`). It sets the same mark
the app's "Delete all my data" sets and lets the server finish the deletion itself: the server's
job then runs the same steps as `DELETE /v1/me` (`server/src/people/erase.ts`), in the same order,
and retries until they are done. The command deletes nothing itself, and prints no name or email:
only the person's id on the server (`fourteen:…`, the id its log lines carry) and times. Nobody runs
SQL on the production database for this. Never delete rows by hand: the order matters (the
Automatos end user, then Clerk, then the membership as leaving ends it, then the rows), and a
hand-made delete would skip the chat tombstones and the kept sign-in hash. The commands below are
run against a test database by `server/src/__tests__/erase-by-hand.test.ts`, which reads them from
this page.

## 1. Confirm it is the account holder

1. The request must come **from** the email address the account signs in with. A request from any
   other address gets one answer: write again from that address, or use the app (Me, Settings,
   Delete all my data).
2. In the Clerk dashboard (Fourteen's production application, "Users"; check the name on screen),
   search for that address. No user: answer that no Fourteen account uses that address, and stop.
   Copy the user's id (it starts `user_`).
3. Reply **to the address Clerk holds** (not to a Reply-To header), saying the account and its data
   will be deleted, what is kept (section 4), and asking them to answer "yes" from that address.
   Their answer from it confirms they control the address. Without an answer, delete nothing.

## 2. Mark the account for deletion

Open a shell on the production server's service (Railway: the service, then its shell, or
`railway ssh`), in the app's folder (`/app`), where `DATABASE_URL` is already set. With the user id
from step 1.2 in place of `USER_ID`, first look:

```bash
npm run erase -- status USER_ID
```

It prints one line, `erase status: <state>: …`:

- **`none`:** the person signed up but never reached the server. Delete the user in the Clerk
  dashboard ("Delete user"); there is nothing else to delete. Go to step 3.
- **`deleting`:** a deletion is already under way. Go to step 3.
- **`deleted`:** it is already done. Go to step 3.
- **`not deleting`:** set the mark:

```bash
npm run erase -- start USER_ID --yes
```

It must say `erase start: marked`. Run again, it says `nothing changed` and changes nothing; without
`--yes` it changes nothing either. From the moment it is marked every route but `DELETE /v1/me`
refuses the account (`server/src/http/erase-guard.ts`): if the person opens the app it shows
"Deleting your data". Never delete the Clerk user by hand while the server holds the person: the
server deletes it as one of its steps.

## 3. Check that it finished

The server's job runs every minute and takes up any deletion marked more than ten minutes ago
(`ERASE_FINISH_AFTER_MS`, `server/src/people/erase.ts`); the `start` line says from when. After
about fifteen minutes, run the `status` command from step 2 again: **`deleted`** (for about an hour,
while the sign-in hash is kept) or **`none`** means the deletion is done. **`deleting`** still means
a step is failing and the job retries every minute: the line says which steps are done, and the
server's log shows `erase.failed` with the person's id and the kind of failure. Then answer the
person that their account is deleted.

## 4. What the reports table keeps

`reports` is the one table that keeps anything of theirs, and only as `/delete-account` says:

- A report **about** a message they wrote keeps the message's words; its `author_person_id` becomes
  empty when their row goes (`ON DELETE SET NULL`).
- A report **about** a photo of theirs keeps a copy of the picture (`report_pictures`), which goes when
  the report does.
- A report **they made** keeps the reported words, the reason and their note; its `reporter_id`
  becomes empty the same way.
- Each report is deleted by the server's job `REPORT_RETENTION_DAYS` days after it was made (90 by
  default; the page states the live value). Nothing here needs a hand.
- A report on a coach's private reply is held by Automatos AI; the row here keeps only Automatos's
  answer.

Also kept, as the page says: for about an hour, a SHA-256 of the Clerk user id (`erased_accounts`),
so an old sign-in cannot make the account again; and the database's backups until they expire.

## Owed

- A record of who asked and when: keep the email thread; the server keeps no log of the request.

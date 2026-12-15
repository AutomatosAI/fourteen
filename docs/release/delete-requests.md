# Deleting an account on request (by email)

For whoever answers a request sent to the privacy address. The public page `/delete-account`
(`server/src/legal/delete-account.ts`) promises: "We will reply and delete it, with everything this
page says is deleted." This page is how that promise is kept. It gives no time limit, and neither
does the page.

There is no admin tool. The safe way by hand is to set the same mark the app's "Delete all my data"
sets and let the server finish the deletion itself. That is one parameterised `UPDATE` on one column.
The server's job then runs the same steps as `DELETE /v1/me` (`server/src/people/erase.ts`), in
the same order, and retries until they are done. Never delete rows by hand: the order matters (the
Automatos end user, then Clerk, then the membership as leaving ends it, then the rows), and a
hand-made delete would skip the chat tombstones and the kept sign-in hash. The SQL below is run
against a test database by `server/src/__tests__/erase-by-hand.test.ts`, which reads it from this page.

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

On the production database, with the user id from step 1.2 in place of `USER_ID`. First look:

```sql
SELECT id, erasing_at, clerk_deleted_at FROM people WHERE clerk_user_id = 'USER_ID';
```

- **No row:** the person signed up but never reached the server. Delete the user in the Clerk
  dashboard ("Delete user"); there is nothing else to delete. Go to step 3.
- **A row with `erasing_at` set:** a deletion is already under way. Go to step 3.
- **A row with `erasing_at` empty:** set the mark:

```sql
UPDATE people SET erasing_at = now() WHERE clerk_user_id = 'USER_ID' AND erasing_at IS NULL;
```

It must say `UPDATE 1`. From that moment every route but `DELETE /v1/me` refuses the account
(`server/src/http/erase-guard.ts`): if the person opens the app it shows "Deleting your data".
Never delete the Clerk user by hand while a row exists: the server deletes it as one of its steps.

## 3. Check that it finished

The server's job runs every minute and takes up any deletion marked more than ten minutes ago
(`ERASE_FINISH_AFTER_MS`, `server/src/people/erase.ts`). After about fifteen minutes, run the
`SELECT` from step 2 again: **no row** means the deletion is done. A row still there means a step is
failing and the job retries every minute; the server's log shows `erase.failed` with the row's
`id` and the kind of failure. Then answer the person that their account is deleted.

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

- An admin tool or a server command for this, so nobody runs SQL on production by hand. Not built.
- A record of who asked and when: keep the email thread; the server keeps no log of the request.

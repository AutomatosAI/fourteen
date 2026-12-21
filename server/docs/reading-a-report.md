# Reading a report

For the person named to read reports. A report is in the `reports` table; the webhook (when set)
sends only its id. Read it from the production database with `psql "$DATABASE_URL"` (Railway's
database shell gives the same), never by copying rows anywhere else. Put the report's id where
`<reportId>` is. `src/__tests__/reading-a-report.test.ts` runs every query on this page, so a
change to the tables that breaks one fails the server's tests.

## The report

```sql
SELECT r.id, r.reported_at::text AS reported_at, r.target, r.target_id, r.reason, r.note, r.words,
       r.author_coach, author.display_name AS author_name, reporter.display_name AS reporter_name,
       g.name AS group_name, r.automatos_status,
       EXISTS (SELECT 1 FROM report_pictures rp WHERE rp.report_id = r.id) AS has_picture
  FROM reports r
  LEFT JOIN people author ON author.id = r.author_person_id
  LEFT JOIN people reporter ON reporter.id = r.reporter_id
  LEFT JOIN groups g ON g.id = r.group_id
 WHERE r.id = '<reportId>';
```

A `private_reply` report keeps no words: Automatos holds the report of it (its own report route,
for the person), and `automatos_status` says it took it. A `team` report is of another group's name in
a league: `words` is the name, `target_id` the team's id there (`league_teams.team_id`), and `group_name`
the reporter's own group. A `library` report is of a recipe or a workout in the library everyone has:
`words` is every text in it as it stood, `author_coach` the coach who wrote it, `target_id` its id in
`book_library`, and no author or group is named. Dates are read as text, never turned into
a date in your own time zone.

## The reported picture

When `has_picture` is true, the report kept a copy of the picture it was made about (a photo line,
a check-in's picture, or a picture sent with a message). It is a JPEG with no metadata. This query
gives it as base64:

```sql
SELECT encode(b.bytes, 'base64') AS picture
  FROM report_pictures rp
  JOIN photo_blobs b ON b.key = rp.blob_key
 WHERE rp.report_id = '<reportId>';
```

To look at it, write it to a file on your own computer, open it, and delete the file when you are
done:

```sh
psql "$DATABASE_URL" -At -c "<the query above, on one line>" | base64 -d > reported.jpg
```

Never forward the file. The copy is deleted with the report after `REPORT_RETENTION_DAYS`.

// Generated from src/watch/look/strings.ts and src/today/dot-numerals.ts.
// Never edited by hand: run `npx tsx scripts/generate-watch-theme.ts`.
// scripts/__tests__/watch-theme.test.ts fails when it is stale.

enum Words {
  static let openIPhone = Said(.quiet("Open Fourteen "), .loud("on your iPhone."))
  static let today = "Today"
  static func ofLamps(lamps: Int) -> String {
    "of \(lamps)"
  }
  static func score(score: Int, lamps: Int) -> Said {
    Said(.loud("\(score)"), .quiet(" of \(lamps)"))
  }
  static func scoreSaid(score: Int, lamps: Int) -> String {
    "\(score) of \(lamps) this week."
  }
  static let noWeek = "No week running"
  static func trained(_ count: Int) -> Said {
    count == 1
      ? Said(.loud("1"), .quiet(" has trained today"))
      : Said(.loud("\(count)"), .quiet(" have trained today"))
  }
  static let trainedNone = "Nobody has trained yet today"
  static let dryAsk = "Dry today?"
  static let yes = "Yes"
  static let no = "No"
  static let slip = Said(.quiet("Noted. "), .loud("Back on it tomorrow."))
  static let pintButton = "Thinking about a drink?"
  static func pintAsk(group: String) -> String {
    "Tell \(group) you’re thinking about a pint?"
  }
  static let pintTell = "Tell them"
  static let notNow = "Not now"
  static let pintAsking = "Asking your iPhone…"
  static let pintSent = Said(.quiet("Sent "), .loud("to your group."))
  static let pintAway = Said(.quiet("Your iPhone isn’t near. "), .loud("Nothing was sent."))
  static let pintSilent = Said(.quiet("No answer yet. "), .loud("Look on your iPhone to see if it was sent."))
  static let pintSignedOut = Said(.loud("Nothing was sent."), .quiet(" Open Fourteen on your iPhone."))
  static let pintNoSignal = Said(.quiet("Your iPhone has no signal. "), .loud("Nothing was sent."))
  static let pintBusy = Said(.quiet("Auto is still answering. "), .loud("Nothing was sent."), .quiet(" Try in a moment."))
  static let pintLate = Said(.quiet("That took too long. "), .loud("Nothing was sent."))
  static let pintUnread = Said(.loud("Nothing was sent."), .quiet(" Update Fourteen on your watch and iPhone."))
  static let pintRefused = Said(.loud("Nothing was sent."))
  static let stillTrying = "Still trying."
  static let askedAway = Said(.quiet("Your iPhone isn’t near. "), .loud("Nothing was changed."))
  static let askedSilent = Said(.quiet("No answer yet. "), .loud("Look on your iPhone."))
  static let askedNotHere = Said(.quiet("Your iPhone "), .loud("no longer has this workout."))
  static let askedSignedOut = Said(.loud("Nothing was changed."), .quiet(" Open Fourteen on your iPhone."))
  static let askedLate = Said(.quiet("That took too long. "), .loud("Nothing was changed."))
  static let askedUnread = Said(.loud("Nothing was changed."), .quiet(" Update Fourteen on your watch and iPhone."))
  static let askedRefused = Said(.loud("Nothing was changed."))
  static let gaveWay = Said(.quiet("You started a later workout on your iPhone. "), .loud("That one carries on."))
  static let workout = "Workout"
  static let nextSession = "Next session"
  static let lastDone = "Last one you did"
  static func minutesShort(_ count: Int) -> String {
    count == 1
      ? "1 min"
      : "\(count) min"
  }
  static let writtenByAI = "Written by AI"
  static let noWorkouts = Said(.quiet("No workouts here yet. "), .loud("Open Fourteen on your iPhone."))
  static let notHere = Said(.quiet("This watch "), .loud("no longer has that workout."))
  static let anotherRunning = Said(.loud("Another workout is running."), .quiet(" Starting this ends it."))
  static let start = "Start"
  static let rest = "Rest"
  static let done = "Done"
  static let skip = "Skip"
  static let pause = "Pause"
  static let carryOn = "Carry on"
  static let paused = "Paused"
  static let last = "Last one"
  static let thenRest = "Then: rest"
  static func then(move: String) -> String {
    "Then: \(move)"
  }
  static func next(move: String) -> Said {
    Said(.quiet("Next: "), .loud("\(move)"))
  }
  static let nextTitle = "Next"
  static func round(round: Int, rounds: Int) -> String {
    "Round \(round) of \(rounds)"
  }
  static func reps(_ count: Int) -> String {
    count == 1
      ? "1 rep"
      : "\(count) reps"
  }
  static func seconds(_ count: Int) -> String {
    count == 1
      ? "1 second"
      : "\(count) seconds"
  }
  static func minutes(_ count: Int) -> String {
    count == 1
      ? "1 minute"
      : "\(count) minutes"
  }
  static func timeLeft(time: String) -> String {
    "\(time) left"
  }
  static let finish = "Finish"
  static let finishAsk = "Finish this workout now?"
  static let keepGoing = "Keep going"
  static let phoneAway = "Your iPhone isn’t near"
  static let carryOnHere = "Carry on here"
  static func heartSaid(_ count: Int) -> String {
    count == 1
      ? "Heart rate 1"
      : "Heart rate \(count)"
  }
  static let others = "The others"
  static func steps(step: Int, steps: Int) -> Said {
    Said(.loud("\(step)"), .quiet(" of \(steps)"))
  }
  static let finished = "Finished"
  static let stopped = "Stopped"
  static let notStarted = "Not started"
  static let alone = "Nobody else is in yet."
  static let lastKnown = "last known"
  static func took(_ count: Int) -> String {
    count == 1
      ? "1 minute."
      : "\(count) minutes."
  }
  static let todaysSession = "That’s today’s session."
  static let saving = "Saving…"
  static let notSaved = "Not saved to Apple Health. Check in on your iPhone."
  static func short(_ count: Int) -> Said {
    count == 1
      ? Said(.loud("1 minute."), .quiet(" Under 20 doesn’t count for the week."))
      : Said(.loud("\(count) minutes."), .quiet(" Under 20 doesn’t count for the week."))
  }
  static let thrownAway = Said(.quiet("Under a minute, so "), .loud("it wasn’t kept."))
  static let healthTitle = "Before you start"
  static let healthSaves = "Fourteen saves this workout to Apple Health, so it checks in by itself."
  static let healthHeart = "It shows your heart rate while you train. That stays on your watch and in Apple Health."
  static let healthOnlyOne = "Your watch runs one workout at a time. Starting this ends one in another app."
  static let healthNext = "Your watch asks you next. Say no and the workout still runs."
  static let healthContinue = "Continue"
  static let healthRefused = Said(.loud("No heart rate, and not saved."), .quiet(" To allow it, open the Health app on your iPhone."))
  static let tookOver = Said(.quiet("Another app has started a workout. "), .loud("This one goes on, with no heart rate."), .quiet(" Keep your wrist up to feel the taps."))
  static let noSession = Said(.loud("No heart rate this time."), .quiet(" Keep your wrist up to feel the taps."))
  static let group = "Group"
  static let you = "You"
  static let noTable = "No scores yet this week."
  static func placeSaid(place: Int, initial: String, score: Int) -> String {
    "\(place), \(initial), \(score)"
  }
  static let crownSaid = "has the crown"
}

enum DotGlyph {
  static let columns = 5
  static let rows = 7
  static let digits = [
    [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
    [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
    ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
    ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
    ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
    ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
    ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
    [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
    [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  ]
}

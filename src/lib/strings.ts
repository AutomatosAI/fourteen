// The calendar's words, shared by every feature that names a day or a month (src/lib/calendar.ts).
// English in version 1, as the rest of the copy.

export const CALENDAR_COPY = Object.freeze({
  months: Object.freeze([
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]),
  /** Monday first, as a Fourteen week runs. */
  weekdays: Object.freeze([
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ]),
  /** One letter a day, over a week's columns (C-08, C-15). */
  weekdayLetters: Object.freeze(['M', 'T', 'W', 'T', 'F', 'S', 'S']),
});

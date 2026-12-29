// Facts about the bar, in one place. Checked against the bar's own site
// (littleredhenseattle.com, home, visit and about pages) on 2026-12-28.

export const TIME_ZONE = 'America/Los_Angeles';
export const ADDRESS = '7115 Woodlawn Ave NE, Seattle, WA 98115';
export const BAR_CALENDAR = 'https://www.littleredhenseattle.com/calendar.html';

/** Opening and closing by weekday, Sunday first. Closing hours past 24 are after midnight. */
export const HOURS = [
  { opens: 15, closes: 24 },
  { opens: 15, closes: 24 },
  { opens: 15, closes: 24 },
  { opens: 15, closes: 25.5 },
  { opens: 15, closes: 25.5 },
  { opens: 15, closes: 26 },
  { opens: 15, closes: 26 },
];

/** What happens every week. `starts` is the first start time, used for calendar files. */
export const WEEKLY = [
  { day: 'Monday', name: 'Line Dance Party', time: 'Practice 8 PM • Party 9 PM', starts: '20:00', description: 'Learn the moves, then hit the floor. All levels welcome.' },
  { day: 'Tuesday', name: 'Bluegrass Jam', time: '7:30 PM • Tequila Tuesday', starts: '19:30', description: 'Bring your instrument and join in: banjos, fiddles, guitars, the more the merrier.' },
  { day: 'Wednesday', name: 'Karaoke Night', time: '9 PM – 1:30 AM • with DJ Forrest Gump', starts: '21:00', description: 'Grab the mic and channel your inner country star.' },
  { day: 'Thursday', name: 'Two-Step Lessons & Live Band', time: 'Intermediate 7 PM • Beginner 8 PM • Band 9 PM', starts: '19:00', description: 'Learn the two-step, then try it with a live band.' },
  { day: 'Friday', name: 'Weekend Live Music', time: 'Cover from 7 PM • Band 9 PM', starts: '21:00', description: 'Headliners on the stage and a full dance floor.' },
  { day: 'Saturday', name: 'Weekend Live Music', time: 'Cover from 7 PM • Band 9 PM', starts: '21:00', description: 'Headliners on the stage and a full dance floor.' },
  { day: 'Sunday', name: 'Open Mic Jam & Showcase', time: 'Artist showcase 5–7 PM • Open mic 7:30 PM', starts: '17:00', description: 'An artist showcase, then the Bodacious Open Mic.' },
];

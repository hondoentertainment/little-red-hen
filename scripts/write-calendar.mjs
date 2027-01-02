// Writes weekly.ics from the schedule in js/venue.js. Run after changing the schedule.
import { writeFileSync } from 'node:fs';
import { weeklyIcs } from '../js/nights.js';

writeFileSync(new URL('../weekly.ics', import.meta.url), weeklyIcs());

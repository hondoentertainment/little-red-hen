// The dances and where the feet go. No page access here, so it can all be tested in Node.
//
// Each step is [foot, x, y, beats, say, how]. Distances are in shoe lengths from where the pattern
// starts, x to the dancer's right and y forwards. `travel` is where the next time through starts from.

const TOUCH = 'touch'; // the foot lands without taking weight

export const DANCES = {
  'two-step': {
    name: 'Two-step', night: 'Thursday', bar: 4, tempo: 130, partner: true, flipY: true,
    about: 'Two quick steps, then two slow ones, travelling counter-clockwise around the floor. Quick steps take one beat and slow steps take two.',
    start: { L: [-0.35, -1], R: [0.35, 0] },
    travel: { x: 0, y: 3, turn: 0 },
    steps: [
      ['L', -0.35, 0.5, 1, 'quick', 'Short step {way}'],
      ['R', 0.35, 1, 1, 'quick', 'Short step {way}, passing the other foot'],
      ['L', -0.35, 2, 2, 'slow', 'Long step {way}, and hold a beat'],
      ['R', 0.35, 3, 2, 'slow', 'Long step {way}, and hold a beat'],
    ],
  },
  'electric-slide': {
    name: 'Electric Slide', night: 'Monday', bar: 4, tempo: 110, partner: false,
    about: 'A line dance of 18 counts by Ric Silver, 1976. It ends a quarter turn to the left, so you start again facing the next wall.',
    start: { L: [-0.35, 0], R: [0.35, 0] },
    travel: { x: -0.35, y: -1.25, turn: 90 },
    steps: [
      ['R', 1.35, 0, 1, 'right', 'Step to the right'],
      ['L', 1.6, -0.55, 1, 'behind', 'Cross behind the right foot'],
      ['R', 2.35, 0, 1, 'right', 'Step to the right'],
      ['L', 1.65, 0, 1, 'scuff', 'Scuff beside the right foot, no weight', TOUCH],
      ['L', 0.65, 0, 1, 'left', 'Step to the left'],
      ['R', 0.4, -0.55, 1, 'behind', 'Cross behind the left foot'],
      ['L', -0.35, 0, 1, 'left', 'Step to the left'],
      ['R', 0.35, 0, 1, 'scuff', 'Scuff beside the left foot, no weight', TOUCH],
      ['R', 0.35, -0.8, 1, 'back', 'Step back'],
      ['L', -0.35, -1.6, 1, 'back', 'Step back'],
      ['R', 0.35, -2.4, 1, 'back', 'Step back'],
      ['L', -0.35, -2.4, 1, 'touch', 'Touch beside the right foot, no weight', TOUCH],
      ['L', -0.35, -1.6, 1, 'forward', 'Step forward'],
      ['R', 0.35, -1.6, 1, 'touch', 'Touch beside the left foot, no weight', TOUCH],
      ['R', 0.35, -2.4, 1, 'back', 'Step back'],
      ['L', -0.35, -2.4, 1, 'touch', 'Touch beside the right foot, no weight', TOUCH],
      ['L', -0.35, -1.6, 1, 'forward', 'Step forward'],
      ['R', -0.35, -0.9, 1, 'turn', 'Scuff forward and swing a quarter turn left', TOUCH],
    ],
  },
  waltz: {
    name: 'Country waltz', night: 'Thursday', bar: 3, tempo: 96, partner: true, flipY: true,
    about: 'Three even steps to each bar: one that travels, then two small ones. Lean on the first.',
    start: { L: [-0.35, 0], R: [0.35, 0] },
    travel: { x: 0, y: 2, turn: 0 },
    steps: [
      ['L', -0.35, 1, 1, 'one', 'Step {way}'],
      ['R', 0.35, 1, 1, 'two', 'Close beside the other foot'],
      ['L', -0.35, 1, 1, 'three', 'Step in place'],
      ['R', 0.35, 2, 1, 'one', 'Step {way}'],
      ['L', -0.35, 2, 1, 'two', 'Close beside the other foot'],
      ['R', 0.35, 2, 1, 'three', 'Step in place'],
    ],
  },
  swing: {
    name: 'Swing', night: 'Friday', bar: 4, tempo: 120, partner: true, flipY: false,
    about: 'The easy six-count version: two slow steps side to side, then a rock back and return.',
    start: { L: [-0.35, -0.7], R: [0.35, 0] },
    travel: { x: 0, y: 0, turn: 0 },
    steps: [
      ['L', -0.95, 0, 2, 'slow', 'Step to the side, and hold a beat'],
      ['R', 0.35, 0, 2, 'slow', 'Shift your weight back to this foot, and hold a beat'],
      ['L', -0.35, -0.7, 1, 'rock', 'Rock back behind you'],
      ['R', 0.35, 0, 1, 'step', 'Step in place'],
    ],
  },
};

const other = { L: 'R', R: 'L' };

/** The dance from one partner's side: the follower mirrors the leader, and backs up where the leader goes forward. */
export function forRole(dance, role = 'lead') {
  const follow = dance.partner && role === 'follow';
  const y = (value) => (follow && dance.flipY && value ? -value : value);
  let beat = 0;
  const steps = dance.steps.map(([foot, sx, sy, beats, say, how, kind]) => {
    const step = {
      foot: follow ? other[foot] : foot, x: follow ? -sx : sx, y: y(sy), beat, beats, say,
      how: how.replace('{way}', follow ? 'back' : 'forward'), touch: kind === TOUCH,
    };
    beat += beats;
    return step;
  });
  const { L, R } = dance.start;
  const start = follow ? { L: [-R[0], y(R[1])], R: [-L[0], y(L[1])] } : { L, R };
  return { steps, start, travel: { ...dance.travel, y: y(dance.travel.y) }, beats: beat };
}

const turned = ([x, y], degrees) => {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

/** Both feet on the floor after `count` steps from the very start, with the way they point in degrees, left positive. */
export function feetAfter(pattern, count) {
  const { steps, start, travel } = pattern;
  let origin = [0, 0];
  let facing = 0;
  const put = ([x, y]) => {
    const [dx, dy] = turned([x, y], facing);
    return [origin[0] + dx, origin[1] + dy];
  };
  const rounds = Math.floor(count / steps.length);
  for (let i = 0; i < rounds; i += 1) {
    origin = put([travel.x, travel.y]);
    facing += travel.turn;
  }
  const feet = { L: put(start.L), R: put(start.R) };
  const done = count % steps.length;
  for (const step of steps.slice(0, done)) feet[step.foot] = put([step.x, step.y]);
  return { L: feet.L, R: feet.R, facing };
}

/** How many steps have begun by `beat`. Zero before the music starts. */
export function stepsBegun(pattern, beat) {
  if (beat < 0) return 0;
  const rounds = Math.floor(beat / pattern.beats);
  const within = beat - rounds * pattern.beats;
  return rounds * pattern.steps.length + pattern.steps.filter((step) => step.beat <= within + 1e-6).length;
}

/** The step numbered `index` from the very start, with the beat it falls on. */
export function stepNumber(pattern, index) {
  const round = Math.floor(index / pattern.steps.length);
  const step = pattern.steps[index % pattern.steps.length];
  return { ...step, at: round * pattern.beats + step.beat };
}

/**
 * Scores taps against the steps. Each tap is { foot, beat }. A step counts when the right foot lands
 * within a third of a beat; `drift` is how late (or early, below zero) those landed on average, in beats.
 */
export function scoreTaps(pattern, taps, total) {
  const used = new Set();
  let hits = 0;
  let wrongFoot = 0;
  let drift = 0;
  for (let i = 0; i < total; i += 1) {
    const step = stepNumber(pattern, i);
    const near = taps
      .map((tap, id) => ({ ...tap, id, off: tap.beat - step.at }))
      .filter(({ id, off }) => !used.has(id) && Math.abs(off) <= 1 / 3)
      .sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
    const hit = near.find(({ foot }) => foot === step.foot);
    if (hit) {
      hits += 1;
      drift += hit.off;
    } else if (near.length) wrongFoot += 1;
    const taken = hit ?? near[0];
    if (taken) used.add(taken.id);
  }
  return { hits, total, wrongFoot, missed: total - hits - wrongFoot, extra: taps.length - used.size, drift: hits ? drift / hits : 0 };
}

/** Beats per minute from the times of taps, in milliseconds. Null until there are enough close together. */
export function tappedTempo(times) {
  let run = [];
  for (const time of times) run = run.length && time - run.at(-1) > 2000 ? [time] : [...run, time];
  if (run.length < 4) return null;
  const last = run.slice(-9);
  return Math.round(60000 / ((last.at(-1) - last[0]) / (last.length - 1)));
}

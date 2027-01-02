// The practice page: draws the feet, keeps the beat and listens to taps.
import { DANCES, feetAfter, forRole, scoreTaps, stepNumber, stepsBegun, tappedTempo } from './dances.js';

const $ = (selector) => document.querySelector(selector);
const UNIT = 46; // drawing units to one shoe length
const MIN = 60;
const MAX = 210;

const state = { id: 'two-step', role: 'lead', tempo: 130, playing: false, testing: false, taps: [], sound: true };
let pattern;
let startedAt = 0; // performance.now() at beat zero, after the count-in
let shown = -1;
let scheduled = 0;
let audio;
let frame;
let tempoTaps = [];
let queued = [];

const dance = () => DANCES[state.id];
const beatMs = () => 60000 / state.tempo;
const beatNow = () => (performance.now() - startedAt) / beatMs();
const testLength = () => pattern.steps.length * Math.max(1, Math.round(24 / pattern.beats));

function click(beat) {
  // Turn a beat into the audio clock's time.
  const at = audio.currentTime + (startedAt + beat * beatMs() - performance.now()) / 1000;
  if (at < audio.currentTime) return;
  const first = ((beat % dance().bar) + dance().bar) % dance().bar === 0;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = first ? 880 : 587;
  volume.gain.setValueAtTime(first ? 0.35 : 0.2, at);
  volume.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
  tone.connect(volume).connect(audio.destination);
  tone.start(at);
  tone.stop(at + 0.08);
  queued.push(tone);
  tone.onended = () => { queued = queued.filter((other) => other !== tone); };
}

function draw(count) {
  const feet = feetAfter(pattern, count);
  const active = count ? stepNumber(pattern, count - 1) : null;
  for (const foot of ['L', 'R']) {
    const [x, y] = feet[foot];
    const shoe = $(`#foot${foot}`);
    shoe.style.transform = `translate(${x * UNIT}px, ${-y * UNIT}px) rotate(${-feet.facing}deg)`;
    shoe.classList.toggle('is-moving', active?.foot === foot);
    shoe.classList.toggle('is-touch', active?.foot === foot && active.touch);
  }
  // Keep the dancer in the middle while the floor moves underneath.
  const x = ((feet.L[0] + feet.R[0]) / 2) * UNIT;
  const y = ((feet.L[1] + feet.R[1]) / 2) * UNIT;
  $('#floorWorld').style.transform = `translate(${-x}px, ${y}px)`;
  const next = stepNumber(pattern, count);
  $('#cueSay').textContent = active ? active.say : 'Ready';
  $('#cueFoot').textContent = active ? `${active.foot === 'L' ? 'Left' : 'Right'} foot` : `Starts on the ${next.foot === 'L' ? 'left' : 'right'} foot`;
  const row = count ? (count - 1) % pattern.steps.length : -1;
  document.querySelectorAll('#stepList li').forEach((item, i) => {
    if (i === row) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function tick() {
  const beat = beatNow();
  if (state.sound && audio) {
    while (scheduled < beat + 200 / beatMs()) {
      click(scheduled);
      scheduled += 1;
    }
  }
  if (beat < 0) {
    $('#cueSay').textContent = String(Math.ceil(-beat));
    $('#cueFoot').textContent = `${pattern.steps[0].foot === 'L' ? 'Left' : 'Right'} foot first`;
  } else {
    const count = stepsBegun(pattern, beat);
    if (count !== shown) draw((shown = count));
    if (state.testing && beat > stepNumber(pattern, testLength() - 1).at + 0.5) {
      finishTest();
      return;
    }
  }
  frame = requestAnimationFrame(tick);
}

function start(testing) {
  stop();
  state.playing = true;
  state.testing = testing;
  state.taps = [];
  const Context = window.AudioContext || window.webkitAudioContext;
  if (Context) {
    audio ??= new Context();
    audio.resume();
  }
  startedAt = performance.now() + 150 + dance().bar * beatMs();
  scheduled = -dance().bar;
  shown = -1;
  draw(0);
  $('#playButton').textContent = 'Stop';
  $('#testResult').hidden = true;
  document.body.classList.toggle('is-testing', testing);
  if (testing) $('#pads').scrollIntoView({ block: 'nearest' });
  frame = requestAnimationFrame(tick);
}

function stop() {
  cancelAnimationFrame(frame);
  for (const tone of queued) tone.stop();
  queued = [];
  state.playing = false;
  state.testing = false;
  document.body.classList.remove('is-testing');
  $('#playButton').textContent = 'Start';
}

function finishTest() {
  const { hits, total, wrongFoot, missed, drift } = scoreTaps(pattern, state.taps, testLength());
  stop();
  const late = Math.round(drift * beatMs());
  const notes = [
    wrongFoot && `${wrongFoot} on the other foot`,
    missed && `${missed} missed`,
    hits > 3 && Math.abs(late) > 40 && `you run about ${Math.abs(late)} milliseconds ${late > 0 ? 'behind' : 'ahead of'} the beat`,
  ].filter(Boolean);
  const verdict = hits === total ? 'Every step.' : hits >= total * 0.8 ? 'Ready for the floor.' : hits >= total / 2 ? 'Getting there.' : 'Try it slower first.';
  const result = $('#testResult');
  result.hidden = false;
  result.textContent = `${hits} of ${total} on the beat. ${verdict}${notes.length ? ` (${notes.join(', ')})` : ''}`;
}

function tap(foot) {
  const pad = $(`[data-foot="${foot}"]`);
  pad.classList.add('is-down');
  setTimeout(() => pad.classList.remove('is-down'), 110);
  if (state.testing) state.taps.push({ foot, beat: beatNow() });
}

function setTempo(value) {
  const tempo = Math.min(MAX, Math.max(MIN, Math.round(value)));
  if (state.playing && !state.testing) {
    // Keep the place in the dance when the speed changes.
    const beat = beatNow();
    state.tempo = tempo;
    startedAt = performance.now() - beat * beatMs();
    for (const tone of queued) tone.stop();
    queued = [];
    scheduled = Math.ceil(beat);
  } else state.tempo = tempo;
  $('#tempo').value = tempo;
  $('#tempoValue').textContent = `${tempo} beats a minute`;
}

function choose(id, role = state.role) {
  stop();
  Object.assign(state, { id, role });
  pattern = forRole(dance(), role);
  document.querySelectorAll('[data-dance]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.dance === id)));
  document.querySelectorAll('[data-role]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.role === role)));
  $('#roles').hidden = !dance().partner;
  $('#danceAbout').textContent = dance().about;
  $('#stepList').replaceChildren(
    ...pattern.steps.map((step) => {
      const item = document.createElement('li');
      const say = document.createElement('strong');
      say.textContent = step.say;
      item.append(say, `: ${step.foot === 'L' ? 'left' : 'right'} foot, ${step.how[0].toLowerCase()}${step.how.slice(1)}.`);
      return item;
    }),
  );
  $('#testResult').hidden = true;
  setTempo(dance().tempo);
  shown = 0;
  draw(0);
}

$('#dances').replaceChildren(
  ...Object.entries(DANCES).map(([id, { name }]) => {
    const button = document.createElement('button');
    Object.assign(button, { type: 'button', className: 'dance-choice', textContent: name });
    button.dataset.dance = id;
    return button;
  }),
);
$('#dances').addEventListener('click', (event) => {
  const id = event.target.closest('[data-dance]')?.dataset.dance;
  if (!id) return;
  choose(id);
  history.replaceState(null, '', `#${id}`);
});
$('#roles').addEventListener('click', (event) => {
  const role = event.target.closest('[data-role]')?.dataset.role;
  const { tempo } = state;
  if (!role) return;
  choose(state.id, role);
  setTempo(tempo);
});
$('#playButton').addEventListener('click', () => (state.playing ? stop() : start(false)));
$('#testButton').addEventListener('click', () => start(true));
$('#tempo').addEventListener('input', (event) => {
  if (state.testing) stop();
  setTempo(Number(event.target.value));
});
$('#tapTempo').addEventListener('click', () => {
  tempoTaps = [...tempoTaps, performance.now()].slice(-12);
  const tempo = tappedTempo(tempoTaps);
  if (state.testing) stop();
  if (tempo) setTempo(tempo);
  else $('#tempoValue').textContent = 'Keep tapping…';
});
$('#sound').addEventListener('change', (event) => {
  state.sound = event.target.checked;
  scheduled = Math.ceil(beatNow());
  if (!state.sound) {
    for (const tone of queued) tone.stop();
    queued = [];
  }
});
$('#pads').addEventListener('pointerdown', (event) => {
  const foot = event.target.closest('[data-foot]')?.dataset.foot;
  if (foot) tap(foot);
});
document.addEventListener('keydown', (event) => {
  if (!state.testing || event.repeat) return;
  const foot = { ArrowLeft: 'L', ArrowRight: 'R' }[event.key];
  if (!foot) return;
  event.preventDefault();
  tap(foot);
});
// A hidden page stops drawing but not the clock, so stop rather than pick up in the wrong place.
document.addEventListener('visibilitychange', () => document.hidden && stop());
window.addEventListener('hashchange', () => DANCES[location.hash.slice(1)] && choose(location.hash.slice(1)));

choose(DANCES[location.hash.slice(1)] ? location.hash.slice(1) : 'two-step');

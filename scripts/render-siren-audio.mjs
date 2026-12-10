import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [fluidSynth, ffmpeg, soundFont] = process.argv.slice(2);
if (!soundFont) throw new Error('Usage: node scripts/render-siren-audio.mjs <fluidsynth> <ffmpeg> <GeneralUser-GS.sf2>');
const output = fileURLToPath(new URL('../siren/assets/audio/', import.meta.url));
const rate = 22050;
const bpm = 60;
const ticks = 480;
const slot = 2;
const TAU = 2 * Math.PI;
const temp = mkdtempSync(join(tmpdir(), 'siren-render-'));

// «Свет в окнах». Seven eight-bar phrases, returning from F major to D minor.
const chords = {
  dm: [38, 50, 57, 60, 64, 65], bb: [34, 50, 57, 60, 65, 69],
  f:  [41, 48, 57, 60, 64, 67], c:  [36, 48, 55, 62, 64, 67],
  gm: [43, 50, 58, 62, 65, 69], am: [33, 48, 57, 59, 64, 67],
  d:  [38, 45, 54, 57, 64, 69], a:  [33, 49, 57, 59, 64, 67],
};
const phrases = [
  ['dm','bb','f','c','dm','bb','gm','a'],
  ['dm','c','bb','f','gm','dm','bb','a'],
  ['bb','f','c','dm','bb','f','gm','c'],
  ['dm','gm','bb','f','c','am','bb','a'],
  ['f','c','dm','bb','f','c','gm','bb'],
  ['d','bb','f','c','gm','bb','f','a'],
  ['dm','bb','f','c','gm','dm','bb','a'],
];
const melody = [
  [69,null,67,65,64,65,null,64], [69,72,69,67,70,69,65,64],
  [65,69,67,64,65,72,70,67], [69,70,72,69,67,64,65,64],
  [69,72,74,72,76,74,70,69], [69,66,65,67,70,72,69,64],
  [69,null,67,65,70,65,64,null],
];
const scoreSeconds = phrases.length * 8 * 4 * 60 / bpm;

function run(program, args) {
  const result = spawnSync(program, args, { stdio: 'inherit' });
  if (result.status !== 0) throw result.error ?? new Error(`${program} returned ${result.status}`);
}

function quantity(value) {
  const bytes = [value & 127];
  while ((value >>= 7) > 0) bytes.unshift((value & 127) | 128);
  return bytes;
}

function midi(programs, arrange) {
  const tempo = Math.round(60000000 / bpm);
  const events = [[0, [0xff, 0x51, 3, tempo >> 16, (tempo >> 8) & 255, tempo & 255]]];
  programs.forEach((program, channel) => {
    events.push([0, [0xc0 + channel, program]], [0, [0xb0 + channel, 91, 42]]);
  });
  for (let cycle = 0; cycle < 2; cycle++) {
    phrases.forEach((phrase, section) => phrase.forEach((key, bar) => {
      const position = (cycle * 56 + section * 8 + bar) * 4;
      const note = (channel, number, offset, duration, velocity) => {
        const time = Math.round((position + offset) * ticks);
        events.push([time, [0x90 + channel, number, velocity]],
          [time + Math.round(duration * ticks), [0x80 + channel, number, 0]]);
      };
      arrange(note, chords[key], melody[section][bar], section, bar);
    }));
  }
  events.push([(2 * scoreSeconds * bpm / 60 + 4) * ticks, [0xff, 0x2f, 0]]);
  events.sort(([a, first], [b, second]) => a - b || first[0] - second[0]);
  // Keep the tempo and program changes before any note at tick zero.
  const setup = events.filter(([at, data]) => at === 0 && data[0] >= 0xb0);
  const ordered = [...setup, ...events.filter(event => !setup.includes(event))];
  let time = 0;
  const track = Buffer.from(ordered.flatMap(([at, data]) => {
    const bytes = [...quantity(at - time), ...data];
    time = at;
    return bytes;
  }));
  const header = Buffer.from('4d546864000000060000000101e04d54726b00000000', 'hex');
  header.writeUInt32BE(track.length, 18);
  return Buffer.concat([header, track]);
}

const stems = {
  guitar: [[24], (note, chord, lead, phrase, bar) => {
    const pattern = bar % 2 ? [[0,1],[.93,2],[1.54,4],[2.12,3],[3.25,2]] :
      [[0,1],[.73,2],[1.50,3],[2.42,4],[3.18,2]];
    for (const [i, [beat, index]] of pattern.entries()) note(0, chord[index], beat, i === 0 ? 2.65 : 1.65, 63 - i * 3);
    if (phrase >= 2 && lead && bar % 2 === 0) note(0, lead - 12, 2.65, 1.15, 50);
  }, 2950],
  keys: [[0], (note, chord, lead, phrase, bar) => {
    if (lead) {
      note(0, lead, bar % 2 ? .78 : 1.43, 2.25, 52 + (phrase === 4 ? 7 : 0));
      if (bar % 4 === 2) note(0, chord[4] + 12, 3.04, 1.35, 40);
    }
    if (bar % 2 === 0) {
      note(0, chord[1], .23, 3.35, 47);
      note(0, chord[3], 2.36, 1.75, 43);
    }
  }, 2700],
  strings: [[42, 49], (note, chord, lead, phrase, bar) => {
    note(0, chord[0] + (bar % 4 === 3 ? 12 : 0), .13, 3.70, 56);
    if (bar % 2 === 1) note(0, chord[2] - 12, 2.37, 1.75, 47);
    if (phrase >= 2 || bar > 3) {
      note(1, chord[4], .81, 3.08, 55);
      if (lead && phrase >= 3) note(1, lead, 1.36, 2.88, 52);
    }
  }, 2500],
  pad: [[89, 95], (note, chord, lead, phrase, bar) => {
    note(0, chord[0], 0, 3.94, 59);
    note(0, chord[3] - 12, .48, 3.90, 51);
    if (bar % 2 === 0) note(1, chord[4], 1.51, 4.13, 48);
  }, 1800],
};

function encode(name, samples, { rms = .095, peak = .5, cutoff = 4200, quality = 3 } = {}) {
  let sum = 0, max = 0;
  for (const sample of samples) {
    sum += sample * sample;
    max = Math.max(max, Math.abs(sample));
  }
  const gain = Math.min(peak / max, rms / Math.sqrt(sum / samples.length));
  const input = join(temp, 'audio.f32');
  writeFileSync(input, Buffer.from(samples.map(sample => sample * gain).buffer));
  run(ffmpeg, ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', input,
    '-af', `highpass=f=32,lowpass=f=${cutoff}`, '-c:a', 'libvorbis', '-q:a', String(quality), join(output, name + '.ogg')]);
}

function renderStem(name, [programs, arrange, cutoff]) {
  const mid = join(temp, name + '.mid');
  const raw = join(temp, name + '.raw');
  writeFileSync(mid, midi(programs, arrange));
  run(fluidSynth, ['-ni', '-g', '.7', '-r', String(rate), '-T', 'raw', '-O', 'float',
    '-F', raw, soundFont, mid]);
  const bytes = readFileSync(raw);
  const samples = new Float32Array(scoreSeconds * rate);
  if (bytes.length < samples.length * 16) throw new Error(`Incomplete render: ${name}`);
  const seam = Math.round(rate * .08);
  const mono = frame => (bytes.readFloatLE(frame * 8) + bytes.readFloatLE(frame * 8 + 4)) / 2;
  for (let i = 0; i < samples.length; i++) {
    const blend = Math.max(0, (i - (samples.length - seam)) / (seam - 1));
    samples[i] = mono(samples.length + i) * (1 - blend) + mono(i) * blend;
  }
  encode(name, samples, { cutoff });
}

const wave = (hz, t) => Math.sin(TAU * hz * t);
function noise(seed, speed) {
  let value = 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    value += (seed / 2147483648 - 1 - value) * speed;
    return value;
  };
}
const softStrike = (t, decay, attack = .012) => t >= 0 ? Math.min(1, t / attack) * Math.exp(-t / decay) : 0;
const modes = (t, frequencies) => frequencies.reduce((sum, hz, i) => sum + wave(hz, t) / (i + 1), 0);

function renderEffects() {
  const grain = noise(219, .28);
  const thunk = (t, decay, notes) => softStrike(t, decay) * (modes(t, notes) * .68 + grain() * .32);
  const chord = (t, pitches) => pitches.reduce((sum, hz, i) => {
    const note = t - i * .064;
    return sum + softStrike(note, .27, .036) * (wave(hz, note) + .21 * wave(hz * 2, note)) / pitches.length;
  }, 0);
  const effects = [
    t => thunk(t, .027, [115, 176, 382]) + .42 * thunk(t - .066, .052, [284, 419, 691]),
    t => chord(t, [146.83, 220, 293.66]),
    t => thunk(t, .065, [91, 145, 385]) + .54 * thunk(t - .133, .038, [131, 301, 560]) + .38 * thunk(t - .225, .071, [115, 249, 511]),
    t => chord(t, [196, 293.66, 329.63]),
    t => chord(t, [174.61, 220, 261.63, 329.63, 440]) + .35 * chord(t - .42, [220, 261.63, 349.23]),
    t => thunk(t, .034, [105, 190, 310]),
    t => thunk(t, .053, [87, 136, 318]) + .48 * thunk(t - .12, .063, [130, 224, 437]),
    t => chord(t, [164.81, 246.94]),
  ];
  const samples = new Float32Array(effects.length * slot * rate);
  for (const [index, effect] of effects.entries()) {
    for (let i = 0; i < slot * rate; i++) samples[index * slot * rate + i] = effect(i / rate);
  }
  encode('effects', samples, { rms: .084, peak: .57, cutoff: 2500, quality: 4 });
}

function renderEnvironment() {
  const gust = noise(18, .012), drops = noise(29, .45), fan = noise(132, .029);
  const belt = noise(459, .20), staticNoise = noise(391, .34), motor = noise(231, .024);
  const bird = (t, start, duration, pitch) => {
    const elapsed = t - start;
    if (elapsed < 0 || elapsed > duration) return 0;
    const phase = TAU * elapsed * (pitch - elapsed * 720 + 85 * wave(17, elapsed));
    return Math.sin(phase) * Math.sin(Math.PI * elapsed / duration) ** 2;
  };
  const layers = [
    ['wind', 19, t => gust() * (1 + .43 * wave(2 / 19, t))],
    ['rain', 17, t => drops() * (.48 + .12 * wave(2 / 17, t) + .22 * Math.max(0, wave(11.9, t)) ** 9)],
    ['ventilation', 13, t => fan() * .67 + wave(62, t) * (.08 + .018 * wave(5 / 13, t))],
    ['generator', 11, t => modes(t, [51, 103, 154]) * (.19 + .025 * wave(3 / 11, t)) + motor() * .10],
    ['machinery', 23, t => belt() * (.27 + .16 * wave(.63, t)) + .61 * softStrike(t % .78, .063) * modes(t, [105, 218, 443])
      + .26 * softStrike((t + 1.7) % 4.6, .042) * modes(t, [288, 393, 617])],
    ['radio', 29, t => Math.max(0, wave(.14, t) * .75 + wave(.049, t) * .25) ** 3
      * (staticNoise() * .64 + modes(t, [173, 341, 541, 723]) * Math.max(0, wave(3.21, t)) * .2)],
    ['birds', 31, t => .4 * (bird(t, 3.5, .15, 1560) + bird(t, 3.77, .12, 1650) + bird(t, 11.9, .18, 1370)
      + bird(t, 12.22, .25, 1460) + bird(t, 20.48, .17, 1430) + bird(t, 20.69, .21, 1590) + bird(t, 28.1, .2, 1490))],
  ];
  for (const [name, seconds, layer] of layers) {
    const count = seconds * rate;
    const samples = Float32Array.from({ length: count }, (_, i) =>
      layer(i / rate) * Math.min(1, i / (rate * .07), (count - 1 - i) / (rate * .07)));
    encode(name, samples, { rms: .065, peak: .25, cutoff: name === 'rain' ? 3500 : 2100, quality: 2 });
  }
}

try {
  mkdirSync(output, { recursive: true });
  for (const stem of Object.entries(stems)) renderStem(...stem);
  renderEffects();
  renderEnvironment();
} finally {
  rmSync(temp, { recursive: true, force: true });
}

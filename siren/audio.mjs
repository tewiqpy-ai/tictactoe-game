const stemNames = ['guitar', 'keys', 'strings', 'pad'];
const scoreSeconds = 224;
const sceneMix = {
  base:        [1.00, .28, .40, .40],
  production:  [.15, .16, .43, .95],
  build:       [.48, .82, .68, .47],
  science:     [.12, .72, .29, .83],
  expeditions: [.52, .16, .61, .68],
  inventory:   [.22, .37, .04, .38],
  trade:       [.90, .60, .22, .29],
  quests:      [.35, .57, .81, .38],
};
const ambientNames = ['wind', 'rain', 'ventilation', 'generator', 'machinery', 'radio', 'birds'];
const cues = ['gather', 'upgrade', 'build', 'research', 'achievement', 'tab', 'inventory', 'confirm'];
const cueSlotSeconds = 2;
const cueLengths = [.26, 1.25, .65, 1.25, 1.80, .19, .45, 1.14];
const interfaceCues = new Set(['tab', 'inventory']);
const fadeSeconds = 3;
const maxEffects = 4;
const level = value => (value / 100) ** 1.25;

function ramp(param, target, time, duration) {
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(time);
  } else {
    const current = param.value;
    param.cancelScheduledValues(time);
    param.setValueAtTime(current, time);
  }
  param.linearRampToValueAtTime(target, time + duration);
}

function limiterCurve() {
  return Float32Array.from({ length: 2049 }, (_, i) => {
    const sample = i / 1024 - 1;
    const magnitude = Math.abs(sample);
    return magnitude <= .62 ? sample : Math.sign(sample) * (.62 + .18 * Math.tanh((magnitude - .62) / .18));
  });
}

export class ShelterAudio {
  #context;
  #buses;
  #volume;
  #filter;
  #compressor;
  #stems;
  #ambience;
  #effectBuffer;
  #loading;
  #resuming;
  #suspendTimer;
  #constructionTimer;
  #construction = false;
  #pending;
  #scene;
  #hidden = document.hidden;
  #targets = new WeakMap();
  #active = new Set();
  #lastPlayed = new Map();

  setScene(scene) {
    if (this.#scene?.section !== scene.section) this.#construction = false;
    this.#scene = scene;
    this.#applyMix();
  }

  construction() {
    if (!['base','production'].includes(this.#scene?.section)) return;
    this.#construction = true;
    this.#applyMix();
    clearTimeout(this.#constructionTimer);
    this.#constructionTimer = setTimeout(() => {
      this.#construction = false;
      this.#applyMix();
    }, 14000);
  }

  unlock() {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context || this.#hidden) return;
    try {
      if (!this.#context) this.#connect(Context);
      this.#load();
      this.#resume();
    } catch (error) {
      console.warn('Не удалось запустить звук убежища', error);
    }
  }

  setHidden(hidden) {
    this.#hidden = hidden;
    if (!this.#context) return;
    clearTimeout(this.#suspendTimer);
    this.#applyMix();
    if (hidden) {
      this.#pending = undefined;
      this.#suspendTimer = setTimeout(() => {
        if (this.#hidden && this.#context.state === 'running') {
          void this.#context.suspend().then(() => { if (!this.#hidden) this.#resume(); }).catch(() => {});
        }
      }, 240);
    } else {
      this.#resume();
    }
  }

  play(name) {
    if (!this.#context || this.#hidden || !this.#scene?.settings.master) return;
    const bus = interfaceCues.has(name) ? 'interface' : 'effects';
    if (!this.#scene.settings[bus]) return;
    const index = cues.indexOf(name);
    if (index < 0) return;
    if (!this.#effectBuffer || this.#context.state !== 'running') {
      this.#pending = { name, expires: performance.now() + 1000 };
      return;
    }
    const now = this.#context.currentTime;
    const duration = cueLengths[index];
    const gap = name === 'achievement' ? .85 : .17;
    if (this.#active.size >= maxEffects || now - (this.#lastPlayed.get(name) ?? -Infinity) < gap) return;
    const source = this.#context.createBufferSource();
    const gain = this.#context.createGain();
    source.buffer = this.#effectBuffer;
    source.connect(gain).connect(this.#buses[bus]);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + .008);
    gain.gain.setValueAtTime(1, now + duration - .045);
    gain.gain.linearRampToValueAtTime(0, now + duration);
    source.onended = () => {
      this.#active.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    this.#active.add(source);
    this.#lastPlayed.set(name, now);
    source.start(now, index * cueSlotSeconds, duration);
  }

  #connect(Context) {
    let context;
    try {
      context = new Context({ sampleRate: 22050 });
    } catch {
      context = new Context();
    }
    this.#context = context;
    const mix = context.createGain();
    const rumble = context.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 34;
    this.#filter = context.createBiquadFilter();
    this.#filter.type = 'highshelf';
    this.#filter.frequency.value = 2650;
    this.#compressor = context.createDynamicsCompressor();
    this.#compressor.knee.value = 22;
    this.#compressor.ratio.value = 3;
    this.#compressor.attack.value = .012;
    this.#compressor.release.value = .24;
    const limiter = context.createWaveShaper();
    limiter.curve = limiterCurve();
    limiter.oversample = '2x';
    this.#volume = context.createGain();
    this.#volume.gain.value = 0;
    mix.connect(rumble).connect(this.#filter).connect(this.#volume).connect(this.#compressor).connect(limiter).connect(context.destination);
    this.#buses = Object.fromEntries(['music', 'effects', 'ambience', 'interface'].map(name => {
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(mix);
      return [name, gain];
    }));
    this.#applyMix();
  }

  #resume() {
    const context = this.#context;
    if (context.state === 'running' || this.#resuming) return;
    this.#resuming = context.resume().then(() => {
      if (!this.#hidden) this.#flushCue();
      else this.setHidden(true);
    }).catch(() => {}).finally(() => { this.#resuming = undefined; });
  }

  #flushCue() {
    const pending = this.#pending;
    if (!pending || !this.#effectBuffer || this.#context.state !== 'running') return;
    this.#pending = undefined;
    if (performance.now() <= pending.expires) this.play(pending.name);
  }

  async #decode(name, duration = 0) {
    const response = await fetch(new URL(`./assets/audio/${name}.ogg`, import.meta.url));
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    const buffer = await this.#context.decodeAudioData(await response.arrayBuffer());
    const requiredLength = Math.round(duration * buffer.sampleRate);
    if (buffer.length >= requiredLength) return buffer;
    const padded = this.#context.createBuffer(buffer.numberOfChannels, requiredLength, buffer.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      padded.copyToChannel(buffer.getChannelData(channel), channel);
    }
    return padded;
  }

  #load() {
    if (this.#loading) return;
    const attempt = (name, task) => task.catch(error => console.warn(`Звук убежища (${name}) недоступен`, error));
    const jobs = [];
    if (!this.#effectBuffer) jobs.push(attempt('effects', this.#decode('effects').then(buffer => {
      this.#effectBuffer = buffer;
      this.#flushCue();
    })));
    if (!this.#stems) jobs.push(attempt('music', Promise.all(stemNames.map(name => this.#decode(name, scoreSeconds))).then(buffers => {
      const start = this.#context.currentTime + .06;
      // Vorbis decoders may append different amounts of padding to individual stems.
      this.#stems = buffers.map((buffer, i) => this.#loop(buffer, 'music', start, [-.23, .17, -.08, .10][i], scoreSeconds));
      this.#applyMix();
    })));
    if (!this.#ambience) jobs.push(attempt('ambience', Promise.all(ambientNames.map(name => this.#decode(name))).then(buffers => {
      const start = this.#context.currentTime + .06;
      this.#ambience = buffers.map((buffer, i) => this.#loop(buffer, 'ambience', start, [0, .08, 0, -.12, .18, -.19, .21][i]));
      this.#applyMix();
    })));
    if (jobs.length) this.#loading = Promise.all(jobs).finally(() => { this.#loading = undefined; });
  }

  #loop(buffer, bus, start, pan, duration = buffer.duration) {
    const context = this.#context;
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 0;
    source.buffer = buffer;
    source.loop = true;
    source.loopEnd = duration;
    source.connect(gain);
    if (context.createStereoPanner) {
      const placement = context.createStereoPanner();
      placement.pan.value = pan;
      gain.connect(placement).connect(this.#buses[bus]);
    } else {
      gain.connect(this.#buses[bus]);
    }
    source.start(start);
    return gain.gain;
  }

  #fade(param, value, duration) {
    if (this.#targets.get(param) === value) return;
    this.#targets.set(param, value);
    ramp(param, value, this.#context.currentTime, duration);
  }

  #applyMix() {
    if (!this.#context || !this.#scene) return;
    const { section, stage, weather, powered, conveyor, settings } = this.#scene;
    this.#fade(this.#volume.gain, this.#hidden ? 0 : settings.master / 100, this.#hidden ? .18 : .35);
    this.#fade(this.#filter.gain, settings.softAudio ? -12 : -5, .2);
    this.#fade(this.#compressor.threshold, settings.softAudio ? -25 : -17, .2);
    for (const [name, bus] of Object.entries(this.#buses)) this.#fade(bus.gain, level(settings[name]), .16);
    const profile = sceneMix[this.#construction ? 'build' : section] ?? sceneMix.base;
    const progress = stage / 9;
    const growth = [.87 + .13 * progress, .46 + .54 * progress, .23 + .77 * progress, 1 - .38 * progress];
    this.#stems?.forEach((gain, i) => this.#fade(gain, profile[i] * growth[i], fadeSeconds));
    const outdoors = section === 'expeditions';
    const industrial = section === 'production' || this.#construction;
    const environment = [
      outdoors ? .66 : .22, weather === 'Редкий дождь' ? (outdoors ? .87 : .50) : 0,
      outdoors ? .05 : .40, powered ? (industrial ? .72 : .34) : 0,
      outdoors ? 0 : conveyor && industrial ? .77 : .17,
      outdoors || section === 'science' ? .43 : .15,
      stage >= 6 ? (outdoors ? .70 : .29) * (stage - 5) / 4 : 0,
    ];
    this.#ambience?.forEach((gain, i) => this.#fade(gain, environment[i], fadeSeconds));
  }
}

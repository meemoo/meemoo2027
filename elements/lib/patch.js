// Plays a drawing of sounds (see sound.js): the compiler and the clock behind <mm-audio-out>.
const FADE = 0.03;
const AHEAD = 3; // seconds of the next round to have scheduled, as timers are slow in a hidden tab

const fade = (param, to, context) => param.setTargetAtTime(to, context.currentTime, FADE / 3);

export class Patch {
  /** @param destination the AudioNode to play into */
  constructor(context, destination) {
    this.context = context;
    this.destination = destination;
    this.parts = new Map(); // sound → what it was built into
    this.cables = new Map(); // "from port to" → a gain, to fade a wire in and out
    this.names = new Map();
    this.origin = null; // when beat 0 of the first round is, or null: not playing
    this.length = Infinity;
    this.loop = true;
  }

  get playing() {
    return this.origin !== null;
  }

  /** Where the music is, in seconds, as heard now. Negative just before the first beat. */
  time() {
    const {context, origin, length} = this;
    if (origin === null) return null;
    const time = context.currentTime - (context.outputLatency || 0) - origin;
    return time > 0 && this.loop && length < Infinity ? time % length : time;
  }

  /** Makes what is playing the same as the drawing that ends in these sounds. */
  compile(roots) {
    const {context, parts, cables, destination} = this;
    const wanted = new Map();
    const seen = new Set();
    const visit = (sound) => {
      if (seen.has(sound)) return;
      seen.add(sound);
      if (!parts.has(sound)) parts.set(sound, this.build(sound));
      const {inputs = {}} = parts.get(sound);
      for (const [port, sources] of Object.entries(sound.element?.sources ?? {})) {
        for (const source of sources.values()) {
          if (inputs[port] && here(source)) connect(source, port, sound, inputs[port]);
        }
      }
    };
    const connect = (source, port, sound, input) => {
      wanted.set([this.nameOf(source), port, this.nameOf(sound)].join(' '), {source, input});
      visit(source);
    };
    for (const source of roots) if (here(source)) connect(source, '', null, destination);

    for (const [name, {source, input}] of wanted) {
      if (cables.has(name)) continue;
      const cable = context.createGain();
      cable.gain.value = 0;
      fade(cable.gain, 1, context);
      parts.get(source).output.connect(cable);
      cable.connect(input);
      cables.set(name, {cable, output: parts.get(source).output});
    }
    const gone = [];
    for (const [name, {cable, output}] of cables) {
      if (wanted.has(name)) continue;
      cables.delete(name);
      fade(cable.gain, 0, context);
      gone.push(() => {
        output.disconnect(cable);
        cable.disconnect();
      });
    }
    for (const [sound, part] of parts) {
      if (seen.has(sound)) continue;
      parts.delete(sound);
      this.names.delete(sound);
      gone.push(() => part.stop?.());
    }
    if (gone.length) setTimeout(() => gone.forEach((end) => end()), FADE * 4000);
    this.swapClips();
  }

  build(sound) {
    // A wire may carry a live AudioNode too, as that of the microphone does
    if (sound instanceof AudioNode) return {output: sound};
    const part = sound.build(this.context, this);
    part.element = sound.element;
    part.rounds = new Map();
    return part;
  }

  nameOf(sound) {
    if (!this.names.has(sound)) this.names.set(sound, (this.count = (this.count ?? 0) + 1));
    return this.names.get(sound);
  }

  /** How far the clips are that are still being made, or null if none is. */
  get busy() {
    const all = [...this.parts.values()].map(({element}) => element?.busy ?? null);
    const busy = all.filter((progress) => progress !== null);
    return busy.length ? busy.reduce((sum, progress) => sum + progress, 0) / busy.length : null;
  }

  // New clips start together, once all are made: until then the old ones play on.
  swapClips() {
    if (this.busy !== null) return;
    const {context} = this;
    let changed = false;
    for (const part of this.parts.values()) {
      const clip = part.element?.clip ?? null;
      if (part.clip === clip) continue;
      part.clip = clip;
      changed = true;
      this.silence(part);
      part.buffer = null;
      if (!clip) continue;
      part.buffer = context.createBuffer(clip.samples.length, clip.samples[0].length, clip.rate);
      clip.samples.forEach((samples, channel) => part.buffer.copyToChannel(samples, channel));
    }
    const lengths = [...this.parts.values()].map(({clip}) => clip?.seconds ?? 0);
    const length = Math.max(...lengths, 0) || Infinity;
    if (length !== this.length) {
      // Go on from the same place in the music, all together
      if (this.playing) {
        const elapsed = context.currentTime - this.origin;
        const place = this.length < Infinity && elapsed > 0 ? elapsed % this.length : elapsed;
        this.origin = context.currentTime - (place > 0 ? place % length : place);
        for (const part of this.parts.values()) this.silence(part);
      }
      this.length = length;
      changed = true;
    }
    if (changed) this.schedule();
  }

  start() {
    this.stop();
    const lead = Math.max(0, ...[...this.parts.values()].map(({clip}) => clip?.lead ?? 0));
    this.origin = this.context.currentTime + lead + 0.05;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 250);
  }

  stop() {
    clearInterval(this.timer);
    this.origin = null;
    for (const part of this.parts.values()) this.silence(part);
  }

  setLoop(loop) {
    if (loop === this.loop) return;
    if (this.playing && this.length < Infinity) {
      // Forget the rounds before this one, and those to come
      const elapsed = this.context.currentTime - this.origin;
      if (elapsed > 0) this.origin += Math.floor(elapsed / this.length) * this.length;
      for (const part of this.parts.values()) this.silence(part);
    }
    this.loop = loop;
    this.schedule();
  }

  /** Whether a patch that plays once has. */
  get ended() {
    return this.playing && !this.loop && this.context.currentTime - this.origin > this.length + 0.5;
  }

  // Each round of each clip is a source of its own, so the end of one rings on over the next.
  schedule() {
    if (!this.playing) return;
    const {context, origin, length, loop} = this;
    const now = context.currentTime;
    const first = loop && length < Infinity ? Math.max(0, Math.floor((now - origin) / length)) : 0;
    const last = loop && length < Infinity ? Math.floor((now + AHEAD - origin) / length) : 0;
    for (const part of this.parts.values()) {
      if (!part.buffer) continue;
      for (let round = first; round <= last; round++) {
        if (part.rounds.has(round)) continue;
        const at = origin + round * length - part.clip.lead;
        const late = Math.max(0, now + 0.01 - at);
        if (late >= part.buffer.duration) continue;
        const source = context.createBufferSource();
        source.buffer = part.buffer;
        const gain = context.createGain();
        if (late) {
          gain.gain.value = 0;
          fade(gain.gain, 1, context);
        }
        source.connect(gain).connect(part.player ?? part.output);
        source.start(Math.max(at, now + 0.01), late);
        part.rounds.set(round, {source, gain});
      }
      // Rounds that are over
      for (const round of part.rounds.keys()) if (round < first - 1) part.rounds.delete(round);
    }
  }

  silence(part) {
    for (const {source, gain} of part.rounds?.values() ?? []) {
      fade(gain.gain, 0, this.context);
      source.stop(this.context.currentTime + FADE * 3);
    }
    part.rounds?.clear();
  }

  close() {
    this.stop();
    this.compile([]);
  }
}

const here = (sound) => sound instanceof AudioNode || sound.element.isConnected;

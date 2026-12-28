import {createCanvas, MmImageElement} from '../lib/image.js';
import {asMelody} from '../lib/melody.js';
import {makeSinger, Voice, voices} from '../lib/singing.js';
import {patchChanged, withSound} from '../lib/sound.js';

const STILL = 1.5; // seconds a head takes to come to rest

export class MmAudioHead extends withSound(MmImageElement) {
  static info = {
    title: 'singing head',
    author: 'meemoo',
    description: 'a head that sings your words to a melody; drag to turn it',
  };
  static inputs = {
    lyrics: {
      type: 'string',
      lines: true,
      description: 'the words: a line for each phrase, - to hold a syllable over the next note',
      default: '',
    },
    melody: {type: 'data:melody', lines: true, description: 'the melody, or its notes: C4 D4 E4:2'},
    voice: {type: 'string', description: 'who sings', options: Object.keys(voices), default: 'alto'},
    language: {
      type: 'string',
      description: 'how to read Latin letters. Other scripts (かな, 한글, Кириллица) are read as they are',
      options: ['en', 'fi', 'es', 'tr'],
      default: 'en',
    },
    level: {type: 'float', description: 'how loud, 0 to 1', default: 0.7, min: 0, max: 1},
    pan: {type: 'float', description: '-1 is left, 1 is right', default: 0, min: -1, max: 1},
    vibrato: {
      type: 'float',
      description: 'how far the pitch swings, in cents',
      default: 30,
      min: 0,
      max: 150,
    },
    breath: {type: 'float', description: 'how breathy, 0 to 1', default: 0.1, min: 0, max: 1},
    color: {type: 'color', description: 'color of the lines', default: '#4fb6f2'},
    view: {
      type: 'string',
      description: 'a head in 3D, or a flat section of it from the side, with its organs',
      options: ['3d', '2d'],
      default: '3d',
    },
    wireframe: {
      type: 'float',
      description: 'line width of the wireframe over the 3D head, in pixels; 0 turns it off',
      default: 1.5,
      min: 0,
      max: 5,
    },
    turn: {
      type: 'float',
      description: 'which side you see, in degrees; 0 is the front. In 2D, below 0 faces left',
      default: 25,
    },
    width: {type: 'int', description: 'width of the picture', default: 360, min: 16, max: 2000},
    height: {type: 'int', description: 'height of the picture', default: 400, min: 16, max: 2000},
  };
  static outputs = {
    audio: {type: 'audio', description: 'the voice', retain: true},
    image: {type: 'image', description: 'the head', retain: true},
    word: {type: 'string', description: 'each syllable as it is sung'},
    mouth: {type: 'number', description: 'how open the mouth is, 0 to 1'},
  };
  static state = {tilt: {type: 'float', default: 6}}; // from how high you look, in degrees
  static css = `
    mm-audio-head { display: block; }
    mm-audio-head > canvas { touch-action: none; cursor: grab; }
  `;

  setup() {
    this.info = this.render('<div class="mm-info" data-ref="info"></div>').info;
    this.throat = new Voice((news) => this.hear(news));
    this.active = 0; // when it last had something to do
    let last;
    this.canvas.addEventListener('pointerdown', (event) => {
      last = this.pointerPosition(event, this.canvas);
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!last || !this.canvas.hasPointerCapture(event.pointerId)) return;
      const next = this.pointerPosition(event, this.canvas);
      const {turn, tilt} = this.values;
      this.persist('turn', Math.round(turn + (next.x - last.x) * 0.5));
      this.persist('tilt', Math.min(80, Math.max(-80, Math.round(tilt + (next.y - last.y) * 0.5))));
      last = next;
      this.wake();
    });
  }

  disconnected() {
    clearTimeout(this.waiting);
    this.throat.stop();
    if (this.busy !== null) this.asked = null; // back again, it starts over
    this.busy = null;
    this.singer?.then((singer) => singer.dispose());
    this.singer = this.drawn = this.who = null;
  }

  build(context, transport) {
    const output = context.createStereoPanner();
    const loud = context.createGain();
    loud.gain.value = 0;
    loud.connect(output);
    this.transport = transport;
    return {output, player: loud, params: {pan: output.pan}};
  }

  adjust({output, player}) {
    const {level, voice} = this.values;
    const loud = level * (voices[voice] ?? voices.alto).gain;
    player.gain.setTargetAtTime(loud, output.context.currentTime, 0.02);
  }

  update() {
    super.update();
    this.wake();
    const {lyrics, voice, language, vibrato, breath} = this.values;
    if (this.who !== voice) this.meet(voice);
    const melody = asMelody(this.values.melody);
    const key = JSON.stringify([lyrics, melody, voice, language, vibrato, breath]);
    if (key === this.asked) return;
    this.asked = key;
    clearTimeout(this.waiting);
    if (!melody) {
      this.throat.id++;
      this.hear({clip: null});
      this.info.textContent = 'needs a melody';
      return;
    }
    // Wait for a pause in the typing. It counts as busy, so that all heads change together
    this.busy = 0;
    const song = {lyrics, melody, voice, language, vibrato, breath};
    this.waiting = setTimeout(() => this.throat.sing(song), 250);
    patchChanged();
  }

  // News from the voice
  hear({busy = null, clip, error}) {
    const before = this.busy;
    this.busy = busy;
    this.info.textContent = busy !== null ? `rehearsing: ${Math.round(busy * 100)}%` : (error ?? '');
    if (error) this.clip = null;
    if (clip !== undefined) this.clip = clip;
    if (busy === null || before === null) patchChanged();
  }

  // The head for a voice: it takes a moment to grow one
  meet(voice) {
    this.who = voice;
    this.singer?.then((singer) => singer.dispose());
    this.drawn = null;
    const singer = (this.singer = makeSinger(voice));
    singer.then(
      (made) => {
        if (this.singer !== singer) return;
        this.drawn = made;
        this.wake();
      },
      (error) => {
        // It can still be heard
        console.error('No 3D head', error);
        this.singer = null;
      }
    );
  }

  wake() {
    this.active = performance.now();
  }

  tick(time) {
    const {drawn, values, transport} = this;
    if (!drawn) return;
    // What sounds now, which may still be the song before this one
    const part = [...this.parts].find(({clip}) => clip?.face);
    const place = transport?.playing ? transport.time() : null;
    const singing = place !== null && part;
    if (singing) this.wake();
    if (time - this.active > STILL * 1000) return;
    const dt = Math.min(0.1, (time - (this.drawnAt ?? time)) / 1000);
    this.drawnAt = time;
    if (drawn.clip !== part?.clip) {
      drawn.clip = part?.clip;
      drawn.replay(part?.clip.face ?? null);
    }
    const {color, wireframe} = values;
    if (drawn.color !== color || drawn.wireframe !== wireframe) {
      Object.assign(drawn, {color, wireframe});
      drawn.paint(rgbOf(color), wireframe);
    }
    this.resizeCanvas(values.width, values.height);
    const at = singing ? place + part.clip.lead : null;
    const open = drawn.draw(this.context, {time: at, dt, ...values});
    this.emit('image', this.canvas);
    if (!singing) return;
    this.emit('mouth', open);
    const word = part.clip.words.findLast((each) => each.at <= place + 0.05);
    if (word && word !== this.word) this.emit('word', word.text);
    this.word = word;
  }
}

function rgbOf(color) {
  const context = createCanvas().getContext('2d');
  context.fillStyle = '#4fb6f2';
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((value) => value / 255);
}
MmAudioHead.define('mm-audio-head');

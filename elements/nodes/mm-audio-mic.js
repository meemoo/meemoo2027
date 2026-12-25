import {MmElement} from '../mm-element.js';
import {deviceOptions, stopStream} from '../lib/media.js';

let audioContext;

// The average of three FFT bins, from 0 to 1
const average = (fft, from) => (fft[from] + fft[from + 1] + fft[from + 2]) / 3 / 255;

export class MmAudioMic extends MmElement {
  static info = {title: 'mic', author: 'meemoo', description: 'microphone to web audio'};
  static inputs = {
    start: {type: 'bang', description: 'start mic'},
    stop: {type: 'bang', description: 'stop mic'},
  };
  static outputs = {
    audio: {type: 'audio', description: 'web audio node with the sound', retain: true},
    low: {type: 'number', description: 'volume of the low tones, 0 to 1'},
    mid: {type: 'number', description: 'volume of the middle tones, 0 to 1'},
    high: {type: 'number', description: 'volume of the high tones, 0 to 1'},
  };
  static css = `
    mm-audio-mic { display: block; padding: 4px; }
    mm-audio-mic select { max-width: 100%; }
    mm-audio-mic canvas { display: block; margin: 4px 0; border: 1px solid; }
  `;

  setup() {
    const {start, microphones, stop, info, canvas} = this.render(`
      <button type="button" data-ref="start">start mic</button>
      <select data-ref="microphones" aria-label="microphone" hidden></select>
      <button type="button" data-ref="stop" hidden>stop</button>
      <canvas width="150" height="50" data-ref="canvas"></canvas>
      <div class="mm-info" data-ref="info"></div>`);
    Object.assign(this, {startButton: start, microphones, stopButton: stop, info, canvas});
    start.addEventListener('click', () => this.onStart());
    stop.addEventListener('click', () => this.onStop());
    microphones.addEventListener('change', () => {
      this.deviceId = microphones.value;
      this.onStart();
    });
    this.request = 0; // counts starts and stops; only the newest request is used
  }

  connected() {
    if (this.resume) this.onStart();
  }

  disconnected() {
    const resume = this.wanted;
    this.onStop();
    this.resume = resume;
  }

  async onStart() {
    this.onStop();
    this.wanted = true;
    const request = this.request;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: this.deviceId ? {deviceId: this.deviceId} : true,
      });
    } catch (error) {
      if (request === this.request) {
        this.wanted = false;
        this.info.textContent = `no microphone: ${error.message}`;
      }
      return;
    }
    // Stopped or restarted while the person was being asked
    if (request !== this.request) {
      stopStream(stream);
      return;
    }
    this.listen(stream);
    this.stopButton.hidden = false;
    this.info.textContent = '';
    this.emit('audio', this.gain);
    this.listMicrophones(request);
  }

  onStop() {
    this.request++;
    this.wanted = this.resume = false;
    if (!this.stream) return;
    stopStream(this.stream);
    this.source.disconnect();
    this.stream = this.source = null;
    this.stopButton.hidden = this.microphones.hidden = true;
  }

  tick() {
    if (!this.stream) return;
    const {fft} = this;
    this.analyser.getByteFrequencyData(fft);
    this.emit('low', average(fft, 0));
    this.emit('mid', average(fft, 3));
    this.emit('high', average(fft, 6));
    this.drawLevels();
  }

  // The stream through a gain (the audio output) into an analyser (the levels)
  listen(stream) {
    audioContext ||= new AudioContext();
    audioContext.resume();
    this.stream = stream;
    this.source = audioContext.createMediaStreamSource(stream);
    this.gain = audioContext.createGain();
    this.analyser = audioContext.createAnalyser();
    this.analyser.fftSize = 32;
    this.fft = new Uint8Array(this.analyser.frequencyBinCount);
    this.source.connect(this.gain).connect(this.analyser);
  }

  async listMicrophones(request) {
    const current = this.stream.getAudioTracks()[0]?.getSettings().deviceId;
    const options = await deviceOptions('audioinput', 'microphone', current);
    if (request !== this.request) return;
    this.microphones.replaceChildren(...options);
    this.microphones.hidden = !options.length;
  }

  drawLevels() {
    const {fft, canvas} = this;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = getComputedStyle(this).color;
    const bar = Math.floor(canvas.width / fft.length);
    fft.forEach((level, i) => {
      const height = (level / 255) * canvas.height;
      context.fillRect(i * bar, canvas.height - height, bar - 1, height);
    });
  }
}
MmAudioMic.define('mm-audio-mic');

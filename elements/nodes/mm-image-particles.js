import {MmImageElement, sizeOf} from '../lib/image.js';

const plusOrMinus = (range) => Math.random() * range * 2 - range;

const float = (description, value) => ({type: 'float', description, default: value});

export class MmImageParticles extends MmImageElement {
  static info = {title: 'particles', description: 'make a stream of particles from an image or spritesheet'};
  static inputs = {
    image: {type: 'image', description: 'make particles from image'},
    animation: {type: 'animation', description: 'make particles from animation'},
    width: {type: 'int', description: 'canvas width', default: 500, min: 1},
    height: {type: 'int', description: 'canvas height', default: 500, min: 1},
    x: float('start x', 250),
    y: float('start y', 250),
    xSpread: float('start x spread', 0),
    ySpread: float('start y spread', 0),
    angle: float('start angle', 0),
    angleSpread: float('start angle variance', 0.1),
    matchAngle: {type: 'boolean', description: 'turn sprite to match direction', default: false},
    speed: float('start speed', 10),
    speedSpread: float('start spread variance', 0),
    wander: {...float('randomize speed by this much every frame', 0), min: 0},
    accelAngle: float('acceleration angle', 0.5),
    accelSpeed: float('acceleration speed', 1),
    spawn: float('spawn this number of particles now', 0),
    spawnRate: float('emit speed in particles per second', 10),
    maxParticles: {type: 'int', description: 'max particles in system', default: 100},
    life: float('particle lifetime in seconds (0 will live until off edge)', 1),
    loop: {type: 'boolean', description: 'loop around to the other side (ignores life)', default: false},
    start: {type: 'bang', description: 'start the particle animation'},
    stop: {type: 'bang', description: 'stop the particle animation'},
    send: {type: 'bang', description: 'send the next image'},
  };

  setup() {
    this.particles = [];
    this.spawnNext = 0;
    this.sprite = {width: 0, height: 0};
    this.running = false;
    const {start, stop} = this.render(
      '<div><button type="button" data-ref="start">start</button> <button type="button" data-ref="stop">stop</button></div>'
    );
    start.addEventListener('click', () => this.onStart());
    stop.addEventListener('click', () => this.onStop());
  }

  disconnected() {
    // So that coming back does not count the time away
    this.lastTime = undefined;
  }

  onImage(image) {
    this.sprite = sizeOf(image);
  }

  onAnimation(animation) {
    this.sprite = {width: animation.width, height: animation.height};
  }

  onSpawn(count) {
    this.spawnNext = count;
  }

  onSpawnRate() {
    this.spawnNext = 0;
  }

  onStart() {
    this.running = true;
    this.spawnNext = 0;
    this.requestUpdate();
  }

  onStop() {
    this.running = false;
    this.particles = [];
    this.lastTime = undefined;
  }

  unplugged(name) {
    if (name !== 'image' && name !== 'animation') return;
    delete this.values[name];
    this.sprite = sizeOf(this.values.image || this.values.animation);
  }

  // Runs every frame while the particles do, otherwise when a value changes
  update(time) {
    const {width, height} = this.values;
    this.resizeCanvas(width, height);
    if (!this.running) return;
    this.addParticles(time);
    this.draw(time);
    this.emit('image', this.canvas);
    // A wire from the image may have stopped or removed this node
    if (this.running && this.isConnected) this.requestUpdate();
  }

  addParticles(time) {
    const v = this.values;
    if (this.lastTime !== undefined) {
      const due = v.spawnRate * ((time - this.lastTime) / 1000);
      this.spawnNext += Math.min(v.spawnRate / 10, due);
    }
    this.lastTime = time;

    const max = Math.max(0, v.maxParticles);
    // x and y are moved back by half a sprite, and it is drawn centered there:
    // odd, but saved apps are placed to match
    const source = v.image || v.animation?.frames[0];
    const offset = sizeOf(source);
    while (this.particles.length < max && this.spawnNext > 1) {
      const angle = (v.angle - 0.25 + plusOrMinus(v.angleSpread)) * 2 * Math.PI;
      const speed = v.speed + plusOrMinus(v.speedSpread);
      this.particles.push({
        born: time,
        x: v.x - Math.floor(offset.width / 2) + plusOrMinus(v.xSpread),
        y: v.y - Math.floor(offset.height / 2) + plusOrMinus(v.ySpread),
        xSpeed: speed * Math.cos(angle),
        ySpeed: speed * Math.sin(angle),
        angle,
        frame: 0,
        lastFrame: time,
      });
      this.spawnNext -= 1;
    }
    if (this.particles.length > max) this.particles.length = max;
  }

  // Draws each particle, moves it on, and drops the ones that are done
  draw(time) {
    const v = this.values;
    const {animation, image} = v;
    const frames = animation?.frames.length ? animation.frames : null;
    const acceleration = (v.accelAngle - 0.25) * 2 * Math.PI;
    const xAccel = v.accelSpeed * Math.cos(acceleration);
    const yAccel = v.accelSpeed * Math.sin(acceleration);

    this.clearCanvas();
    this.particles = this.particles.filter((particle) => {
      let source = image;
      if (frames) {
        if (time - particle.lastFrame >= 1000 / (animation.fps || 12)) {
          particle.frame++;
          particle.lastFrame = time;
        }
        source = frames[particle.frame % frames.length];
      }

      this.drawParticle(particle, source);
      const gone = this.move(particle, xAccel, yAccel);
      if (v.loop) return true;
      return !gone && !(v.life > 0 && time - particle.born >= v.life * 1000);
    });
  }

  // The image, or else a square
  drawParticle(particle, source) {
    const {context, sprite} = this;
    context.save();
    context.translate(particle.x, particle.y);
    if (this.values.matchAngle) context.rotate(particle.angle);
    if (source) context.drawImage(source, -sprite.width / 2, -sprite.height / 2);
    else context.fillRect(-5, -5, 10, 10);
    context.restore();
  }

  // One frame further: speeds are pixels per frame. A particle that goes off an
  // edge comes back in at the other side; returns true if it did.
  move(particle, xAccel, yAccel) {
    const v = this.values;
    particle.x += particle.xSpeed;
    particle.y += particle.ySpeed;
    particle.xSpeed += xAccel;
    particle.ySpeed += yAccel;
    if (v.wander > 0) {
      particle.xSpeed += plusOrMinus(v.wander);
      particle.ySpeed += plusOrMinus(v.wander);
    }
    if (v.matchAngle) particle.angle = Math.atan2(particle.ySpeed, particle.xSpeed);

    // Off the edge by more than the sprite
    let gone = false;
    const {width, height} = this.sprite;
    if (particle.x > v.width + width) [particle.x, gone] = [-width, true];
    if (particle.x < -width) [particle.x, gone] = [v.width + width, true];
    if (particle.y > v.height + height) [particle.y, gone] = [-height, true];
    if (particle.y < -height) [particle.y, gone] = [v.height + height, true];
    return gone;
  }
}
MmImageParticles.define('mm-image-particles');

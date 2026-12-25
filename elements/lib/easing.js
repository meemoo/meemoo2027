// Easing curves by Robert Penner (http://robertpenner.com/easing/), in the form
// of sole's Tween.js. Each takes and returns a position from 0 to 1; Back and
// Elastic go beyond that on the way.
const power = (n) => ({
  In: (k) => k ** n,
  Out: (k) => 1 - (1 - k) ** n,
  InOut: (k) => (k < 0.5 ? (2 * k) ** n / 2 : 1 - (2 - 2 * k) ** n / 2),
});

const wave = (k) => Math.sin(((k - 0.1) * 2 * Math.PI) / 0.4);
const edges = (curve) => (k) => (k === 0 || k === 1 ? k : curve(k));

const backIn = (k, s) => k * k * ((s + 1) * k - s);
const backOut = (k, s) => (k - 1) ** 2 * ((s + 1) * (k - 1) + s) + 1;

function bounceOut(k) {
  if (k < 1 / 2.75) return 7.5625 * k * k;
  if (k < 2 / 2.75) return 7.5625 * (k - 1.5 / 2.75) ** 2 + 0.75;
  if (k < 2.5 / 2.75) return 7.5625 * (k - 2.25 / 2.75) ** 2 + 0.9375;
  return 7.5625 * (k - 2.625 / 2.75) ** 2 + 0.984375;
}
const bounceIn = (k) => 1 - bounceOut(1 - k);

export const easing = {
  Linear: {None: (k) => k},
  Quadratic: power(2),
  Cubic: power(3),
  Quartic: power(4),
  Quintic: power(5),
  Sinusoidal: {
    In: (k) => 1 - Math.cos((k * Math.PI) / 2),
    Out: (k) => Math.sin((k * Math.PI) / 2),
    InOut: (k) => (1 - Math.cos(Math.PI * k)) / 2,
  },
  Exponential: {
    In: (k) => (k === 0 ? 0 : 1024 ** (k - 1)),
    Out: (k) => (k === 1 ? 1 : 1 - 2 ** (-10 * k)),
    InOut: edges((k) => (k < 0.5 ? 1024 ** (2 * k - 1) / 2 : (2 - 2 ** (-10 * (2 * k - 1))) / 2)),
  },
  Circular: {
    In: (k) => 1 - Math.sqrt(1 - k * k),
    Out: (k) => Math.sqrt(1 - (k - 1) ** 2),
    InOut: (k) => (k < 0.5 ? (1 - Math.sqrt(1 - 4 * k * k)) / 2 : (Math.sqrt(1 - (2 * k - 2) ** 2) + 1) / 2),
  },
  Elastic: {
    In: edges((k) => -(2 ** (10 * (k - 1))) * wave(k - 1)),
    Out: edges((k) => 2 ** (-10 * k) * wave(k) + 1),
    InOut: edges((k) => {
      const t = 2 * k - 1;
      return t < 0 ? -(2 ** (10 * t) * wave(t)) / 2 : (2 ** (-10 * t) * wave(t)) / 2 + 1;
    }),
  },
  Back: {
    In: (k) => backIn(k, 1.70158),
    Out: (k) => backOut(k, 1.70158),
    InOut: (k) => (k < 0.5 ? backIn(2 * k, 2.5949095) / 2 : (backOut(2 * k - 1, 2.5949095) + 1) / 2),
  },
  Bounce: {
    In: bounceIn,
    Out: bounceOut,
    InOut: (k) => (k < 0.5 ? bounceIn(2 * k) / 2 : (bounceOut(2 * k - 1) + 1) / 2),
  },
};

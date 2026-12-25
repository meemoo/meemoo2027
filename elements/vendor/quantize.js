/*!
 * quantize.js Copyright 2008 Nick Rabinowitz.
 * Licensed under the MIT license: http://www.opensource.org/licenses/mit-license.php
 */

// Modified median cut quantization (MMCQ) from the Leptonica library.
// Takes [r, g, b] pixels and 2 to 256 colors, returns the palette the same way.
// Everything is inside the one function, so a worker can include its source.
export function quantize(pixels, maxColors) {
  const sigbits = 5;
  const rshift = 8 - sigbits;
  const maxIterations = 1000;
  const fractByPopulations = 0.75;
  if (!pixels.length || maxColors < 2 || maxColors > 256) return [];

  const colorIndex = (r, g, b) => (r << (2 * sigbits)) + (g << sigbits) + b;
  const histo = new Array(1 << (3 * sigbits)).fill(0);
  const low = [255, 255, 255];
  const high = [0, 0, 0];
  for (const pixel of pixels) {
    const reduced = pixel.map((value) => value >> rshift);
    histo[colorIndex(...reduced)]++;
    for (let i = 0; i < 3; i++) {
      low[i] = Math.min(low[i], reduced[i]);
      high[i] = Math.max(high[i], reduced[i]);
    }
  }

  // A box in color space: [r1, r2, g1, g2, b1, b2]
  function makeBox(bounds) {
    const [r1, r2, g1, g2, b1, b2] = bounds;
    let count = 0;
    const sum = [0, 0, 0];
    const mult = 1 << rshift;
    for (let r = r1; r <= r2; r++) {
      for (let g = g1; g <= g2; g++) {
        for (let b = b1; b <= b2; b++) {
          const n = histo[colorIndex(r, g, b)];
          count += n;
          sum[0] += n * (r + 0.5) * mult;
          sum[1] += n * (g + 0.5) * mult;
          sum[2] += n * (b + 0.5) * mult;
        }
      }
    }
    const color = count
      ? sum.map((value) => ~~(value / count))
      : [r1 + r2, g1 + g2, b1 + b2].map((value) => ~~((mult * (value + 1)) / 2));
    return {bounds, count, color, volume: (r2 - r1 + 1) * (g2 - g1 + 1) * (b2 - b1 + 1)};
  }

  // Cuts the longest side near the median
  function medianCut(box) {
    if (box.count === 1) return [box];
    const {bounds} = box;
    const widths = [0, 2, 4].map((i) => bounds[i + 1] - bounds[i] + 1);
    const axis = widths.indexOf(Math.max(...widths));
    const first = bounds[axis * 2];
    const last = bounds[axis * 2 + 1];
    const partial = [];
    let total = 0;
    for (let i = first; i <= last; i++) {
      const slice = [...bounds];
      slice[axis * 2] = slice[axis * 2 + 1] = i;
      total += makeBox(slice).count;
      partial[i] = total;
    }
    for (let i = first; i <= last; i++) {
      if (!(partial[i] > total / 2)) continue;
      const left = i - first;
      const right = last - i;
      let cut = left <= right
        ? Math.min(last - 1, ~~(i + right / 2))
        : Math.max(first, ~~(i - 1 - left / 2));
      // avoid 0-count boxes
      while (!partial[cut]) cut++;
      while (!(total - partial[cut]) && partial[cut - 1]) cut--;
      const one = [...bounds];
      const two = [...bounds];
      one[axis * 2 + 1] = cut;
      two[axis * 2] = cut + 1;
      return [makeBox(one), makeBox(two)];
    }
    return [];
  }

  // Splits the largest box by `size` until there are `target` boxes
  function split(boxes, size, target) {
    let colors = 1;
    let iterations = 0;
    while (iterations < maxIterations) {
      boxes.sort((a, b) => size(a) - size(b));
      const box = boxes.pop();
      if (!box.count) {
        boxes.push(box);
        iterations++;
        continue;
      }
      const [one, two] = medianCut(box);
      if (!one) return;
      boxes.push(one);
      if (two) {
        boxes.push(two);
        colors++;
      }
      if (colors >= target || iterations++ > maxIterations) return;
    }
  }

  const boxes = [makeBox([low[0], high[0], low[1], high[1], low[2], high[2]])];
  // First by population, then by population times volume
  split(boxes, (box) => box.count, fractByPopulations * maxColors);
  boxes.sort((a, b) => a.count - b.count).reverse();
  const product = (box) => box.count * box.volume;
  split(boxes, product, maxColors - boxes.length);
  return boxes.sort((a, b) => product(a) - product(b)).reverse().map((box) => box.color);
}

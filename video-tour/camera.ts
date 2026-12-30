// What the webcam sees: your clip from footage/, or a paper creature until there is one.
import {mkdir, readdir, rm, writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {ffmpeg, here} from './stage.ts';

/** Poses last this long, so every capture gets a new one. */
export const pose = 500;

export async function prepareCamera(withClip = true) {
  await mkdir(`${here}out`, {recursive: true});
  const clip =
    withClip && (await readdir(`${here}footage`)).find((name) => /\.(mp4|mov|webm|m4v)$/i.test(name));
  const mjpeg = [
    '-an',
    '-c:v',
    'mjpeg',
    '-q:v',
    '3',
    '-pix_fmt',
    'yuvj420p',
    '-f',
    'mjpeg',
    'out/camera.mjpeg',
  ];
  if (clip) {
    console.log(`camera: footage/${clip}`);
    const fit = 'fps=30,scale=640:480:force_original_aspect_ratio=increase,crop=640:480';
    return ffmpeg('-i', `footage/${clip}`, '-vf', fit, ...mjpeg);
  }
  console.log('camera: the paper creature (put a clip in footage/ to replace it)');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const poses = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [640, 480];
    const c = canvas.getContext('2d')!;
    return Array.from({length: 16}, (_, i) => {
      const wobble = (n: number) => Math.sin(i * 7.3 + n * 2.1) * 2.5;
      // A table with grain, seen from the side, and a lamp
      const wall = c.createRadialGradient(420, 120, 20, 420, 120, 520);
      wall.addColorStop(0, '#f3dcae');
      wall.addColorStop(1, '#8d6b4b');
      c.fillStyle = wall;
      c.fillRect(0, 0, 640, 480);
      c.fillStyle = '#6d4427';
      c.fillRect(0, 345, 640, 135);
      c.strokeStyle = '#5c3820';
      for (let y = 360; y < 480; y += 17) {
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(200, y + 7, 420, y - 7, 640, y + 3);
        c.stroke();
      }
      const t = i / 16;
      const x = 90 + t * 460 + wobble(1);
      const hop = Math.abs(Math.sin(t * Math.PI * 4)) * 95;
      const squash = hop < 25 ? 0.86 : 1.06;
      c.fillStyle = '#0004';
      c.beginPath();
      c.ellipse(x, 392, 62 - hop / 4, 11, 0, 0, 7);
      c.fill();
      c.save();
      c.translate(x, 385 - hop);
      c.rotate(Math.cos(t * Math.PI * 4) * 0.13 + wobble(2) / 90);
      c.scale(2 - squash, squash);
      const paper = (color: string, points: number[][]) => {
        c.fillStyle = color;
        c.shadowColor = '#0007';
        c.shadowBlur = 5;
        c.shadowOffsetY = 3;
        c.beginPath();
        points.forEach(([px, py], n) => c.lineTo(px + wobble(n) / 2, py + wobble(n + 9) / 2));
        c.closePath();
        c.fill();
      };
      paper('#d9482b', [
        [-38, -100],
        [-52, -158],
        [-14, -118],
      ]);
      paper('#d9482b', [
        [38, -100],
        [50, -160],
        [12, -118],
      ]);
      paper('#ee6a3a', [
        [-55, 0],
        [-64, -64],
        [-40, -118],
        [0, -128],
        [42, -116],
        [62, -62],
        [54, 0],
      ]);
      paper('#fbe9cf', [
        [-30, 0],
        [-36, -44],
        [0, -62],
        [36, -44],
        [30, 0],
      ]);
      c.shadowColor = 'transparent';
      for (const side of [-1, 1]) {
        c.fillStyle = '#fff';
        c.beginPath();
        c.arc(side * 21, -88, 14, 0, 7);
        c.fill();
        c.fillStyle = '#1b1b1b';
        c.beginPath();
        c.arc(side * 21 + 4, i % 8 === 5 ? -88 : -90, i % 8 === 5 ? 2 : 7, 0, 7);
        c.fill();
      }
      c.restore();
      return canvas.toDataURL('image/png').split(',')[1];
    });
  });
  await browser.close();
  await mkdir(`${here}out/poses`, {recursive: true});
  await Promise.all(
    poses.map((data, i) =>
      writeFile(`${here}out/poses/${String(i).padStart(2, '0')}.png`, Buffer.from(data, 'base64'))
    )
  );
  await ffmpeg('-framerate', String(1000 / pose), '-i', 'out/poses/%02d.png', '-vf', 'fps=30', ...mjpeg);
  await rm(`${here}out/poses`, {recursive: true});
}

// Converts the Baboony Tim frames the Learn to play lesson uses into WebP under
// public/learn/baboony-tim/. The originals (33 PNGs, 1000 or 2000 px square) are
// gitignored in tmp/baboony_tim/; only this script and its output are committed.
//
//   node scripts/learn/convert-baboony-tim.mjs [source-dir]
//
// The source dir defaults to tmp/baboony_tim in this checkout. A worktree has no
// tmp/, so pass the main checkout's folder there (or `make learn-mascot
// BABOONY_TIM_DIR=...`).
//
// File names say what is drawn, which is not always what the original is called:
//   - beeg_monkey 1-4 are eyes open/closed x mouth open/closed, in that order.
//   - exp_happy has no eyes-open, mouth-open frame.
//   - "just face with open mouth" and "just face with closed mouth" have the SAME
//     mouth. They differ in the eyes (open and closed), so they are a blink pair,
//     not a talking pair. The talking heads are cropped from the expression
//     frames instead.

import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.resolve(process.argv[2] ?? path.join(REPO, 'tmp/baboony_tim'));
const OUT = path.join(REPO, 'public/learn/baboony-tim');

const BODY_PX = 512;
const HEAD_PX = 256;
// Head frames share the head-only pair's shape (582 x 536 once the pair is registered).
const HEAD_ASPECT = 536 / 582;
const HEAD_H = Math.round(HEAD_PX * HEAD_ASPECT);

// Where the head sits in a 2000 px expression frame (measured from the alpha
// channel: ears at x 423-1576, hair tip at y 166). `question` leans left.
const HEAD_CROP = { left: 415, top: 158, width: 1170 };
const HEAD_CROP_LEFT = { question: 345 };

const EYES = ['open', 'closed'];
const MOUTH = ['open', 'closed'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** [source file, output name, 'body' | 'head-crop'][] */
const jobs = [];

const expression = (mood, file) => {
  for (const eyes of EYES) {
    for (const mouth of MOUTH) {
      const name = `${mood}-eyes-${eyes}-mouth-${mouth}`;
      jobs.push([file(cap(eyes), cap(mouth)), name, 'body']);
      jobs.push([file(cap(eyes), cap(mouth)), `head-${name}`, 'head-crop', mood]);
    }
  }
};
expression('excited', (e, m) => `exp_excited/Excited-Eyes${e}-Mouth${m}.png`);
expression('question', (e, m) => `exp_question/Eyes${e}_Mouth${m}.png`);
expression('surprised', (e, m) => `exp_suprised/Suprised-Eyes${e}-Mouth${m}.png`);
expression('sad', (e, m) => `exp_sad/Sad-Eyes${e}-Mouth${m}.png`);

jobs.push(
  ['exp_happy/Open2.png', 'happy-eyes-open-mouth-closed', 'body'],
  ['exp_happy/Closed2.png', 'happy-eyes-closed-mouth-closed', 'body'],
  ['exp_happy/Closed1.png', 'happy-eyes-closed-mouth-open', 'body'],
  ['beeg_monkey/1.png', 'standing-eyes-open-mouth-open', 'body'],
  ['beeg_monkey/2.png', 'standing-eyes-open-mouth-closed', 'body'],
  ['beeg_monkey/3.png', 'standing-eyes-closed-mouth-open', 'body'],
  ['beeg_monkey/4.png', 'standing-eyes-closed-mouth-closed', 'body'],
  ['Pointing.png', 'pointing', 'body'],
);

const webp = (img) => img.webp({ quality: 82, alphaQuality: 100, effort: 6 });

async function body(src, out) {
  await webp(sharp(src).resize(BODY_PX, BODY_PX, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })).toFile(out);
}

async function headCrop(src, out, mood) {
  const { width } = await sharp(src).metadata();
  const s = width / 2000;
  const left = HEAD_CROP_LEFT[mood] ?? HEAD_CROP.left;
  await webp(
    sharp(src)
      .extract({
        left: Math.round(left * s),
        top: Math.round(HEAD_CROP.top * s),
        width: Math.round(HEAD_CROP.width * s),
        height: Math.round(HEAD_CROP.width * HEAD_ASPECT * s),
      })
      .resize(HEAD_PX, HEAD_H, { fit: 'fill' }),
  ).toFile(out);
}

// The head-only pair is drawn 2 px right and 3 px up in the eyes-closed file
// (580 x 536) relative to the eyes-open one (580 x 532). Put both on one 582 x 536
// canvas at the offsets that make the hair line up exactly, so a blink does not jump.
async function headPair() {
  const place = async (file, left, top, name) => {
    const canvas = await sharp({ create: { width: 582, height: 536, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: path.join(SRC, file), left, top }])
      .png()
      .toBuffer();
    await webp(sharp(canvas).resize(HEAD_PX, HEAD_H, { fit: 'fill' })).toFile(path.join(OUT, `${name}.webp`));
  };
  await place('just face with open mouth.png', 0, 3, 'head-happy-eyes-open');
  await place('just face with closed mouth.png', 2, 0, 'head-happy-eyes-closed');
}

await stat(SRC).catch(() => {
  console.error(`No mascot originals at ${SRC}. Pass the folder as the first argument.`);
  process.exit(1);
});
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const [file, name, kind, mood] of jobs) {
  const src = path.join(SRC, file);
  const out = path.join(OUT, `${name}.webp`);
  if (kind === 'body') await body(src, out);
  else await headCrop(src, out, mood);
}
await headPair();

console.log(`Wrote ${jobs.length + 2} frames to ${path.relative(REPO, OUT)}/`);

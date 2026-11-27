// Converts the Baboony Tim frames the Learn to play lesson uses into WebP under
// public/learn/baboony-tim/. Only the sitting figure in the exp_* folders is used,
// with the pointing pose. The originals (PNGs, 1000 or 2000 px square) are
// gitignored in tmp/baboony_tim/; only this script and its output are committed.
//
//   node scripts/learn/convert-baboony-tim.mjs [source-dir]
//
// The source dir defaults to tmp/baboony_tim in this checkout. A worktree has no
// tmp/, so pass the main checkout's folder there (or `make learn-mascot
// BABOONY_TIM_DIR=...`).
//
// File names say what is drawn, which is not always what the original is called:
//   - "just face with open mouth" and "just face with closed mouth" have the SAME
//     mouth. They differ in the eyes (open and closed), so they are a blink pair,
//     not a talking pair, and are not used. Every head is cropped from the
//     sitting figure instead.

import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.resolve(process.argv[2] ?? path.join(REPO, 'tmp/baboony_tim'));
const OUT = path.join(REPO, 'public/learn/baboony-tim');

const BODY_PX = 512;
const HEAD_PX = 256;
// The shape of a head frame, height over width.
const HEAD_ASPECT = 536 / 582;
const HEAD_H = Math.round(HEAD_PX * HEAD_ASPECT);

// Where the head sits in a 2000 px expression frame (measured from the alpha
// channel: ears at x 423-1576, hair tip at y 166). `question` leans left.
const HEAD_CROP = { left: 415, top: 158, width: 1170 };
const HEAD_CROP_LEFT = { question: 345 };

const EYES = ['open', 'closed'];
const MOUTH = ['open', 'closed'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** [source file (or a function that makes the image), output name, 'body' | 'head-crop'][] */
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
// exp_excited is left out on purpose: the site owner does not want that face used.
expression('question', (e, m) => `exp_question/Eyes${e}_Mouth${m}.png`);
expression('surprised', (e, m) => `exp_suprised/Suprised-Eyes${e}-Mouth${m}.png`);
expression('sad', (e, m) => `exp_sad/Sad-Eyes${e}-Mouth${m}.png`);

// Happy, his everyday face. In these file names the word is the eyes, 1 is
// mouth open and 2 is mouth closed.
//
// Open1.png has gray pupils and eye outlines (103,103,103) where the other three
// have black, so used as it is his eyes would change colour each time his mouth
// opened. Apart from the glasses area it differs from Open2.png only in the
// mouth, so the eyes-open talking frame is Open2 with Open1's mouth set in.
// If Open1 is exported again with black eyes, use it directly instead.
const MOUTH_BOX = { left: 830, top: 1040, width: 340, height: 150 }; // in 2000 px
async function happyTalking() {
  const base = sharp(path.join(SRC, 'exp_happy/Open2.png'));
  const s = (await base.metadata()).width / 2000;
  const box = Object.fromEntries(Object.entries(MOUTH_BOX).map(([k, v]) => [k, Math.round(v * s)]));
  const from = sharp(path.join(SRC, 'exp_happy/Open1.png'));
  const fs = (await from.metadata()).width / 2000;
  const mouth = await from
    .extract(Object.fromEntries(Object.entries(MOUTH_BOX).map(([k, v]) => [k, Math.round(v * fs)])))
    .resize(box.width, box.height, { fit: 'fill' })
    .png()
    .toBuffer();
  // The patch is solid (face all the way across), so laying it over replaces the old mouth.
  return base.composite([{ input: mouth, left: box.left, top: box.top }]).png().toBuffer();
}

for (const [file, name] of [
  [happyTalking, 'happy-eyes-open-mouth-open'],
  ['exp_happy/Open2.png', 'happy-eyes-open-mouth-closed'],
  ['exp_happy/Closed2.png', 'happy-eyes-closed-mouth-closed'],
  ['exp_happy/Closed1.png', 'happy-eyes-closed-mouth-open'],
]) {
  jobs.push([file, name, 'body']);
  jobs.push([file, `head-${name}`, 'head-crop', 'happy']);
}

jobs.push(['Pointing.png', 'pointing', 'body']);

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

await stat(SRC).catch(() => {
  console.error(`No mascot originals at ${SRC}. Pass the folder as the first argument.`);
  process.exit(1);
});
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const [file, name, kind, mood] of jobs) {
  const src = typeof file === 'function' ? await file() : path.join(SRC, file);
  const out = path.join(OUT, `${name}.webp`);
  if (kind === 'body') await body(src, out);
  else await headCrop(src, out, mood);
}

console.log(`Wrote ${jobs.length} frames to ${path.relative(REPO, OUT)}/`);

#!/usr/bin/env node
/**
 * Encode video adegan login menjadi aset web di public/media.
 *
 *   node scripts/media/encode-login-scene.mjs <video-sumber> <versi>
 *   contoh: node scripts/media/encode-login-scene.mjs D:/Downloads/scene.mp4 v3
 *
 * Butuh ffmpeg (dengan libx264, libvpx-vp9, libsvtav1, libwebp) di PATH.
 *
 * Hasil, per ukuran (720 dan 1080):
 *   login-scene.<versi>-<ukuran>-av1.mp4   AV1, paling hemat; dipilih lebih dulu
 *   login-scene.<versi>-<ukuran>.webm      VP9, cadangan pertama
 *   login-scene.<versi>-<ukuran>.mp4       H.264, cadangan universal (Safari lama)
 *   login-scene.<versi>-<ukuran>-poster.webp  frame pertama
 *
 * Keyframe dibiarkan default encoder: video pendek yang di-loop tidak butuh
 * seek cepat, dan keyframe rapat membuat berkas jauh lebih besar. Level H.264
 * dikunci (3.1 / 4.0) supaya perangkat lama tetap bisa memutar.
 *
 * Video dibuat loop mulus: LOOP_FADE detik pertama di-crossfade ke ekor video,
 * jadi frame terakhir menyambung ke frame pertama. Audio dibuang, 24fps.
 */
import { spawnSync } from "node:child_process";
import { existsSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const [input, version] = process.argv.slice(2);
if (!input || !/^v\d+$/.test(version ?? "")) {
  console.error("Pakai: node scripts/media/encode-login-scene.mjs <video-sumber> <vN>");
  process.exit(1);
}
if (!existsSync(input)) {
  console.error(`Berkas tidak ditemukan: ${input}`);
  process.exit(1);
}

const OUT_DIR = path.resolve("public/media");
const FPS = 24;
const LOOP_FADE = 0.6;

/** CRF per ukuran; dipilih dengan membandingkan crop frame vs ukuran berkas. */
const SIZES = [
  { height: 720, width: 1280, level: "3.1", h264: 31, vp9: 46, av1: 48, poster: 65 },
  { height: 1080, width: 1920, level: "4.0", h264: 29, vp9: 42, av1: 44, poster: 72 },
];

function run(args) {
  const result = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`ffmpeg gagal: ffmpeg ${args.join(" ")}`);
    process.exit(result.status ?? 1);
  }
}

function probeDuration(file) {
  const result = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file],
    { encoding: "utf8" },
  );
  const duration = Number.parseFloat(result.stdout);
  if (!Number.isFinite(duration)) {
    console.error("Durasi video sumber tidak terbaca.");
    process.exit(1);
  }
  return duration;
}

const duration = probeDuration(input);
const offset = (duration - 2 * LOOP_FADE).toFixed(3);

function loopFilter({ width, height }) {
  return (
    `[0:v]fps=${FPS},scale=${width}:${height}:flags=lanczos,format=yuv420p,split[a][b];` +
    `[a]trim=${LOOP_FADE}:${duration},setpts=PTS-STARTPTS[main];` +
    `[b]trim=0:${LOOP_FADE},setpts=PTS-STARTPTS[head];` +
    `[main][head]xfade=transition=fade:duration=${LOOP_FADE}:offset=${offset},format=yuv420p[v]`
  );
}

for (const size of SIZES) {
  const base = path.join(OUT_DIR, `login-scene.${version}-${size.height}`);
  const common = ["-i", input, "-filter_complex", loopFilter(size), "-map", "[v]", "-an"];
  console.log(`> ${size.height}p`);

  run([...common, "-frames:v", "1", "-c:v", "libwebp", "-quality", String(size.poster), `${base}-poster.webp`]);

  run([
    ...common, "-c:v", "libsvtav1", "-crf", String(size.av1), "-preset", "5",
    "-movflags", "+faststart", `${base}-av1.mp4`,
  ]);

  const passlog = path.join(tmpdir(), `login-scene-${size.height}`);
  const vp9 = [
    ...common, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(size.vp9),
    "-row-mt", "1", "-deadline", "good", "-cpu-used", "1", "-passlogfile", passlog,
  ];
  run([...vp9, "-pass", "1", "-f", "null", process.platform === "win32" ? "NUL" : "/dev/null"]);
  run([...vp9, "-pass", "2", `${base}.webm`]);
  rmSync(`${passlog}-0.log`, { force: true });

  run([
    ...common, "-c:v", "libx264", "-profile:v", "high", "-preset", "veryslow",
    "-crf", String(size.h264), "-tune", "animation", "-level:v", size.level, "-movflags", "+faststart", `${base}.mp4`,
  ]);

  for (const suffix of ["-poster.webp", "-av1.mp4", ".webm", ".mp4"]) {
    const file = `${base}${suffix}`;
    console.log(`  ${path.basename(file)}  ${(statSync(file).size / 1024).toFixed(0)} KB`);
  }
}

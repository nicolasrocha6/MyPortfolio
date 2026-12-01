// Builds components.js, the manifest the component viewers read.
//
//   node tools/build-components.mjs
//
// The browser can't list a folder, so this script does it. It looks for folders
// under images/ whose images are named with Figma's variant syntax
// ("Theme=Dark, Type=Regular · More.png") and writes, for each one:
//   - the property names, in file-name order (Theme first)
//   - every variant: its properties, its path, and a WebP path when one exists
//   - the pixel size (every image in a folder must be the same size)
//   - a demo video, if the folder has an .mp4/.mov/.webm in it
//
// If cwebp is installed (brew install webp), it also writes a .webp next to each
// PNG that doesn't have an up-to-date one. Without it, the PNGs are used as is.
//
// Videos: drop any recording (.mp4/.mov/.webm) into a component's folder. If
// ffmpeg is installed (brew install ffmpeg), it's compressed for the web into
// "<name>.web.mp4" next to it, and the site uses that. The original stays as the
// source and is kept out of git (see .gitignore).
//
// Run it again whenever you add, remove or rename an image.

import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from "node:fs";
import { join, relative, extname, basename } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const imagesDir = join(root, "images");
const out = join(root, "components.js");

const IMAGE = /\.(png|jpe?g)$/i;
const VIDEO = /\.(mp4|mov|webm)$/i;

function hasCwebp() {
  try {
    execFileSync("cwebp", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
const cwebp = hasCwebp();

function hasFfmpeg() {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
const ffmpeg = hasFfmpeg();

// H.264, no audio, at most 1360px wide (2x the widest card), streaming-friendly.
function compressVideo(src, dest) {
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-i", src,
    "-an",
    "-vf", "scale='min(iw,1360)':-2:flags=lanczos,fps=30",
    "-c:v", "libx264", "-preset", "slow", "-crf", "27",
    "-pix_fmt", "yuv420p", "-profile:v", "high",
    "-movflags", "+faststart",
    dest,
  ]);
}

// PNG and JPEG sizes straight from the file header, so no image library is needed.
function imageSize(file) {
  const b = readFileSync(file);
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) break;
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  throw new Error("Can't read the size of " + file);
}

// A video's display size, from its track header ('tkhd' box) in the MP4/MOV.
function videoSize(file) {
  const b = readFileSync(file);
  let at = b.indexOf("tkhd");
  while (at > 3) {
    const start = at - 4;
    const size = b.readUInt32BE(start);
    const width = b.readUInt32BE(start + size - 8) >>> 16;
    const height = b.readUInt32BE(start + size - 4) >>> 16;
    if (width && height) return { width, height };
    at = b.indexOf("tkhd", at + 4);
  }
  return null;
}

// "Theme=Dark, Type=Regular · More" -> [["Theme","Dark"],["Type","Regular · More"]]
function parse(name) {
  return name.split(",").map((pair) => {
    const at = pair.indexOf("=");
    if (at < 0) return null;
    return [pair.slice(0, at).trim(), pair.slice(at + 1).trim()];
  });
}

// Site-root-relative URL with each path segment encoded (spaces, "=", "·").
function url(file) {
  return relative(root, file).split("/").map(encodeURIComponent).join("/");
}

function walk(dir, found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) walk(join(dir, entry.name), found);
  }
  const files = readdirSync(dir).filter((f) => IMAGE.test(f) && f.includes("="));
  if (files.length) found.push(dir);
  return found;
}

const manifest = {};
const problems = [];

for (const dir of walk(imagesDir).sort()) {
  const key = relative(imagesDir, dir); // e.g. "parlayplay/player-card"
  // Sort by name without the extension, so "Regular" comes before "Regular · More".
  const stem = (f) => basename(f, extname(f));
  const names = readdirSync(dir).sort((a, b) => stem(a).localeCompare(stem(b)));
  const images = names.filter((f) => IMAGE.test(f) && f.includes("="));
  // Prefer the compressed web version; make it from the source if it's missing or stale.
  const source = names.find((f) => VIDEO.test(f) && !/\.web\.mp4$/i.test(f));
  let video = names.find((f) => /\.web\.mp4$/i.test(f)) || null;
  if (source) {
    const webName = basename(source, extname(source)) + ".web.mp4";
    const webPath = join(dir, webName);
    const stale = !existsSync(webPath) || statSync(webPath).mtimeMs < statSync(join(dir, source)).mtimeMs;
    if (ffmpeg && stale) compressVideo(join(dir, source), webPath);
    video = existsSync(webPath) ? webName : source;
  }

  const props = [];
  const variants = [];
  let size = null;

  for (const file of images) {
    const path = join(dir, file);
    const name = basename(file, extname(file));
    const pairs = parse(name);
    if (pairs.some((p) => !p)) {
      problems.push(`${key}/${file}: every part of the name needs to be Property=Value`);
      continue;
    }
    const properties = {};
    for (const [p, v] of pairs) {
      if (!props.includes(p)) props.push(p);
      properties[p] = v;
    }

    const s = imageSize(path);
    if (!size) size = s;
    else if (s.width !== size.width || s.height !== size.height) {
      problems.push(`${key}/${file} is ${s.width}×${s.height}, the others are ${size.width}×${size.height}`);
    }

    let webp = null;
    if (/\.png$/i.test(file)) {
      const webpPath = path.replace(/\.png$/i, ".webp");
      const stale = !existsSync(webpPath) || statSync(webpPath).mtimeMs < statSync(path).mtimeMs;
      if (cwebp && stale) execFileSync("cwebp", ["-quiet", "-q", "90", "-m", "6", path, "-o", webpPath]);
      if (existsSync(webpPath)) webp = url(webpPath);
    }

    variants.push({ name, properties, src: url(path), webp });
  }

  // Theme always first, then the rest in the order they appear in the names.
  props.sort((a, b) => (a === "Theme" ? -1 : b === "Theme" ? 1 : 0));

  const vsize = video ? videoSize(join(dir, video)) : null;
  manifest[key] = {
    width: size ? size.width : 0,
    height: size ? size.height : 0,
    props,
    video: video ? url(join(dir, video)) : null,
    videoWidth: vsize ? vsize.width : null,
    videoHeight: vsize ? vsize.height : null,
    variants,
  };
}

const body =
  "// Generated by tools/build-components.mjs. Don't edit by hand: run\n" +
  "//   node tools/build-components.mjs\n" +
  "// after adding, removing or renaming a component image.\n" +
  "window.COMPONENTS = " +
  JSON.stringify(manifest, null, 2) +
  ";\n";
writeFileSync(out, body);

for (const [key, c] of Object.entries(manifest)) {
  console.log(`${key}: ${c.variants.length} variants, ${c.width}×${c.height}, ${c.props.join(" / ")}${c.video ? `, video ${c.videoWidth}×${c.videoHeight}` : ""}`);
}
if (!cwebp) console.log("cwebp not found, so no WebP files were made (brew install webp to add them).");
if (!ffmpeg) console.log("ffmpeg not found, so videos weren't compressed (brew install ffmpeg to add it).");
if (problems.length) {
  console.error("\nProblems:\n  " + problems.join("\n  "));
  process.exitCode = 1;
}

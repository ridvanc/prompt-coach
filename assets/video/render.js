// Records demo.html frame by frame into a vertical 1080x1920 MP4 and a small GIF for the README.
// Needs Playwright (with Chromium) and ffmpeg; neither is a dependency of the plugin itself.
//
//   node assets/video/render.js en        -> assets/demo-en.mp4, assets/demo-en.gif
//   node assets/video/render.js tr        -> assets/demo-tr.mp4, assets/demo-tr.gif
//   node assets/video/render.js en 12.5   -> one PNG of the frame at 12.5 s, for checking a scene
const path = require("path");
const { spawn } = require("child_process");
const { chromium } = require("playwright");

const lang = process.argv[2] === "tr" ? "tr" : "en";
const still = process.argv[3] !== undefined ? Number(process.argv[3]) : null;
const FPS = 30;
const out = path.join(__dirname, "..", `demo-${lang}`);

function ffmpeg(args, input) {
  const p = spawn("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: [input ? "pipe" : "ignore", "inherit", "inherit"] });
  const done = new Promise((resolve, reject) => p.on("close", code => code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  return { stdin: p.stdin, done };
}

(async () => {
  const browser = await chromium.launch({ args: ["--disable-gpu"] });
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1.5 });
  await page.goto("file://" + path.join(__dirname, "demo.html") + `?lang=${lang}`);
  await page.evaluate(() => document.fonts.ready);

  if (still !== null) {
    await page.evaluate(t => window.render(t), still);
    const file = `${out}-${still}.png`;
    await page.screenshot({ path: file });
    console.log(file);
    return browser.close();
  }

  const duration = await page.evaluate(() => window.DURATION);
  const video = ffmpeg(["-f", "image2pipe", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${out}.mp4`], true);
  const frames = Math.round(duration * FPS);
  for (let i = 0; i < frames; i++) {
    await page.evaluate(t => window.render(t), i / FPS);
    const png = await page.screenshot({ type: "png" });
    if (!video.stdin.write(png)) await new Promise(r => video.stdin.once("drain", r));
    if (i % (FPS * 5) === 0) process.stdout.write(`${lang}: ${Math.round(i / FPS)}s / ${duration}s\n`);
  }
  video.stdin.end();
  await video.done;
  await browser.close();

  // GIF for the README: smaller and fewer frames, one palette for the whole clip.
  await ffmpeg(["-i", `${out}.mp4`, "-vf",
    "fps=12,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
    `${out}.gif`]).done;
  console.log(`${out}.mp4\n${out}.gif`);
})().catch(err => { console.error(err); process.exit(1); });

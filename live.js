// SPDX-License-Identifier: LicenseRef-Nanduti-1.0
//
// The shaders that move inside the text: every figure with data-live="<file>:<name>" shows one from
// programs/<file>.json, made by build-nodes.mjs with the app's own generator. A browser only lends a
// few WebGL contexts, so a single player draws them all and each figure keeps a copy of its frame.
import { Player } from "./player.js";

const still = matchMedia("(prefers-reduced-motion: reduce)");
const figures = [...document.querySelectorAll("[data-live]")];
const files = new Map();
const programs = (file) => files.get(file) ?? files.set(file, fetch(`programs/${file}.json`).then((r) => r.json())).get(file);
/** Frames drawn before the first picture is shown: one that remembers starts from nothing. */
const WARM = 100;
/** Where a shader without memory is first seen, in seconds. */
const AT = 2.3;

let player = null;
let playing = null;
/** Whoever stopped one by hand does not want the next one to start by itself. */
let quiet = still.matches;

const canvasOf = (figure) => figure.querySelector("canvas");
const buttonOf = (figure) => figure.querySelector("button");
const sizeOf = (figure) => [canvasOf(figure).width, canvasOf(figure).height];
const copy = (figure) => canvasOf(figure).getContext("2d").drawImage(player.canvas, 0, 0);

async function open(figure) {
  const [file, name] = figure.dataset.live.split(":");
  const program = (await programs(file))[name];
  await player.load(program);
  player.size = sizeOf(figure);
  const remembers = program.passes.length > 1;
  if (!remembers) player.time = AT;
  for (let i = remembers ? WARM : 1; i > 0; i--) player.render(1 / 30, player.size);
}

/** One at a time: they share the player. */
let queue = Promise.resolve();
const inTurn = (task) => (queue = queue.then(task).catch((e) => console.error(e)));

const paint = (figure) =>
  inTurn(async () => {
    if (figure.dataset.painted) return;
    const back = playing;
    if (back) player.pause();
    await open(figure);
    copy(figure);
    figure.dataset.painted = "yes";
    if (back) await open(back).then(() => player.play());
  });

const say = (figure, on) => {
  figure.classList.toggle("playing", on);
  const button = buttonOf(figure);
  if (button) button.textContent = on ? "Pausar" : "Animar";
};
function stop() {
  if (!playing) return;
  player.pause();
  say(playing, false);
  playing = null;
}
const play = (figure) =>
  inTurn(async () => {
    if (playing === figure) return;
    stop();
    await open(figure);
    copy(figure);
    figure.dataset.painted = "yes";
    playing = figure;
    player.onframe = () => copy(figure);
    say(figure, true);
    if (!document.hidden) player.play();
  });

/** What the page's keys and pointer are for a shader that listens to them. */
function listen(figure) {
  const canvas = canvasOf(figure);
  const point = (e, down) => {
    const r = canvas.getBoundingClientRect();
    player.point((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, down);
  };
  canvas.addEventListener("pointerdown", async (e) => {
    canvas.focus({ preventScroll: true });
    if (playing !== figure) await play(figure);
    point(e, true);
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => playing === figure && e.buttons & 1 && point(e, false));
  canvas.addEventListener("pointerup", () => player.release());
  const key = (e, down) => {
    // Tab still leaves, and the browser keeps its shortcuts.
    if (playing !== figure || e.ctrlKey || e.metaKey || e.altKey || e.key === "Tab" || e.key === "Escape") return;
    player.key(e.keyCode & 255, down);
    e.preventDefault();
  };
  canvas.addEventListener("keydown", (e) => key(e, true));
  canvas.addEventListener("keyup", (e) => key(e, false));
}

function start() {
  try {
    player = new Player(document.createElement("canvas"), (name) => `img/${name}`);
  } catch {
    // Without WebGL2 the text still says it all, and the empty pictures go away.
    document.documentElement.classList.add("no-webgl");
    return;
  }
  for (const figure of figures) {
    buttonOf(figure)?.addEventListener("click", () => {
      if (playing === figure) {
        quiet = true;
        stop();
      } else {
        quiet = false;
        play(figure);
      }
    });
    if (figure.dataset.hands !== undefined) listen(figure);
    // The small ones of the node list move while they are looked at.
    if (figure.dataset.hover !== undefined && matchMedia("(hover: hover)").matches) {
      figure.addEventListener("pointerenter", () => !still.matches && play(figure));
      figure.addEventListener("pointerleave", () => !figure.contains(document.activeElement) && playing === figure && stop());
    }
  }
  const near = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && (near.unobserve(e.target), paint(e.target))), { rootMargin: "300px" });
  const inside = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting && playing === target) stop();
        else if (isIntersecting && !quiet && target.dataset.hover === undefined) play(target);
      }),
    { threshold: 0.7 },
  );
  figures.forEach((figure) => (near.observe(figure), inside.observe(figure)));
  document.addEventListener("visibilitychange", () => playing && (document.hidden ? player.pause() : player.play()));
}
start();

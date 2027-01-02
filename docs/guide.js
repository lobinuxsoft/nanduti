// SPDX-License-Identifier: LicenseRef-Nanduti-1.0
//
// What the tutorial, the node list and the front page share: the recordings, the buttons that copy
// and the search of nodes.

const still = matchMedia("(prefers-reduced-motion: reduce)");

// ---- Recordings ----
// Each plays while it is on screen. Its controls are always there, and one stopped by hand stays so.
for (const clip of document.querySelectorAll("video[data-clip]")) {
  const name = clip.dataset.clip;
  Object.assign(clip, { muted: true, loop: true, playsInline: true, controls: true, preload: "none", poster: `clips/${name}.webp` });
  for (const type of ["webm", "mp4"]) {
    const source = document.createElement("source");
    source.src = `clips/${name}.${type}`;
    source.type = `video/${type}`;
    clip.append(source);
  }
  let ours = false;
  let stopped = still.matches;
  clip.addEventListener("pause", () => {
    if (!ours && !clip.ended) stopped = true;
    ours = false;
  });
  clip.addEventListener("play", () => (stopped = false));
  new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting && !stopped) clip.play().catch(() => {});
      else if (!entry.isIntersecting && !clip.paused) {
        ours = true;
        clip.pause();
      }
    },
    { threshold: 0.5 },
  ).observe(clip);
}

// ---- Copy ----
for (const button of document.querySelectorAll(".copy")) {
  button.addEventListener("click", async () => {
    const text = button.previousElementSibling.textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copiado";
    } catch {
      getSelection().selectAllChildren(button.previousElementSibling);
      button.textContent = "Seleccionado: copialo con Ctrl+C";
    }
    setTimeout(() => (button.textContent = "Copiar"), 2500);
  });
}

// ---- The tutorial's index ----
const index = document.querySelector(".index details");
if (index) {
  const wide = matchMedia("(min-width: 1080px)");
  const fold = () => (index.open = wide.matches);
  wide.addEventListener("change", fold);
  fold();
  const links = new Map([...index.querySelectorAll("a")].map((a) => [a.hash.slice(1), a]));
  index.addEventListener("click", (e) => e.target.closest("a") && !wide.matches && (index.open = false));
  const seen = new Set();
  const watch = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => (e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id)));
      const [now] = [...links.keys()].filter((id) => seen.has(id));
      if (now) links.forEach((a, id) => (id === now ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    },
    { rootMargin: "-20% 0px -70% 0px" },
  );
  links.forEach((_, id) => watch.observe(document.getElementById(id)));
}

// ---- The search of nodes ----
const find = document.getElementById("find");
if (find) {
  const plain = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const kinds = [...document.querySelectorAll(".kind")];
  const search = () => {
    const words = plain(find.value).split(/\s+/).filter(Boolean);
    for (const kind of kinds) kind.hidden = !words.every((w) => kind.dataset.words.includes(w));
    for (const group of document.querySelectorAll(".group")) group.hidden = [...group.querySelectorAll(".kind")].every((k) => k.hidden);
    document.querySelector(".none").hidden = kinds.some((k) => !k.hidden);
  };
  find.addEventListener("input", search);
  // A link to a node shows it, whatever was being looked for.
  addEventListener("hashchange", () => {
    if (document.getElementById(location.hash.slice(1))?.closest("[hidden]")) {
      find.value = "";
      search();
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  });
  addEventListener("keydown", (e) => {
    if (e.key === "/" && !/^(INPUT|CANVAS)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      find.focus();
    }
  });
  search();
}

// SPDX-License-Identifier: LicenseRef-Nanduti-1.0
//
// Writes what this site says about the node editor from the editor itself: the list in nodos.html,
// from the app's catalogue; the "uno por uno" lists and the code of tutorial.html, from the graphs in
// recetas/; the examples in index.html; and programs/*.json, the shaders the pages draw, with the
// app's own generator.
//
//   node docs/build-nodes.mjs ../nanduti-app           after changing a node, an example or a recipe
//   node docs/build-nodes.mjs ../nanduti-app --check   only says whether something is out of date (exit 1)
//
// The path is the folder with the app's code, which is not in this repo: it needs its dependencies
// installed (npm ci in its app/). Needs Node 22.18 or newer, which reads the app's TypeScript as it
// is. See README.md.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { draw, EXAMPLES } from "./node-examples.mjs";

const folder = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
if (!folder || !existsSync(resolve(folder, "app/src/graph/nodes.ts"))) {
  console.error("Falta la carpeta del código de la app: node docs/build-nodes.mjs ../nanduti-app");
  process.exit(1);
}
const here = (file) => new URL(file, import.meta.url);
const app = (file) => new URL(file, `${pathToFileURL(resolve(folder, "app/src"))}/`);
const { generateGraph } = await import(app("graph/generate.ts"));
const { keyOf, nodeById, passNamed } = await import(app("graph/model.ts"));
const { CATEGORIES, inputsOf, KINDS, outputsOf, titleOf } = await import(app("graph/nodes.ts"));
const { parseGraph } = await import(app("graph/parse.ts"));
const check = process.argv.includes("--check");
const problems = [];

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const plain = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const hex = (color) => `#${color.slice(0, 3).map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0")).join("")}`;
/** As the app writes them: a decimal point, and a minus that can be read. */
const numbers = (value) => value.map((v) => String(Number(v.toFixed(4))).replace("-", "−")).join(" y ");

/** The shader of a graph, or what is wrong with it. Whatever the app does not take is a problem here. */
function program(graph, name) {
  const wires = (g) => [...g.passes, ...(g.groups ?? [])].reduce((sum, p) => sum + p.wires.length, 0);
  const read = parseGraph(graph);
  if (wires(read) !== wires(graph)) problems.push(`${name}: hay cables que la app no conecta`);
  const made = generateGraph(read);
  problems.push(...made.problems.map((p) => `${name}: ${p.text}`));
  return made.program;
}
/** Whether an input shows as a colour, as in canvas.tsx. */
const isColor = (node, pin) => pin.width === 3 && (node.type === "code" ? /^color/i.test(pin.key) : KINDS[node.type].category !== "vector");
const shown = (node, pin, value) => (isColor(node, pin) ? `<i class="swatch" style="background:${hex(value)}"></i>${hex(value)}` : numbers(value));

// ---- nodos.html ----
const shaders = {};
/** A note is not listed: it draws nothing. The tutorial tells about them. */
const GROUPS = [...CATEGORIES.filter(([category]) => category !== "note"), ["output", "Salida"]];
const about = (kind) => (kind.category === "output" || !kind.also ? "" : `<p class="also">También lo encuentra: ${escape(kind.also.split(" ").join(", "))}.</p>`);

/** What a node's pins depend on, for those that have none of their own. */
const OWN = {
  record: 'Tiene una entrada por cada campo de la estructura. Está explicado en <a href="tutorial.html#fichas">el tutorial</a>.',
  recordRead: "Tiene una salida por cada campo que se elige.",
  recordWrite: "Tiene una entrada por cada campo que se elige.",
  group: 'Las entradas y las salidas las pone cada grupo. Está explicado en <a href="tutorial.html#grupos">el tutorial</a>.',
  entry: "Aparece solo adentro de un grupo, con una salida por cada cosa que le entra.",
  exit: "Aparece solo adentro de un grupo, con una entrada por cada cosa que da. En uno que se repite tiene además «cortar».",
};

function card(type) {
  const kind = KINDS[type];
  const node = { id: 1, type, x: 0, y: 0 };
  const found = EXAMPLES[type];
  if (!found) {
    problems.push(`«${kind.title}» (${type}) no tiene ejemplo en node-examples.mjs`);
    return "";
  }
  const [example, caption] = found;
  shaders[type] = program(draw(example), `ejemplo de ${type}`);
  const code = shaders[type].passes.map((p) => p.code).join("\n");
  const hands = /iMouse/.test(code) || shaders[type].passes.some((p) => p.inputs.some((i) => i.kind === "keyboard"));
  const moves = hands || /iTime|iFrame/.test(code) || shaders[type].passes.length > 1;
  const pins = (list, line) => list.map((pin) => `<li class="${pin.picture ? "picture" : `w${pin.width}`}">${line(pin)}</li>`).join("");
  const inputs = pins(inputsOf(node), (pin) => `<b>${escape(pin.name)}</b>${pin.value ? ` <span class="start">${shown(node, pin, pin.value)}</span>` : ""} ${escape(pin.about)}`);
  const outputs = pins(outputsOf(node), (pin) => `<b>${escape(pin.name)}</b>`);
  const fields = (kind.fields ?? []).filter((f) => f.kind !== "hidden").map((f) => {
    if (f.options) return `<li><b>${escape(f.name)}</b> ${escape(f.options.length > 12 ? "Espacio, las flechas, Enter, Mayús, las letras y los números" : f.options.map(([, name]) => name).join(", "))}.</li>`;
    if (f.kind === "number") return `<li><b>${escape(f.name)}</b> <span class="start">${numbers([f.value])}</span></li>`;
    if (f.kind === "count") return `<li><b>${escape(f.name)}</b> <span class="start">${f.value}</span> Para sumar o sacar.</li>`;
    if (f.kind === "keys") return `<li><b>${escape(f.name)}</b> Se tildan los que hagan falta.</li>`;
    if (f.kind === "color") return `<li><b>${escape(f.name)}</b> <span class="start"><i class="swatch" style="background:${hex(f.value)}"></i>${hex(f.value)}</span></li>`;
    const what = { image: "un PNG o un JPEG de tu disco", code: "se escribe con Editar", title: "el que se ve arriba del nodo", pattern: `con x, y, z y w, hasta cuatro letras. Empieza en ${f.value}` }[f.kind];
    return `<li><b>${escape(f.name)}</b> ${escape(what)}.</li>`;
  });
  const part = (name, items, cls = "") => (items.length ? `<h4>${name}</h4><ul class="pins ${cls}">${typeof items === "string" ? items : items.join("")}</ul>` : "");
  const words = plain(`${kind.title} ${kind.also ?? ""} ${type} ${GROUPS.find(([c]) => c === kind.category)[1]}`);
  return `<article class="kind ${kind.category}" id="${type}" data-words="${escape(words)}">
<figure class="live" data-live="nodos:${type}"${moves ? " data-hover" : ""}${hands ? " data-hands" : ""}><canvas width="384" height="216"${hands ? ' tabindex="0"' : ""} role="img" aria-label="Ejemplo del nodo ${escape(kind.title)}"></canvas>${moves ? '<button type="button">Animar</button>' : ""}</figure>
<div class="what"><h3><a href="#${type}">${escape(kind.title)}</a></h3>
<p>${escape(kind.about)}</p>${caption ? `<p class="caption">${escape(caption)}</p>` : ""}${about(kind)}</div>
<div class="parts">${part("Entradas", inputs)}${part("Ajustes", fields, "plain")}${part("Salidas", outputs, "row")}${OWN[type] ? `<p>${OWN[type]}</p>` : ""}${type === "code" ? "<p>Las suyas dependen del código: entran las de su última función y sale lo que devuelve. Está explicado en <a href=\"tutorial.html#codigo\">el tutorial</a>.</p>" : ""}</div>
</article>`;
}

const listed = GROUPS.map(([category, name]) => {
  const types = Object.keys(KINDS).filter((type) => KINDS[type].category === category);
  return `<section class="group ${category}" id="g-${category}">\n<h2>${name}</h2>\n${types.map(card).join("\n")}\n</section>`;
}).join("\n");
for (const type of Object.keys(EXAMPLES)) if (!KINDS[type]) problems.push(`node-examples.mjs tiene un ejemplo de «${type}», que ya no existe`);

const total = Object.values(KINDS).filter((k) => !["output", "note"].includes(k.category)).length;
const groups = GROUPS.map(([category, name]) => `<a class="${category}" href="#g-${category}">${name}</a>`).join("\n");

// ---- tutorial.html ----
/** A recipe's nodes in reading order, each with what is set in it and what comes into it. */
function oneByOne(graph) {
  const sheets = [...graph.passes, ...(graph.groups ?? [])];
  const several = sheets.length > 1;
  return sheets
    .map((sheet) => {
      const names = new Map();
      const order = sheet.nodes.filter((n) => n.type !== "note").sort((a, b) => a.x - b.x || a.y - b.y);
      for (const node of order) {
        const twins = order.filter((n) => titleOf(n) === titleOf(node));
        names.set(node.id, twins.length > 1 ? `${titleOf(node)} ${twins.indexOf(node) + 1}` : titleOf(node));
      }
      const items = order.map((node) => {
        const parts = [];
        for (const field of KINDS[node.type].fields ?? []) {
          const value = node.fields?.[field.key];
          if (value === undefined || field.kind === "title" || field.kind === "code") continue;
          if (field.key === "buffer" || ["hidden", "count", "keys"].includes(field.kind)) continue;
          parts.push(`${escape(field.name)} <b>${field.options ? escape(field.options.find(([v]) => v === value)[1]) : field.kind === "image" ? "tu imagen" : field.kind === "color" ? hex(value) : escape(value)}</b>`);
        }
        for (const pin of inputsOf(node)) {
          const wire = sheet.wires.find((w) => w.to[0] === node.id && w.to[1] === pin.key);
          if (wire) {
            const from = nodeById(sheet, wire.from[0]);
            const outputs = outputsOf(from);
            const out = outputs.find((o) => o.key === wire.from[1]);
            parts.push(`${escape(pin.name)} ← ${escape(names.get(from.id))}${outputs.length > 1 ? `, <i>${escape(out.name)}</i>` : ""}`);
          } else if (node.pins?.[pin.key]) parts.push(`${escape(pin.name)} <b>${shown(node, pin, node.pins[pin.key])}</b>`);
        }
        return `<li class="${KINDS[node.type].category}"><b class="name">${escape(names.get(node.id))}</b> ${parts.join(" · ") || (node.type === "entry" ? "lo que le llega al grupo" : "queda como viene")}</li>`;
      });
      return `${several ? `<h4>${sheet.kind === "group" ? `Adentro de ${escape(sheet.name)}` : passNamed(keyOf(sheet))}</h4>` : ""}<ul class="wiring">${items.join("")}</ul>`;
    })
    .join("");
}
const recipes = {};
/** What goes between the marks of tutorial.html. */
const lists = {};
for (const file of readdirSync(here("recetas/")).filter((f) => f.endsWith(".json")).sort()) {
  const name = file.slice(0, -5);
  const graph = JSON.parse(readFileSync(here(`recetas/${file}`), "utf8"));
  recipes[name] = program(graph, `receta ${name}`);
  lists[`receta ${name}`] = oneByOne(parseGraph(graph));
  // The code to copy is the one that was tried.
  const written = graph.passes.flatMap((p) => p.nodes).find((n) => n.type === "code")?.fields?.code;
  if (written) lists[`codigo ${name}`] = escape(written.trimEnd());
  if (graph.common) lists[`comun ${name}`] = escape(graph.common.trimEnd());
}

// ---- index.html: the shaders that come with the app ----
const examples = readdirSync(app("examples/"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => ({ dir: d.name, ...JSON.parse(readFileSync(app(`examples/${d.name}/example.json`), "utf8")) }))
  .sort((a, b) => a.order - b.order);
/** In the order of app/src/examples/index.ts; a group that is not here goes last. */
const SHELVES = ["Hechos con nodos", "Yaguaretés", "Juegos"];
const shelves = [...new Set([...SHELVES, ...examples.map((e) => e.group)])].filter((group) => examples.some((e) => e.group === group));
const gallery = shelves
  .map((group) => {
    const cards = examples.filter((e) => e.group === group).map((e) => `<li><img src="img/ejemplos/${e.dir}.jpg" alt="" width="240" height="135" loading="lazy"><b>${escape(e.name)}</b></li>`);
    return `<h3>${escape(group)}</h3>\n<ul class="shelf">${cards.join("\n")}</ul>`;
  })
  .join("\n");

// ---- Writing ----
let stale = 0;
function write(file, text) {
  const next = Buffer.from(text);
  try {
    if (readFileSync(here(file)).equals(next)) return;
  } catch {
    // Not made yet.
  }
  stale++;
  if (check) console.log(`quedó viejo: docs/${file}`);
  else writeFileSync(here(file), next);
}
/** Puts each text between its marks: <!-- name --> … <!-- /name -->. */
function fill(file, parts) {
  let text = readFileSync(here(file), "utf8");
  for (const [name, part] of Object.entries(parts)) {
    const [open, close] = [`<!-- ${name} -->`, `<!-- /${name} -->`];
    if (!text.includes(open) || !text.includes(close)) {
      problems.push(`docs/${file} no tiene dónde poner «${name}»`);
      continue;
    }
    text = `${text.slice(0, text.indexOf(open) + open.length)}${part}${text.slice(text.indexOf(close))}`;
  }
  write(file, text);
}
fill("nodos.html", { grupos: `\n${groups}\n`, nodos: `\n${listed}\n`, total: String(total) });
fill("tutorial.html", { total: String(total), ...lists });
fill("index.html", { total: String(total), cuantos: String(examples.length), ejemplos: `\n${gallery}\n` });
if (!check) mkdirSync(here("img/ejemplos/"), { recursive: true });
for (const { dir } of examples) write(`img/ejemplos/${dir}.jpg`, readFileSync(app(`examples/${dir}/thumb.jpg`)));
write("programs/nodos.json", `${JSON.stringify(shaders)}\n`);
write("programs/recetas.json", `${JSON.stringify(recipes)}\n`);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
if (check && stale) {
  console.error(`Corré: node docs/build-nodes.mjs ${folder}`);
  process.exit(1);
}
console.log(check ? "ok: la web dice lo mismo que el editor" : `listo: ${total} nodos y ${Object.keys(recipes).length} recetas, ${stale} archivos cambiados`);

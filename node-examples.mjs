// SPDX-License-Identifier: LicenseRef-Nanduti-1.0
//
// One small graph per node of the editor, for the pictures of nodos.html: what the node does, seen.
// build-nodes.mjs turns them into shaders with the app's own generator, and stops if a node of the
// catalogue has no example here. `g.sine({ value: x })` adds a node: an input takes a number, a list
// or another node (its first output; `node.at("v")` for another one). Settings go second.

export const NIGHT = [0.09, 0.067, 0.231];
export const DUSK = [0.227, 0.102, 0.361];
export const SUNSET = [1, 0.541, 0.388];
export const SUN = [1, 0.824, 0.478];
export const SEA = [0.082, 0.706, 0.741];
export const LIGHT = [0.965, 0.945, 1];

/**
 * A graph of one pass, or of several when the example adds buffers with its second argument. The third
 * makes groups and records: `more.group({ name, inputs, outputs, repeat }, (g, entry) => outputs)` and
 * `more.record(name, fields)` give the id that a node says in its settings.
 */
export function draw(example) {
  const passes = [];
  const [groups, records] = [[], []];
  const pass = (kind, buffer, first = "output") => {
    const sheet = { kind, ...(buffer ? { buffer } : {}), nodes: [{ id: 1, type: first, x: 0, y: 0 }], wires: [] };
    const add = (type, pins = {}, fields = {}) => {
      const id = sheet.nodes.length + 1;
      const node = { id, type, x: 0, y: 0, fields, pins: {} };
      sheet.nodes.push(node);
      for (const [key, value] of Object.entries(pins)) {
        if (typeof value === "number") node.pins[key] = [value];
        else if (Array.isArray(value)) node.pins[key] = value;
        else sheet.wires.push({ from: value.end ?? [value.id, value.first], to: [id, key] });
      }
      return { id, type, get first() { return FIRST[type] ?? "out"; }, at: (key) => ({ end: [id, key] }) };
    };
    const g = new Proxy({}, { get: (_, type) => (pins, fields) => add(type, pins, fields) });
    return { g, sheet, end: (last) => (sheet.wires.push({ from: last.end ?? [last.id, last.first], to: [1, "color"] }), passes.push(sheet)) };
  };
  const { g, end } = pass("image");
  end(example(g, (buffer, make) => {
    const other = pass("buffer", buffer);
    other.end(make(other.g));
  }, {
    group: ({ name, inputs, outputs, repeat }, make) => {
      const id = `g${groups.length + 1}`;
      const { g, sheet } = pass("group", undefined, "exit");
      const made = make(g, g.entry());
      for (const [key, value] of Object.entries(made)) sheet.wires.push({ from: value.end ?? [value.id, value.first], to: [1, key] });
      groups.push({ ...sheet, id, name, inputs, outputs, ...(repeat ? { repeat: true } : {}) });
      return id;
    },
    record: (name, fields) => (records.push({ id: `r${records.length + 1}`, name, fields }), `r${records.length}`),
  }));
  return { version: 1, passes: passes.sort((a, b) => (a.buffer ?? "Z").localeCompare(b.buffer ?? "Z")), ...(groups.length ? { groups } : {}), ...(records.length ? { records } : {}) };
}
const FIRST = { readPixel: "rgba", readPicture: "rgba", pictureSize: "size", list: "list", listWrite: "list", record: "record", recordWrite: "record", uv: "uv", pixel: "uv", time: "time", resolution: "size", mouse: "position", color: "rgb", texture: "rgba", buffer: "rgba", keyboard: "held", split: "x", tiling: "uv", panner: "uv", rotator: "uv", polar: "uv", twirl: "uv", radialShear: "uv", spherize: "uv", fractalNoise: "value", voronoi: "f1", blend: "rgb", desaturate: "rgb", rainbow: "rgb" };

// ---- Things the examples share ----
const screen = (g) => g.uv({}, { mode: "screen" });
/** Two colours by a mask. */
const paint = (g, mask, b = SUN, a = NIGHT) => g.mix({ a, b, t: mask });
/** What to look at a coordinate with: a board with a circle on it, both drawn where it says. */
const grid = (g, uv) => paint(g, g.checker({ uv, tiles: [6, 6] }), SUNSET, DUSK);
const board = (g, uv) => {
  const tiles = paint(g, g.checker({ uv, tiles: [6, 6] }), [0.36, 0.24, 0.56], DUSK);
  return g.mix({ a: tiles, b: SUNSET, t: g.circle({ uv, radius: 0.2 }) });
};
/** A curve: filled under it, or only its line. `value` goes from 0, at the bottom, to 1. */
const line = (g, value, v, width = 0.012) => g.smoothstep({ low: width * 1.6, high: width, value: g.abs({ value: g.subtract({ a: value, b: v }) }) });
/**
 * What a node does to numbers: the curves that come in, thin, and what comes out, filled. `x` goes
 * from 0 to 1 along the picture; `scale` and `lift` put the values in it.
 */
const plot = (make, scale = 0.8, lift = 0.1) => (g) => {
  const at = screen(g);
  const [x, v] = [at.at("u"), at.at("v")];
  const { inputs, out } = make(g, x);
  const place = (value) => g.mulAdd({ value, scale, offset: lift });
  const result = place(out);
  let picture = g.mix({ a: NIGHT, b: [0.42, 0.22, 0.4], t: g.step({ edge: v, value: result }) });
  picture = g.mix({ a: picture, b: [0.29, 0.25, 0.5], t: line(g, place(g.number({}, { number: 0 })), v, 0.003) });
  inputs.forEach((input, i) => (picture = g.mix({ a: picture, b: i ? [0.61, 0.89, 0.54] : SEA, t: line(g, place(input), v, 0.008) })));
  return g.mix({ a: picture, b: SUN, t: line(g, result, v, 0.014) });
};
const wave = (g, x, turns = 6.2832, by = 0.4, lift = 0.5) => g.mulAdd({ value: g.sine({ value: g.multiply({ a: x, b: turns }) }), scale: by, offset: lift });
const one = (type, scale, lift, input = (g, x) => x) =>
  plot((g, x) => {
    const value = input(g, x);
    return { inputs: [value], out: g[type]({ value }) };
  }, scale, lift);
const two = (type, scale, lift, pins = {}) =>
  plot((g, x) => {
    const [a, b] = [wave(g, x), x];
    return { inputs: [a, b], out: g[type]({ a, b, ...pins }) };
  }, scale, lift);

/** Whether this pixel is inside a circle, 1 or 0. */
const inside = (g, at, radius = 0.24) => g.compare({ a: g.distance({ b: at }), b: radius });
/** From the centre, as three numbers. */
const fromCentre = (g) => g.subtract({ a: g.uv(), b: g.combine({ x: 0.5, y: 0.5 }) });
/** Eight bars, as high as the numbers of a list. */
const bars = (g, list) => {
  const at = screen(g);
  const which = g.floor({ value: g.multiply({ a: at.at("u"), b: 8 }) });
  const gap = g.step({ edge: 0.1, value: g.fract({ value: g.multiply({ a: at.at("u"), b: 8 }) }) });
  return paint(g, g.multiply({ a: g.compare({ a: at.at("v"), b: g.listRead({ list, at: which }) }), b: gap }), SEA);
};
const COLOR = { key: "tint", name: "color", width: 3, value: SUNSET };
/** A ball, as a record: where it is, how big and its colour. */
const ball = (more) => more.record("Bolita", [{ key: "x", name: "lugar", width: 1, value: [0.5] }, { key: "size", name: "tamaño", width: 1, value: [0.2] }, COLOR]);
const drawn = (g, record, kept, back = NIGHT) => {
  const read = g.recordRead({ record: kept }, { record, keys: "x size tint" });
  return g.mix({ a: back, b: read.at("tint"), t: g.smoothstep({ low: read.at("size"), high: g.subtract({ a: read.at("size"), b: 0.01 }), value: g.distance({ b: g.combine({ x: read.at("x"), y: 0.5 }) }) }) });
};
/** A group that draws a glow where it is told. */
const GLOW = {
  name: "Brillo",
  inputs: [{ key: "at", name: "lugar", width: 2, value: [0.5, 0.5] }, COLOR],
  outputs: [{ key: "light", name: "luz", width: 3 }],
};
const glow = (g, entry) => ({ light: g.multiply({ a: entry.at("tint"), b: g.exp({ value: g.multiply({ a: g.distance({ b: entry.at("at") }), b: -9 }) }) }) });

const CURVES = "Los trazos finos son lo que entra; el grueso, lo que sale.";

/** The example of each node, and what to say about it when the picture needs a word. */
export const EXAMPLES = {
  // ---- Entrada ----
  uv: [(g) => { const at = g.uv(); return g.combine({ x: at.at("u"), y: at.at("v"), z: 0.35 }); }, "La coordenada pintada: u en el rojo, v en el verde."],
  pixel: [(g) => paint(g, g.fract({ value: g.multiply({ a: g.pixel(), b: 0.0625 }) }), SEA), "Se repite cada 16 píxeles, en cualquier pantalla."],
  time: [(g) => { const t = g.time(); const wide = g.mulAdd({ value: t.at("sine"), scale: 0.13, offset: 0.27 }); return paint(g, g.circle({ radius: wide }), SUNSET); }, "El seno del tiempo cambia el radio."],
  resolution: [(g) => { const at = screen(g); const cells = g.combine({ x: g.multiply({ a: g.resolution().at("aspect"), b: 6 }), y: 6 }); return paint(g, g.checker({ uv: at, tiles: cells }), SEA, [0.043, 0.184, 0.4]); }, "Con ancho ÷ alto, las casillas quedan cuadradas en cualquier pantalla."],
  mouse: [(g) => paint(g, g.smoothstep({ low: 0.4, high: 0, value: g.distance({ b: g.mouse() }) })), "Arrastrá sobre la imagen."],
  number: [(g) => paint(g, g.circle({ radius: g.number({}, { number: 0.3 }) }), LIGHT), "Un mismo 0.3 puede ir a muchos nodos."],
  color: [(g) => g.color({}, { color: SUNSET })],
  texture: [(g) => g.texture({}, { image: "olas.jpg" })],
  buffer: [(g, buffer) => {
    buffer("A", (b) => {
      const t = b.time();
      const at = b.combine({ x: b.mulAdd({ value: t.at("sine"), scale: 0.6, offset: 0.5 }), y: b.mulAdd({ value: t.at("cosine"), scale: 0.32, offset: 0.5 }) });
      const spot = b.smoothstep({ low: 0.09, high: 0.05, value: b.distance({ b: at }) });
      return b.max({ a: b.multiply({ a: spot, b: b.rainbow({ phase: t.at("slow") }) }), b: b.multiply({ a: b.buffer(), b: 0.975 }) });
    });
    return g.buffer();
  }, "El buffer se lee a sí mismo un poco más oscuro: queda una estela."],
  keyboard: [(g) => { const k = g.keyboard(); return g.mix({ a: paint(g, g.rectangle({ size: [0.9, 0.3], softness: 0.01 }), [0.3, 0.24, 0.5]), b: SUN, t: g.multiply({ a: g.rectangle({ size: [0.9, 0.3], softness: 0.01 }), b: k }) }); }, "Hacé clic en la imagen y apretá Espacio."],
  frame: [(g, buffer) => {
    buffer("A", (b) => b.fract({ value: b.add({ a: b.buffer(), b: b.multiply({ a: b.frame().at("step"), b: 0.25 }) }) }));
    return paint(g, inside(g, g.combine({ x: g.mulAdd({ value: g.buffer().at("r"), scale: 1.6, offset: -0.3 }), y: 0.5 }), 0.12), SUNSET);
  }, "El buffer guarda el lugar y le suma segundos que pasaron × 0.25: tarda cuatro segundos en cruzar en cualquier máquina."],
  readPixel: [(g, buffer) => {
    buffer("A", (b) => b.texture({}, { image: "olas.jpg" }));
    const side = 14;
    return g.readPixel({ picture: g.buffer().at("picture"), at: g.multiply({ a: g.floor({ value: g.divide({ a: g.pixel(), b: side }) }), b: side }) });
  }, "Cada 14 píxeles lee uno solo: queda un mosaico."],
  readPicture: [(g) => g.readPicture({ picture: g.texture({}, { image: "olas.jpg" }).at("picture"), uv: screen(g), level: g.multiply({ a: screen(g).at("u"), b: 6 }) }, { detail: "level" }), "Cuánto más a la derecha, más difusa."],
  pictureSize: [(g) => {
    const picture = g.texture({}, { image: "olas.jpg" }).at("picture");
    return g.readPicture({ picture, uv: g.divide({ a: g.pixel(), b: g.pictureSize({ picture }) }) });
  }, "Píxel ÷ tamaño: la imagen a su medida real, sin estirarse."],
  change: [(g) => {
    const value = g.multiply({ a: g.fractalNoise({ scale: 2, octaves: 2 }), b: 12 });
    const move = g.change({ value });
    const wide = g.add({ a: g.abs({ value: move.at("across") }), b: g.abs({ value: move.at("up") }) });
    const near = g.abs({ value: g.subtract({ a: g.fract({ value }), b: 0.5 }) });
    return paint(g, g.saturate({ value: g.subtract({ a: 1.6, b: g.divide({ a: near, b: wide }) }) }), SUN);
  }, "Las curvas de nivel de un ruido: todas las líneas miden lo mismo."],

  // ---- Matemática ----
  add: [two("add", 0.45, 0.05), CURVES],
  subtract: [two("subtract", 0.45, 0.45), CURVES],
  multiply: [two("multiply", 0.85, 0.05), CURVES],
  divide: [plot((g, x) => { const b = g.mulAdd({ value: x, scale: 3, offset: 0.4 }); return { inputs: [b], out: g.divide({ a: 1, b }) }; }, 0.27, 0.05), "1 ÷ b: cuando b crece, el resultado se achica."],
  mulAdd: [plot((g, x) => { const a = wave(g, x, 12.566, 0.5, 0); return { inputs: [a], out: g.mulAdd({ value: a, scale: 0.4, offset: 0.55 }) }; }, 0.6, 0.36), "La onda, más baja y más arriba."],
  oneMinus: [one("oneMinus", 0.85, 0.07), CURVES],
  abs: [one("abs", 0.42, 0.5, (g, x) => g.sine({ value: g.multiply({ a: x, b: 12.566 }) })), CURVES],
  floor: [one("floor", 0.18, 0.05, (g, x) => g.multiply({ a: x, b: 5 })), CURVES],
  fract: [one("fract", 0.18, 0.05, (g, x) => g.multiply({ a: x, b: 5 })), CURVES],
  sine: [plot((g, x) => ({ inputs: [], out: g.sine({ value: g.multiply({ a: x, b: 12.566 }) }) }), 0.42, 0.5), "Dos vueltas: el valor va de 0 a 12.57."],
  cosine: [plot((g, x) => ({ inputs: [], out: g.cosine({ value: g.multiply({ a: x, b: 12.566 }) }) }), 0.42, 0.5), "Dos vueltas: el valor va de 0 a 12.57."],
  tangent: [one("tangent", 0.1, 0.5, (g, x) => g.mulAdd({ value: x, scale: 6.2832, offset: -3.1416 })), CURVES],
  squareRoot: [one("squareRoot", 0.85, 0.05), CURVES],
  sign: [one("sign", 0.4, 0.5, (g, x) => g.sine({ value: g.multiply({ a: x, b: 12.566 }) })), CURVES],
  ceil: [one("ceil", 0.18, 0.05, (g, x) => g.multiply({ a: x, b: 5 })), CURVES],
  logarithm: [one("logarithm", 0.2, 0.55, (g, x) => g.mulAdd({ value: x, scale: 5, offset: 0.06 })), CURVES],
  arccosine: [one("arccosine", 0.27, 0.06, (g, x) => g.mulAdd({ value: x, scale: 2, offset: -1 })), "De −1 a 1: da media vuelta, de 3.14 a 0."],
  modulo: [plot((g, x) => { const a = g.multiply({ a: x, b: 4 }); return { inputs: [a], out: g.modulo({ a, b: 1.5 }) }; }, 0.22, 0.05), "Con b en 1.5: sube y vuelve a 0 cada vez."],
  trunc: [one("trunc", 0.14, 0.5, (g, x) => g.mulAdd({ value: x, scale: 6, offset: -3 })), "Para los dos lados va hacia el 0."],
  intDivide: [plot((g, x) => { const a = g.multiply({ a: x, b: 12 }); return { inputs: [a], out: g.intDivide({ a, b: 3 }) }; }, 0.075, 0.05), "Con b en 3: sube uno cada tres."],
  remainder: [plot((g, x) => { const a = g.multiply({ a: x, b: 12 }); return { inputs: [a], out: g.remainder({ a, b: 4 }) }; }, 0.075, 0.05), "Con b en 4: 0, 1, 2, 3 y de nuevo."],
  bits: [(g) => { const cell = (axis) => g.floor({ value: g.multiply({ a: g.uv().at(axis), b: 32 }) }); return paint(g, g.compare({ a: g.bits({ a: cell("u"), b: cell("v") }), b: 0 }, { op: "equal" }), SUNSET); }, "Dónde la columna y la fila no comparten ningún uno: sale un triángulo de Sierpinski."],
  exp: [plot((g, x) => ({ inputs: [], out: g.exp({ value: g.multiply({ a: x, b: -5 }) }) }), 0.85, 0.05), "Con valores negativos se apaga suave, como un brillo."],
  power: [plot((g, x) => ({ inputs: [x], out: g.power({ a: x, b: 4 }) }), 0.85, 0.05), "Exponente 4: aplasta lo oscuro y deja lo claro."],
  min: [two("min", 0.85, 0.05), CURVES],
  max: [two("max", 0.85, 0.05), CURVES],
  smoothMin: [two("smoothMin", 0.85, 0.05, { k: 0.4 }), CURVES],
  smoothMax: [two("smoothMax", 0.85, 0.02, { k: 0.4 }), CURVES],
  saturate: [one("saturate", 0.45, 0.27, (g, x) => g.mulAdd({ value: x, scale: 2, offset: -0.5 })), CURVES],
  clamp: [plot((g, x) => { const value = wave(g, x, 12.566); return { inputs: [value], out: g.clamp({ value, low: 0.3, high: 0.7 }) }; }, 0.85, 0.05), "Entre 0.3 y 0.7."],
  step: [plot((g, x) => ({ inputs: [x], out: g.step({ edge: 0.5, value: x }) }), 0.85, 0.05), CURVES],
  smoothstep: [plot((g, x) => ({ inputs: [x], out: g.smoothstep({ low: 0.2, high: 0.8, value: x }) }), 0.85, 0.05), "Desde 0.2 hasta 0.8."],
  remap: [plot((g, x) => { const value = g.sine({ value: g.multiply({ a: x, b: 12.566 }) }); return { inputs: [value], out: g.remap({ value, from: [-1, 1], to: [0, 1] }) }; }, 0.42, 0.5), "Una onda de −1 a 1 pasa a ir de 0 a 1."],
  mix: [(g) => g.mix({ a: DUSK, b: SUNSET, t: screen(g).at("u") }), "La mezcla crece de izquierda a derecha."],

  // ---- Vectores ----
  combine: [(g) => { const at = screen(g); return g.combine({ x: at.at("u"), y: 0.35, z: at.at("v") }); }, "u en el rojo y v en el azul."],
  split: [(g) => { const at = screen(g); const parts = g.split({ value: g.texture({}, { image: "olas.jpg" }) }); const third = (n) => g.step({ edge: n / 3, value: at.at("u") }); return g.mix({ a: g.mix({ a: parts.at("x"), b: parts.at("y"), t: third(1) }), b: parts.at("z"), t: third(2) }); }, "El rojo, el verde y el azul de una imagen."],
  swizzle: [(g) => { const at = screen(g); const image = g.texture({}, { image: "olas.jpg" }); return g.mix({ a: image, b: g.swizzle({ value: image }, { pattern: "zxy" }), t: g.step({ edge: 0.5, value: at.at("u") }) }); }, "A la derecha, zxy: los colores cambian de lugar."],
  length: [(g) => paint(g, g.fract({ value: g.multiply({ a: g.length({ value: g.uv() }), b: 6 }) }), SEA), "Cuánto hay desde la esquina de abajo, en anillos."],
  distance: [(g) => paint(g, g.fract({ value: g.multiply({ a: g.distance({ b: [0.5, 0.5] }), b: 8 }) }), SEA), "La distancia al centro, en anillos."],
  dot: [(g) => { const at = g.subtract({ a: g.uv(), b: g.combine({ x: 0.5, y: 0.5 }) }); return paint(g, g.mulAdd({ value: g.dot({ a: g.normalize({ value: at }), b: [0.7, 0.7, 0] }), scale: 0.5, offset: 0.5 })); }, "Claro para el lado al que apunta el otro vector."],
  cross: [(g) => { const at = g.subtract({ a: g.uv(), b: g.combine({ x: 0.5, y: 0.5 }) }); return g.mulAdd({ value: g.normalize({ value: g.cross({ a: at, b: [0, 0, 1] }) }), scale: 0.5, offset: 0.5 }); }, "Una dirección que da la vuelta al centro, pintada."],
  normalize: [(g) => { const at = g.subtract({ a: g.uv(), b: g.combine({ x: 0.5, y: 0.5 }) }); return g.mulAdd({ value: g.normalize({ value: at }), scale: 0.5, offset: 0.5 }); }, "La dirección desde el centro, pintada: no importa qué tan lejos."],
  reflect: [(g) => {
    const parts = g.split({ value: fromCentre(g) });
    const flat = g.dot({ a: fromCentre(g), b: fromCentre(g) });
    const normal = g.normalize({ value: g.combine({ x: parts.at("x"), y: parts.at("y"), z: g.squareRoot({ value: g.subtract({ a: 0.16, b: flat }) }) }) });
    const seen = g.split({ value: g.reflect({ value: [0, 0, -1], normal }) });
    const stripes = g.mix({ a: SEA, b: SUNSET, t: g.step({ edge: 0, value: g.sine({ value: g.multiply({ a: seen.at("y"), b: 9 }) }) }) });
    return g.mix({ a: NIGHT, b: stripes, t: g.circle({ radius: 0.4 }) });
  }, "Una bola espejada: el color depende de para dónde rebota la mirada."],
  angle: [(g) => { const at = g.split({ value: fromCentre(g) }); return g.rainbow({ phase: g.mulAdd({ value: g.angle({ x: at.at("x"), y: at.at("y") }), scale: 0.15915, offset: 0.5 }) }); }, "Dividido por 6.28 da una vuelta del arcoíris."],

  // ---- Lógica ----
  if: [(g) => g.if({ if: g.compare({ a: g.uv().at("u"), b: g.mulAdd({ value: g.time().at("sine"), scale: 0.4, offset: 0.5 }) }), a: g.multiply({ a: g.rainbow({ phase: g.fractalNoise({ scale: 3 }) }), b: 0.9 }), b: paint(g, g.checker({}), SEA, [0.043, 0.184, 0.4]) }), "De un lado del corte solo se calcula el ruido; del otro, solo el damero."],
  compare: [plot((g, x) => { const a = wave(g, x, 12.566); return { inputs: [a], out: g.compare({ a, b: 0.5 }, { op: "greater" }) }; }, 0.85, 0.05), "Es mayor que 0.5: 1 cuando la onda está arriba de la mitad."],
  and: [(g) => paint(g, g.and({ a: inside(g, [0.38, 0.5]), b: inside(g, [0.62, 0.5]) }), SUN, DUSK), "En los dos círculos a la vez."],
  or: [(g) => paint(g, g.or({ a: inside(g, [0.38, 0.5]), b: inside(g, [0.62, 0.5]) }), SUN, DUSK), "En cualquiera de los dos círculos."],
  not: [(g) => paint(g, g.not({ a: inside(g, [0.5, 0.5], 0.3) }), SUN, DUSK), "Todo menos el círculo."],
  pick: [(g) => g.pick({ index: g.floor({ value: g.multiply({ a: screen(g).at("u"), b: 3 }) }), v0: SEA, v1: SUN, v2: SUNSET }), "El tercio de la imagen dice cuál."],
  list: [(g) => bars(g, g.list({ fill: 0.6 })), "Ocho números, todos 0.6."],
  listRead: [(g) => bars(g, g.listWrite({ list: g.listWrite({ list: g.list({ fill: 0.3 }), at: 2, value: 0.9 }), at: 5, value: 0.6 })), "Cada columna lee el número de su lugar."],
  listWrite: [(g) => bars(g, g.listWrite({ list: g.list({ fill: 0.3 }), at: g.modulo({ a: g.time(), b: 8 }), value: 0.9 })), "El lugar va cambiando con el tiempo."],

  // ---- Coordenadas ----
  tiling: [(g) => paint(g, g.circle({ uv: g.fract({ value: g.tiling({ tiling: [4, 4] }) }), radius: 0.32, softness: 0.03 }), SUNSET), "4 × 4, con Parte decimal: el círculo se repite."],
  panner: [(g) => board(g, g.panner({ speed: [0.12, 0] }))],
  rotator: [(g) => board(g, g.rotator({ turns: g.time().at("slow") })), "Con el tiempo lento en las vueltas."],
  polar: [(g) => { const p = g.polar({ angular: 8 }); return paint(g, g.multiply({ a: g.fract({ value: p.at("angle") }), b: g.smoothstep({ low: 1.1, high: 0.2, value: p.at("radius") }) })); }, "El ángulo por 8, con Parte decimal: ocho rayos."],
  twirl: [(g) => grid(g, g.twirl({ strength: 3 }))],
  radialShear: [(g) => grid(g, g.radialShear({ strength: 2 }))],
  spherize: [(g) => grid(g, g.spherize({ strength: 4 }))],

  // ---- Ruido ----
  fractalNoise: [(g) => paint(g, g.smoothstep({ low: 0.2, high: 0.8, value: g.fractalNoise({ scale: 3, distortion: 0.8, phase: g.time().at("slow") }) }), LIGHT), "Con distorsión 0.8, y el tiempo lento en la fase."],
  whiteNoise: [(g) => paint(g, g.whiteNoise({ scale: 14 }), SEA), "Escala 14, para ver las celdas."],
  voronoi: [(g) => { const v = g.voronoi({ scale: 5, phase: g.time().at("time") }); return g.multiply({ a: g.rainbow({ phase: v.at("cell") }), b: g.smoothstep({ low: 0, high: 0.08, value: v.at("edge") }) }); }, "«celda» le da el color a cada una; «borde», el plomo."],

  // ---- Formas ----
  circle: [(g) => paint(g, g.circle({ softness: 0.01 }))],
  rectangle: [(g) => paint(g, g.rectangle({ softness: 0.01 }), SUNSET)],
  ring: [(g) => paint(g, g.ring({ softness: 0.01 }), SEA)],
  polygon: [(g) => paint(g, g.polygon({ softness: 0.01 }), SUNSET)],
  checker: [(g) => paint(g, g.checker({}), SEA, [0.043, 0.184, 0.4])],

  // ---- Color ----
  blend: [(g) => g.blend({ a: g.texture({}, { image: "olas.jpg" }), b: paint(g, g.circle({ radius: 0.36 }), SEA, [1, 1, 1]) }), "Multiplicar, con un círculo celeste arriba."],
  desaturate: [(g) => { const image = g.texture({}, { image: "olas.jpg" }); return g.desaturate({ color: image, amount: g.step({ edge: 0.5, value: screen(g).at("u") }) }); }, "La mitad derecha, en gris."],
  luminance: [(g) => paint(g, g.luminance({ color: g.texture({}, { image: "olas.jpg" }) }), SUN, NIGHT), "El brillo de una imagen, pintado con dos colores."],
  rainbow: [(g) => g.rainbow({ phase: g.add({ a: screen(g).at("u"), b: g.time().at("slow") }) })],

  // ---- Grupos y estructuras ----
  record: [(g, _, more) => { const kind = ball(more); return drawn(g, kind, g.record({ x: 0.5, size: 0.25, tint: SUNSET }, { record: kind }).at("record")); }, "Una bolita: lugar, tamaño y color por un solo cable."],
  recordRead: [(g, _, more) => { const kind = ball(more); return drawn(g, kind, g.record({ x: g.mulAdd({ value: g.time().at("sine"), scale: 0.4, offset: 0.5 }), size: 0.15, tint: SUN }, { record: kind }).at("record")); }, "Los tres valores salen de la estructura y dibujan el círculo."],
  recordWrite: [(g, _, more) => {
    const kind = ball(more);
    const first = g.record({ x: 0.3, size: 0.2, tint: SUNSET }, { record: kind }).at("record");
    const second = g.recordWrite({ record: first, x: 0.7, tint: SEA }, { record: kind, keys: "x tint" }).at("record");
    return drawn(g, kind, second, drawn(g, kind, first));
  }, "La segunda es la primera con otro lugar y otro color. El tamaño queda."],
  group: [(g, _, more) => {
    const one = more.group(GLOW, glow);
    const at = (x, y, tint) => g.group({ at: [x, y], tint }, { group: one }).at("light");
    return g.add({ a: g.add({ a: at(0.2, 0.4, SUNSET), b: at(0.55, 0.65, SEA) }), b: at(0.85, 0.35, SUN) });
  }, "Un solo grupo, «Brillo», usado tres veces con otro lugar y otro color."],
  entry: [(g, _, more) => {
    const all = more.group({ name: "Ronda", repeat: true, inputs: [{ key: "count", name: "cuántas", width: 1, value: [7] }], outputs: [{ key: "light", name: "luz", width: 3, join: "add" }] }, (h, entry) => {
      const turn = h.divide({ a: entry.at("#index"), b: entry.at("count") });
      const angle = h.multiply({ a: h.add({ a: turn, b: h.time().at("slow") }), b: 6.2832 });
      const at = h.combine({ x: h.mulAdd({ value: h.cosine({ value: angle }), scale: 0.32, offset: 0.5 }), y: h.mulAdd({ value: h.sine({ value: angle }), scale: 0.32, offset: 0.5 }) });
      return { light: h.multiply({ a: h.rainbow({ phase: turn }), b: h.exp({ value: h.multiply({ a: h.distance({ b: at }), b: -16 }) }) }) };
    });
    return g.group({ "#times": 7, count: 7 }, { group: all }).at("light");
  }, "Adentro de un grupo que se repite siete veces: por «vuelta» sale por cuál va."],
  exit: [(g, _, more) => {
    const all = more.group({ name: "Capas", repeat: true, inputs: [{ key: "value", name: "valor", width: 1, value: [0] }], outputs: [{ key: "value", name: "valor", width: 1, join: "carry" }] }, (h, entry) => {
      const size = h.exp({ value: h.multiply({ a: entry.at("#index"), b: 0.7 }) });
      return { value: h.add({ a: entry.at("value"), b: h.divide({ a: h.fractalNoise({ scale: h.multiply({ a: size, b: 2 }), octaves: 1 }), b: h.multiply({ a: size, b: 2 }) }) }) };
    });
    return paint(g, g.group({ "#times": 5 }, { group: all }).at("value"), LIGHT);
  }, "Cinco vueltas: «valor» pasa de una a la que sigue, y cada una le suma un ruido más fino."],

  // ---- Código ----
  code: [(g) => g.code(), "El código con el que empieza cada nodo nuevo."],

  // ---- Salida ----
  output: [(g) => g.mix({ a: SEA, b: SUNSET, t: g.fractalNoise({ scale: 2, phase: g.time().at("slow") }) })],
};

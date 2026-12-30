// Loads the engine straight out of diffy.html, so the tests always run the code that ships.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';

// Browsers hash and run the script as parsed, after every CRLF or lone CR has become LF.
export const html = readFileSync(new URL('../diffy.html', import.meta.url), 'utf8').replace(/\r\n?/g, '\n');
export const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
export const cspHash = /script-src 'sha256-([^']+)'/.exec(html)[1];
export const scriptHash = createHash('sha256').update(script, 'utf8').digest('base64');

// The engine is the first of the script's two parts and touches no DOM, so it runs in Node as it is.
const start = script.indexOf('const Engine = (() => {');
const ui = script.indexOf('DIFFY UI');
if (start < 0 || ui < 0) throw new Error('diffy.html: the engine was not found');
const engine = script.slice(start, script.lastIndexOf('/*', ui)) + '\nreturn Engine;';
export const Engine = new Function(engine)();
// Another engine made from the same code, sharing nothing with Engine: what an engine keeps from one call to the next
// (the reading of the text it counted last) stays its own. edit: a change to that code first, for a test that needs an
// engine to do something the long way round.
export const newEngine = (edit = code => code) => new Function(edit(engine))();

// The Word and LibreOffice readers are in the script's second part and ask the browser for an XML reader. A small one
// stands in for it here: elements, attributes, namespaces and text, which is all the readers use. (A LibreOffice file
// keeps the words of a paragraph beside its elements, so the text is there as the browser has it: nodes of type 3.)
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unent = s => s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
class El {
  constructor(qname, attrs, parent) {
    this.attrs = attrs; this.parent = parent; this.kids = [];
    this.ns = Object.create(parent ? parent.ns : null);
    for (const [q, v] of attrs) { if (q === 'xmlns') this.ns[''] = v; else if (q.startsWith('xmlns:')) this.ns[q.slice(6)] = v; }
    const i = qname.indexOf(':');
    this.localName = i < 0 ? qname : qname.slice(i + 1);
    this.namespaceURI = this.ns[i < 0 ? '' : qname.slice(0, i)] || null;
  }
  get nodeType() { return 1; }
  get children() { return this._c || (this._c = this.kids.filter(k => typeof k !== 'string')); }
  get childNodes() { return this.kids.map(k => typeof k === 'string' ? { nodeType: 3, nodeValue: k } : k); }
  get textContent() { return this.kids.map(k => typeof k === 'string' ? k : k.textContent).join(''); }
  getAttribute(q) { return this.attrs.has(q) ? this.attrs.get(q) : null; }
  getAttributeNS(ns, local) {
    for (const [q, v] of this.attrs) { const i = q.indexOf(':'); if (i > 0 && q.slice(i + 1) === local && (this.ns[q.slice(0, i)] || null) === ns) return v; }
    return null;
  }
}
function parseXml(xml) {
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s\/>]+)((?:\s+[^\s=\/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m, cur = null, root = null;
  while ((m = re.exec(xml))) {
    if (m[1] !== undefined) { if (cur) cur.kids.push(m[1]); }
    else if (m[2] !== undefined) { cur = cur.parent; }
    else if (m[3] !== undefined) {
      const attrs = new Map(), ar = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; let a;
      while ((a = ar.exec(m[4]))) attrs.set(a[1], unent(a[2] ?? a[3]));
      const el = new El(m[3], attrs, cur);
      if (cur) cur.kids.push(el); else root = el;
      if (!m[5]) cur = el;
    } else if (m[6] !== undefined && cur) cur.kids.push(unent(m[6]));
  }
  if (cur) throw new Error('an element is never closed');
  return root;
}
class DOMParser {
  parseFromString(xml) {
    let root = null; try { root = parseXml(xml); } catch (e) { root = null; }
    return { documentElement: root, getElementsByTagName: n => (n === 'parsererror' && !root ? [1] : []) };
  }
}
const files = script.indexOf('/* ---------- files ---------- */'), filesEnd = script.indexOf('async function loadFile(');
if (files < 0 || filesEnd < 0) throw new Error('diffy.html: the file reader was not found');
export const filesPart = script.slice(files, filesEnd); // every file reader. It uses nothing from the rest of the script
const Files = new Function('DOMParser', filesPart + '\nreturn { readFile };')(DOMParser);
// what the app makes of a file that is opened or dropped, from its name and its bytes: { text, enc }, and for a PDF warnings
export const openFile = (name, bytes, current) => Files.readFile({ name, size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) }, current);
export const readFile = async (name, bytes) => (await openFile(name, bytes)).text;
// Minimal Word or LibreOffice archive, stored or deflated. The reader doesn't need checksums.
export function zip(parts, compressed = false) {
  const enc = new TextEncoder(), body = [], dir = [];
  const u16 = n => [n & 255, n >> 8 & 255], u32 = n => [n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24];
  let at = 0;
  for (const [name, text] of Object.entries(parts)) {
    const n = enc.encode(name), raw = enc.encode(text), d = compressed ? deflateRawSync(raw) : raw;
    const head = [...u16(20), ...u16(0), ...u16(compressed ? 8 : 0), ...u16(0), ...u16(0), ...u32(0), ...u32(d.length), ...u32(raw.length), ...u16(n.length), ...u16(0)];
    body.push(Uint8Array.from([0x50, 0x4B, 3, 4, ...head]), n, d);
    dir.push(Uint8Array.from([0x50, 0x4B, 1, 2, ...u16(20), ...head, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(at)]), n);
    at += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0), count = dir.length / 2;
  const all = body.concat(dir, [Uint8Array.from([0x50, 0x4B, 5, 6, ...u16(0), ...u16(0), ...u16(count), ...u16(count), ...u32(size), ...u32(at), ...u16(0)])]);
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

// the two example texts behind "Try an example"
const literal = name => new Function('return ' + new RegExp('const ' + name + " = ('(?:[^'\\\\]|\\\\.)*');").exec(script)[1])();
export const EX_A = literal('EX_A'), EX_B = literal('EX_B');

// a small seeded random source: failures can be replayed
export function random(seed) {
  const next = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  next.pick = list => list[Math.floor(next() * list.length)];
  return next;
}

// How decisions carry from one comparison to the next (the texts edited, Undo, Clear decisions), and how Diffy starts
// over (another text in a box, the whole text of a box typed over or deleted, a comparison setting switched, Swap) with a
// message whose Undo puts everything back: the interface's own functions for it, cut out of the script by name and run
// on the real engine, with the page left out. They are cut when decisions() is first called, and a name the script
// doesn't have is left out, so this module also loads with an older diffy.html (and the tests of what that one lacks
// fail there).
// The button "Try an example" (loadExample) and the line beside Compare (updateLive, as liveLine: what it shows is in
// live.innerHTML) are cut out with them, and so is what a box does with an edit once it is made (boxInput, the page's
// own input listener: its textChanged only counts the edit here, and leaves the comparing to the test).
const DECISION_PARTS = ['pl', 'boxOf', 'DEF', 'engineOpts', 'sameOpts', 'withDecisions', 'snapshot', 'yourDec', 'historyNote', 'startOver', 'setTexts', 'typedOver', 'boxBefore', 'untouched', 'incoming', 'setBox', 'edited', 'noteOf', 'freshEdits', 'sure', 'noteEdit', 'boxEdit', 'boxInput', 'swapTexts', 'putState', 'lostText', 'replaced', 'onSetting', 'remap', 'ensureModel', 'TIER_CATS', 'presetHidden', 'computeVis', 'pendingTwins', 'nextTwin', 'dropToast', 'reviewDone', 'nextOpen', 'act', 'moveOn', 'bulk', 'clearDecisions', 'decide', 'offerTwins', 'followGroup', 'undoToast', 'undo', 'redo', 'EX_A', 'EX_B', 'loadExample', 'LIVE_MAX', 'inPart', 'unseen', 'pct', 'visible'];
const CALLED = ['ensureModel', 'presetHidden', 'computeVis', 'pendingTwins', 'nextTwin', 'act', 'bulk', 'decide', 'undo', 'redo', 'clearDecisions', 'setTexts', 'typedOver', 'boxEdit', 'boxInput', 'noteEdit', 'swapTexts', 'onSetting', 'loadExample', 'liveLine'];
function cutOut(name) {
  const m = new RegExp('^(?:function ' + name + '\\b|const ' + name + ' = )', 'm').exec(script);
  if (!m) return '';
  if (script.startsWith('const', m.index)) return script.slice(m.index, script.indexOf(';\n', m.index) + 1); // TIER_CATS spans several lines
  // from the brace after the parameters to the one that closes the function, past strings and comments
  for (let j = script.indexOf(') {', m.index) + 2, depth = 0, q = null; j < script.length; j++) {
    const c = script[j];
    if (q) { if (c === '\\') j++; else if (c === q) q = null; continue; }
    if (c === '/' && script[j + 1] === '/') { j = script.indexOf('\n', j); continue; }
    if (c === '/' && script[j + 1] === '*') { j = script.indexOf('*/', j) + 1; continue; }
    if (c === "'" || c === '"' || c === '`') q = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return script.slice(m.index, j + 1);
  }
  throw new Error('diffy.html: the end of ' + name + ' was not found');
}
let make = null;
// A fresh set of decisions: S holds the settings (the app's own defaults to begin with), set(a, b) puts texts in the
// boxes as typing would, every message Diffy shows is collected in toasts and the ones still on screen in onScreen (as
// the page has them: a message goes when another of its kind comes, or when Diffy takes it away, and three at most
// stay), and pressUndo() presses the Undo button still on screen.
export function decisions() {
  make ??= new Function('E', 'env', 'const { st, S, ta, tb } = env, noop = () => {}, afterDecide = noop, hideCard = noop, updateCounts = noop, updateLive = noop, save = noop, $ = () => env.live, textChanged = () => { st.version++; };\n' +
    'const select = id => { st.cur = id; }, openFinal = noop, window = { confirm: () => true };\n' +
    // The real dropToast checks the key, the condition that ends a message and the presence of a button.
    'const $$ = () => env.onScreen.map(t => ({ dataset: t, querySelector: () => t.action, remove: () => env.onScreen.splice(env.onScreen.indexOf(t), 1) }));\n' +
    'const toast = (m, o = {}) => { const key = o.key || (o.error ? "error" : o.action ? "action" : "info"); dropToast(key);\n' +
    '  env.onScreen.push({ m, key, ...o.until ? { until: o.until } : {}, ...o.action ? { action: o.action, run: o.run } : {}, undo: o.action === "Undo" ? o.run : null }); if (env.onScreen.length > 3) env.onScreen.shift();\n' +
    '  env.toasts.push(m); };\n' + DECISION_PARTS.map(cutOut).join('\n') + '\n' + cutOut('updateLive').replace(/^function updateLive\b/, 'function liveLine') +
    '\nObject.assign(S, JSON.parse(JSON.stringify(DEF)));\nreturn { untouched: typeof untouched === "object" ? untouched : undefined, ' + CALLED.map(n => n + ': typeof ' + n + ' === "function" ? ' + n + ' : undefined').join(', ') + ' };');
  const env = {
    st: { version: 1, M: null, dec: new Map(), undo: [], redo: [], cur: -1, listLimit: 400, screen: 'compose', pendNew: true, lastDoc: 'inline', names: { a: '', b: '' }, loaded: { a: '', b: '' }, warnings: { a: [], b: [] } },
    S: {}, ta: { value: '' }, tb: { value: '' }, live: { innerHTML: '' }, toasts: [], onScreen: [],
  };
  // set(a, b): the boxes typed into, each box that changes as one edit, which the page notes as it is typed (noteEdit)
  const parts = make(Engine, env);
  return Object.assign(parts, env, {
    set(a, b) { for (const [side, box, v] of [['a', env.ta, a], ['b', env.tb, b]]) if (box.value !== v) { box.value = v; if (parts.noteEdit) parts.noteEdit(side, v); } env.st.version++; },
    pressUndo() { env.onScreen.find(t => t.undo).undo(); },
  });
}

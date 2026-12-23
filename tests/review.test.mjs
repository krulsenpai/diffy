// Run the page's own event handlers and renderers on small stand-ins for the controls.
// The tests can finish reads and timers in a chosen order, without a browser or a clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine, html, script, random } from './diffy.mjs';

const ui = script.slice(script.indexOf("'use strict';", script.indexOf('DIFFY UI')), script.indexOf('/* ---------- boot'));
const start = new Function('Engine', 'document', 'window', 'navigator', 'history', 'setTimeout', 'clearTimeout',
  'const location = {}, localStorage = {}, Element = window.Element = class {}, innerHeight = 720, innerWidth = 1280, matchMedia = q => ({ matches: window.narrow === "window" ? q === "(max-width:1100px)" : window.narrow && q.includes("max-width"), addEventListener() {} }), requestAnimationFrame = fn => { window.frames.push(fn); }, getComputedStyle = el => ({ position: "sticky", ...el.computed }), getSelection = () => window.getSelection();\n' +
  ui + '\nwire(); return { st, S, setTexts, compareNow, showCompose, finalText, decide, undo, redo, loadFile, loadTwo, setView, setPreset, onSetting, select, showCard, bulk };');
function page() {
  const timers = new Set(), nodes = new Map();
  function element() {
    const listeners = {}, classes = new Set();
    return {
      value: '', dataset: {}, style: {}, children: [], hidden: true, isConnected: true, tagName: 'DIV',
      classList: { contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c), toggle(c, on) { if (on) classes.add(c); else classes.delete(c); } },
      addEventListener(name, fn) { (listeners[name] ??= []).push(fn); },
      fire(name, event = {}) { for (const fn of listeners[name] || []) fn({ target: this, preventDefault() {}, ...event }); },
      appendChild(el) { el.remove = () => { this.children = this.children.filter(x => x !== el); }; this.children.push(el); },
      get firstChild() { return this.children[0]; },
      querySelector(s) { return s === 'button' ? this.children[1] : null; },
      querySelectorAll(s) { return s === '.toast' ? this.children : []; },
      contains() { return false; }, setAttribute() {}, click() { this.fire('click'); }, focus() { document.activeElement = this; },
      closest() { return null; }, scrollIntoView() {}, getClientRects() { return [{ top: 20, bottom: 40 }]; },
      getBoundingClientRect() { return { top: 0, bottom: 500 }; }, matches() { return false; },
    };
  }
  const get = s => { if (!nodes.has(s)) nodes.set(s, element()); return nodes.get(s); };
  const document = Object.assign(element(), { body: element(), createElement: element, querySelector: get, elementFromPoint: () => null });
  document.activeElement = document.body;
  get('#cardA').dataset.side = 'a'; get('#cardB').dataset.side = 'b';
  const window = element(), navigator = { clipboard: {} };
  window.confirm = () => true; window.frames = []; // (what waits for the next frame: run by frame(), and only there)
  const app = start(Engine, document, window, navigator, { pushState() {} }, (fn, ms) => {
    const job = { fn, ms }; timers.add(job); return job;
  }, job => timers.delete(job));
  const tick = ms => { for (const t of [...timers]) if (t.ms === ms && timers.delete(t)) t.fn(); };
  const frame = () => { for (const fn of window.frames.splice(0)) fn(); };
  return { ...app, get, document, window, navigator, tick, frame };
}
const notes = p => p.get('#toasts').children.map(t => t.firstChild.textContent);
const tool = act => ({ target: { closest: () => ({ dataset: { act } }) } });
const original = 'The fee is $10. The deposit is $50.';
const fee = 'The fee is $12. The deposit is $50.';
const deposit = 'The fee is $10. The deposit is $500.';
function review(b = fee) {
  const p = page();
  p.setTexts({ a: original, b }, {}, '');
  p.compareNow();
  return p;
}
function delayed(name = 'draft.txt') {
  let finish;
  const bytes = new Promise(resolve => { finish = resolve; });
  return { name, lastModified: 1, arrayBuffer: () => bytes, send: text => finish(new TextEncoder().encode(text).buffer) };
}
function checkDeposit(p) {
  if (p.st.screen === 'compose') p.compareNow();
  p.tick(30);
  assert.equal(p.st.screen, 'results');
  assert.equal(p.st.dec.size, 0);
  assert.equal(p.st.vis.length, 1);
  assert.match(p.get('#clist').innerHTML, /500/);
  assert.match(p.get('#topMid').innerHTML, /draft.txt/);
  assert.equal(p.finalText(), deposit);
}

test('a late file replaces the entire review even when a deposit reuses the fee’s change number', async () => {
  for (const before of [fee, fee.replace('$50', '$80')]) {
    const p = review(before), f = delayed();
    p.decide([p.st.vis[0]], 'rej');
    p.showCompose();
    const loading = p.loadFile('b', f);
    p.compareNow();
    f.send(deposit); await loading;
    checkDeposit(p);
    p.decide([p.st.vis[0]], 'rej'); assert.equal(p.finalText(), original);
    p.undo(); assert.equal(p.finalText(), deposit);
    p.undo(); assert.equal(p.finalText(), before.replace('$12', '$10'));
    assert.equal(p.st.dec.size, 1);
    p.redo(); checkDeposit(p);
  }
});

test('a blank file, an open dialog or a deferred comparison cannot leave old review controls active', async () => {
  for (const kind of ['empty', 'dialog', 'large']) {
    const p = review(), f = delayed(), text = kind === 'empty' ? ' ' : deposit + (kind === 'large' ? ' '.repeat(251000) : '');
    const load = p.loadFile('b', f);
    if (kind === 'dialog') p.st.modal = p.get('dialog');
    f.send(text); await load;
    assert.ok(p.get('#results').hidden || p.st.M.B.text === text && p.get('#clist').innerHTML.includes('500'), kind);
    p.st.modal = null;
    if (kind !== 'empty') {
      if (p.st.screen === 'compose') p.compareNow();
      p.tick(30); assert.equal(p.finalText(), text);
    }
    p.undo(); p.compareNow(); assert.equal(p.finalText(), fee);
  }
});

test('a newer read, edit, Swap or Undo wins over a slower file for that box', async () => {
  for (const later of ['file', 'type', 'swap', 'undo', 'example']) {
    const p = review(), first = delayed('old.txt'), second = delayed();
    p.showCompose();
    p.setTexts({ b: 'Another draft.' }, {}, 'Replaced.');
    const load = p.loadFile('b', first);
    if (later === 'file') { const next = p.loadFile('b', second); second.send(deposit); await next; }
    if (later === 'type') { const b = p.get('#tb'); b.fire('beforeinput'); b.value += ' Edited.'; b.fire('input'); }
    if (later === 'swap') p.get('#swapBtn').fire('click');
    if (later === 'undo') p.undo();
    if (later === 'example') p.get('#exampleBtn').fire('click');
    const expected = p.get('#tb').value;
    first.send('Obsolete.'); await load;
    assert.equal(p.get('#tb').value, expected, later);
    p.compareNow(); assert.equal(p.finalText(), expected);
  }
});

test('separate file choices can finish in either order, but a superseded two-file drop never applies half a pair', async () => {
  const p = page(), a = delayed('first.txt'), b = delayed();
  const x = p.loadFile('a', a), y = p.loadFile('b', b);
  b.send(deposit); await y; a.send(original); await x; checkDeposit(p);
  const c = delayed(), d = delayed();
  const pair = p.loadTwo([c, d]);
  c.send('Old original.');
  p.setTexts({ b: fee }, {}, 'Replaced.');
  d.send('Old revision.'); await pair;
  assert.equal(p.get('#ta').value, original);
  assert.equal(p.get('#tb').value, fee);
});

test('both independent reads finishing together still explain cleared decisions and offer only the latest Undo', async () => {
  for (const first of ['a', 'b']) {
    const p = review(), a = delayed('A.txt'), b = delayed('B.txt');
    p.decide([p.st.vis[0]], 'rej'); p.showCompose();
    const loads = [p.loadFile('a', a), p.loadFile('b', b)];
    p.compareNow();
    const send = { a: () => a.send('The deposit is $50.'), b: () => b.send('The deposit is $500.') };
    send[first](); send[first === 'a' ? 'b' : 'a']();
    await Promise.all(loads);
    assert.equal(p.finalText(), 'The deposit is $500.');
    assert.match(notes(p).join(' '), /1 decision.*cleared/);
    const actions = p.get('#toasts').children.filter(t => t.children[1]?.textContent === 'Undo');
    assert.equal(actions.length, 1);
    actions[0].children[1].click(); assert.equal(p.finalText(), first === 'a' ? fee : 'The deposit is $500.');
    const again = p.get('#toasts').children.filter(t => t.children[1]?.textContent === 'Undo');
    assert.equal(again.length, 1); again[0].children[1].click();
    assert.equal(p.finalText(), original); assert.equal(p.st.dec.size, 1);
    assert.doesNotMatch(notes(p).join(' '), /decision.*cleared/);
  }
});

test('a delayed file chooser or clipboard result respects edits made since opening it', async () => {
  for (const operation of ['open', 'paste']) for (const edited of [false, true]) {
    const p = review(), f = delayed();
    p.showCompose();
    let paste;
    p.navigator.clipboard.readText = () => new Promise(resolve => { paste = resolve; });
    p.get('#cardB').fire('click', tool(operation));
    if (edited) p.setTexts({ b: 'A later draft.' }, {}, '');
    p.compareNow();
    if (operation === 'open') {
      const input = p.get('#fileIn');
      input.files = [f]; input.fire('change'); f.send(deposit);
    } else paste(deposit);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(p.get('#tb').value, edited ? 'A later draft.' : deposit);
    assert.equal(p.finalText(), p.get('#tb').value);
    if (!edited) assert.match(p.get('#clist').innerHTML, /500/);
  }
});

test('a deferred Compare does not reopen after a later edit or inside a dialog', () => {
  for (const edit of [true, false]) {
    const p = page();
    p.setTexts({ a: original, b: fee + ' '.repeat(251000) }, {}, '');
    p.compareNow();
    if (edit) p.setTexts({ b: '' }, {}, 'Cleared.'); else p.st.modal = p.get('dialog');
    p.tick(30);
    assert.equal(p.st.screen, 'compose');
  }
});

const five = 'The fee is $12. The deposit is $80. We send the letter on Friday. We paint the door green. The notice lasts 90 days.';
function changes() {
  const p = page();
  p.setTexts({ a: original + ' We send the letter on Monday. We paint the door blue. The notice lasts 30 days.', b: five }, {}, '');
  p.compareNow(); assert.equal(p.st.vis.length, 5);
  return p;
}
const key = (p, key, extra = {}) => p.document.fire('keydown', { target: p.document.activeElement, key, ...extra });

test('the focused review item and its buttons give shortcuts their target, then J and K move it', () => {
  const p = changes(), list = p.get('#clist');
  p.decide([p.st.vis[0]], 'acc'); p.decide([p.st.vis[2]], 'rej');
  key(p, 'j');
  const item = p.get('deposit');
  item.dataset.h = String(p.st.vis[1]);
  item.closest = s => s === '.ci' ? item : null;
  item.matches = () => true;
  item.focus(); list.fire('focusin', { target: item });
  assert.equal(p.st.cur, p.st.vis[1]);
  key(p, 'r');
  assert.equal(p.finalText(), five.replace('$80', '$50').replace('Friday', 'Monday'));
  assert.equal(p.st.cur, p.st.vis[3]);
  key(p, 'k'); key(p, 'u');
  assert.equal(p.finalText(), five.replace('$80', '$50'));
  const button = p.get('reject');
  button.dataset.act = 'rej';
  button.closest = s => s === '.ci' ? item : s === '[data-act]' ? button : null;
  list.fire('click', { target: button });
  assert.equal(p.st.cur, p.st.vis[1]);
  assert.equal(p.finalText(), five);
});

test('a hover card advertises shortcuts only when it is their target', () => {
  for (const selected of [false, true]) {
    const p = changes(), card = p.get('#hcard');
    if (selected) key(p, 'j');
    p.showCard(p.st.vis[2], p.get('mark'), false);
    assert.equal(card.classList.contains('nokeys'), selected);
    key(p, 'r');
    assert.equal(p.finalText(), selected ? five.replace('$12', '$10') : five.replace('Friday', 'Monday'));
    assert.equal(card.hidden, true);
  }
});

test('closing a hidden change retires its shortcuts and an empty list cannot finish a review', () => {
  for (const close of [false, true]) {
    const p = review(original.replace('fee', 'cost'));
    p.setPreset('meaning'); assert.equal(p.st.vis.length, 0);
    const id = p.st.M.order[0];
    p.select(id); p.showCard(id, p.get('mark'), true);
    if (close) key(p, 'Escape');
    key(p, 'r');
    assert.equal(p.finalText(), close ? p.get('#tb').value : original);
    assert.ok(!notes(p).some(m => m.includes('Every shown')));
    p.setView('final');
    assert.doesNotMatch(p.get('#finalInfo').textContent, /All 1 change/);
  }
});

function movedTime() {
  const p = page(), a = 'In Chicago we held a meeting at 4 on Friday.', b = 'Local residents invited visitors to a concert. The concert was a success. It lasted all evening.', c = 'Everyone enjoyed the summer.';
  p.setTexts({ a: [a, b, c].join('\n\n'), b: [b, a.replace('4', '5'), c].join('\n\n') }, {}, '');
  p.compareNow(); p.setPreset('meaning');
  const move = p.st.M.order.find(id => p.st.M.hunks[id].kind === 'move');
  assert.ok(move != null && !p.st.visSet.has(move));
  assert.equal(p.st.vis.length, 1);
  return { p, move, time: p.st.vis[0] };
}

test('G on a filtered move cannot leave it as the target of the next shortcut', () => {
  const { p, move } = movedTime(), doc = p.get('#doc'), before = p.finalText();
  const tags = [p.get('from'), p.get('to')];
  assert.equal((doc.innerHTML.match(/class="mvtag"/g) || []).length, 2);
  doc.querySelectorAll = s => s.startsWith('.mvtag') ? tags : [];
  p.select(move); p.showCard(move, p.get('mark'), true);
  key(p, 'g'); assert.equal(p.get('#hcard').hidden, true);
  key(p, 'r');
  assert.equal(p.st.dec.size, 0); assert.equal(p.finalText(), before);
  assert.match(notes(p).join(' '), /again to reject/);
});

test('first-press instructions expire on action, navigation, filtering, changing view and leaving the review', () => {
  for (const letter of ['a', 'r', 'u']) for (const next of [letter, 'j', 'm', '3', 'e']) {
    const p = changes();
    key(p, letter);
    assert.ok(notes(p).some(m => m.includes('again to')));
    assert.equal(p.st.dec.size, 0);
    key(p, next);
    assert.ok(!notes(p).some(m => m.includes('again to')), letter + next);
    if (letter === 'r' && letter === next) assert.equal(p.finalText(), five.replace('$12', '$10'));
  }
});

test('Edit takes the finished-review action away but leaves working Undo available', () => {
  const p = review();
  key(p, 'j'); key(p, 'r');
  assert.ok(notes(p).some(m => m.includes('Every shown')));
  key(p, 'e');
  assert.ok(!notes(p).some(m => m.includes('Every shown')));
  p.compareNow(); p.bulk('acc'); p.showCompose();
  const undo = p.get('#toasts').children.find(t => t.children[1]?.textContent === 'Undo');
  assert.ok(undo);
  undo.children[1].click();
  assert.equal(p.finalText(), original);
});

const pending = (p, choice) => p.get('#pendSeg').fire('click', { target: { closest: () => ({ dataset: { pend: choice } }) } });

test('copying Inline keeps the chosen number inside a paragraph moved the opposite way', () => {
  for (const useOld of [true, false]) {
    const { p, move, time } = movedTime(), doc = p.get('#doc');
    p.setView('final'); pending(p, useOld ? 'old' : 'new'); p.setView('inline');
    p.bulk(useOld ? 'acc' : 'rej');
    const expected = useOld ? '5' : '4';
    assert.ok(p.finalText().includes('at ' + expected + ' on Friday'));
    // The copied paragraph and the number inside it have different change IDs.
    const where = { dataset: { h: String(move) } }, when = { dataset: { h: String(time) } };
    const pieces = ['4', '5'].map((text, i) => ({
      text, kind: i ? 'i' : 'd', closest: () => when, classList: { contains: c => c === (i ? 'i' : 'd') },
      remove() { this.text = ''; },
    }));
    const find = s => pieces.filter(x => s.split(/, */).includes('.' + x.kind));
    where.querySelectorAll = when.querySelectorAll = find;
    const box = {
      appendChild() {}, querySelectorAll: s => s === '[data-h]' ? [where, when] : find(s),
      get textContent() { return 'at ' + pieces.map(x => x.text).join('') + ' on Friday'; },
    };
    p.document.createElement = () => box;
    doc.nodeType = 1;
    p.window.getSelection = () => ({ rangeCount: 1, getRangeAt: () => ({ commonAncestorContainer: doc, cloneContents() {} }) });
    let copied;
    doc.fire('copy', { clipboardData: { setData(type, text) { copied = text; } } });
    assert.equal(copied, 'at ' + expected + ' on Friday');
  }
});

test('filtered Inline uses the Final choice for hidden words, additions and removals, without deciding them', () => {
  for (const [old, revised] of [['a blue door', 'a green door'], ['a door', 'a green door'], ['a blue door', 'a door']]) {
    const p = page(), a = 'The fee is $10. We need ' + old + '.', b = 'The fee is $12. We need ' + revised + '.';
    p.setTexts({ a, b }, {}, '');
    p.compareNow(); p.setPreset('meaning'); p.bulk('rej');
    assert.equal(p.st.vis.length, 1);
    assert.match(p.get('#sumExtra').innerHTML, /1 hidden change uses the revised wording/);
    p.setView('final'); pending(p, 'old');
    assert.equal(p.finalText(), a);
    assert.match(p.get('#sumExtra').innerHTML, /1 hidden change uses the original wording/);
    p.setView('inline'); assert.match(p.get('#doc').innerHTML, /class="h [^"]*\boff old\b/);
    assert.equal(p.st.dec.size, 1);
    p.setView('split'); assert.doesNotMatch(p.get('#doc').innerHTML, /\boff old\b/);
    p.setView('inline');
    const hidden = p.st.M.order.find(id => !p.st.visSet.has(id));
    p.decide([hidden], 'acc'); assert.equal(p.finalText(), b.replace('$12', '$10'));
    assert.doesNotMatch(p.get('#sumExtra').innerHTML, /hidden change uses/);
    p.setView('final'); pending(p, 'new'); p.setView('inline');
    assert.doesNotMatch(p.get('#doc').innerHTML, /\boff old\b/);
  }
});

test('a replacement opens on the last marked view and starts with revised wording, Undo restores the old default', () => {
  for (const view of ['inline', 'split']) for (const decided of [false, true]) {
    const p = changes();
    if (decided) p.decide([p.st.vis[1]], 'acc');
    p.setView(view); p.setView('final'); pending(p, 'old');
    const before = p.finalText();
    p.showCompose(); p.get('#exampleBtn').click(); p.compareNow();
    assert.equal(p.S.view, view);
    assert.equal(p.finalText(), p.get('#tb').value);
    p.undo(); assert.equal(p.finalText(), before); assert.equal(p.st.pendNew, false);
    p.redo(); assert.equal(p.finalText(), p.get('#tb').value);
  }
});

test('ordinary typing keeps the default, replacing a whole draft resets it', () => {
  const p = review(), b = p.get('#tb');
  p.setView('final'); pending(p, 'old'); p.showCompose();
  b.fire('beforeinput'); b.value += ' Thanks.'; b.fire('input'); p.compareNow();
  assert.equal(p.finalText(), original); assert.equal(p.st.pendNew, false);
  p.showCompose(); b.selectionStart = 0; b.selectionEnd = b.value.length;
  b.fire('beforeinput', { inputType: 'insertFromPaste' }); b.value = deposit; b.fire('input'); p.compareNow();
  assert.equal(p.S.view, 'inline'); assert.equal(p.finalText(), deposit);
  p.undo(); assert.equal(p.st.pendNew, false); assert.equal(p.finalText(), original);
});

// The browser changes the text between beforeinput and input, including for the box's own Undo and Redo.
function editBox(p, inputType, value, all = false) {
  const box = p.get('#tb');
  box.selectionStart = all ? 0 : box.value.length; box.selectionEnd = box.value.length;
  box.fire('beforeinput', { inputType }); box.value = value; box.fire('input', { inputType });
}

test('Undo and Redo in the box restore each draft’s own Final choice even without individual decisions', () => {
  for (const before of ['new', 'old']) for (const after of ['old', 'new']) {
    const p = review();
    p.setView('final'); pending(p, before); p.showCompose();
    editBox(p, 'insertFromPaste', deposit, true); p.compareNow();
    assert.equal(p.finalText(), deposit);
    p.setView('final'); pending(p, after); p.showCompose();
    for (let i = 0; i < 2; i++) {
      editBox(p, 'historyUndo', fee); p.compareNow();
      assert.equal(p.finalText(), before === 'old' ? original : fee, 'Undo');
      p.showCompose(); editBox(p, 'historyRedo', deposit, true); p.compareNow();
      assert.equal(p.finalText(), after === 'old' ? original : deposit, 'Redo');
      p.showCompose();
    }
  }
});

test('two native Undos cross the empty box between Delete and Paste, and both Redos retain Final', () => {
  const p = review();
  p.setView('final'); pending(p, 'old'); p.showCompose();
  editBox(p, 'deleteContentForward', '', true); editBox(p, 'insertFromPaste', deposit);
  p.compareNow(); p.setView('final'); pending(p, 'old'); p.showCompose();
  editBox(p, 'historyUndo', ''); editBox(p, 'historyUndo', fee); p.compareNow();
  assert.equal(p.finalText(), original, 'Undo');
  p.showCompose(); editBox(p, 'historyRedo', '', true); editBox(p, 'historyRedo', deposit);
  p.compareNow(); assert.equal(p.finalText(), original, 'Redo');
});

test('a browser Redo that leaves the cleared box empty can recover only its matching refill', () => {
  for (const changed of [false, true]) {
    const p = review();
    p.showCompose(); editBox(p, 'deleteContentForward', '', true); editBox(p, 'insertFromPaste', deposit);
    p.compareNow(); p.setView('final'); pending(p, 'old'); p.showCompose();
    editBox(p, 'historyUndo', ''); editBox(p, 'historyUndo', fee); editBox(p, 'historyRedo', '', true);
    if (changed) {
      const box = p.get('#ta');
      box.fire('beforeinput', { inputType: 'insertText' }); box.value += ' Edited.'; box.fire('input');
    }
    editBox(p, 'historyRedo', '');
    assert.equal(p.get('#tb').value, changed ? '' : deposit);
    if (!changed) { p.compareNow(); assert.equal(p.finalText(), original); }
  }
});

test('box history keeps decisions made on each pair with the exact draft that received them', () => {
  for (const clearFirst of [false, true]) {
    const p = review(), both = deposit.replace('$10', '$20');
    p.decide([p.st.vis[0]], 'acc'); p.showCompose();
    if (clearFirst) editBox(p, 'deleteContentForward', '', true);
    editBox(p, 'insertFromPaste', both, !clearFirst);
    p.compareNow(); p.decide([p.st.vis[1]], 'acc'); p.setView('final'); pending(p, 'old');
    assert.equal(p.finalText(), deposit); p.showCompose();
    if (clearFirst) editBox(p, 'historyUndo', '');
    editBox(p, 'historyUndo', fee); p.compareNow();
    assert.equal(p.finalText(), fee); assert.equal(p.st.dec.get(p.st.vis[0]), 'acc');
    p.showCompose();
    if (clearFirst) editBox(p, 'historyRedo', '', true);
    editBox(p, 'historyRedo', both, !clearFirst); p.compareNow();
    assert.equal(p.finalText(), deposit); assert.equal(p.st.dec.get(p.st.vis[1]), 'acc');
    p.undo(); assert.equal(p.finalText(), original);
  }
});

test('native Undo finds the draft underneath comparison settings without reverting the settings', () => {
  for (const clearFirst of [false, true]) for (const switchBack of [false, true]) {
    const p = review();
    p.setView('final'); pending(p, 'old'); p.showCompose();
    if (clearFirst) editBox(p, 'deleteContentForward', '', true);
    editBox(p, 'insertFromPaste', deposit, !clearFirst); p.compareNow();
    p.S.moves = false; p.onSetting('moves');
    if (switchBack) { p.S.moves = true; p.onSetting('moves'); }
    p.showCompose();
    if (clearFirst) editBox(p, 'historyUndo', '');
    editBox(p, 'historyUndo', fee); p.compareNow();
    assert.equal(p.finalText(), original); assert.equal(p.S.moves, switchBack);
    p.showCompose();
    if (clearFirst) editBox(p, 'historyRedo', '', true);
    editBox(p, 'historyRedo', deposit, !clearFirst); p.compareNow();
    assert.equal(p.finalText(), deposit); assert.equal(p.S.moves, switchBack);
  }
});

test('a decision in the restored review cannot follow a native Redo to another draft', () => {
  const p = review(), both = deposit.replace('$10', '$12');
  p.showCompose(); editBox(p, 'insertFromPaste', both, true);
  p.compareNow(); p.setView('final'); pending(p, 'old'); p.showCompose();
  editBox(p, 'historyUndo', fee); p.compareNow(); p.decide([p.st.vis[0]], 'rej');
  p.showCompose(); editBox(p, 'historyRedo', both, true); p.compareNow();
  assert.equal(p.finalText(), original);
  assert.equal(p.st.dec.size, 0); assert.equal(p.st.pendNew, false);
  assert.match(notes(p).join(' '), /1 decision.*cleared/);
  p.undo(); assert.equal(p.st.dec.get(p.st.vis[0]), 'rej'); assert.equal(p.st.pendNew, true);
});

test('Undo and Redo of a comparison setting keep the current Final choice for the same drafts', () => {
  const p = changes();
  p.decide([p.st.vis[0]], 'rej');
  p.S.moves = false; p.onSetting('moves');
  p.setView('final'); pending(p, 'old');
  p.undo(); assert.equal(p.st.dec.size, 1); assert.equal(p.finalText(), p.get('#ta').value);
  pending(p, 'new');
  p.redo(); assert.equal(p.st.dec.size, 0); assert.equal(p.finalText(), five);
});

test('bulk buttons and shortcuts ask before reversing a shown decision, leave hidden exceptions alone and undo once', () => {
  for (const val of ['acc', 'rej']) for (const shortcut of [true, false]) {
    const p = changes(), other = val === 'acc' ? 'rej' : 'acc', ids = p.st.vis;
    p.decide([ids[0]], other); p.decide([ids[1]], val); p.decide([ids[3]], other);
    p.setPreset('meaning'); p.setView('final');
    const before = p.finalText(), length = p.st.undo.length, prompts = [];
    const choose = () => shortcut ? key(p, val[0], { shiftKey: true }) : p.get('#' + val + 'All').click();
    p.window.confirm = msg => { prompts.push(msg); return prompts.length > 1; };
    choose();
    assert.match(prompts[0], val === 'acc' ? /Accept 3 shown changes.*1 you rejected/ : /Reject 3 shown changes.*1 you accepted/);
    assert.equal(p.finalText(), before); assert.equal(p.st.undo.length, length);
    choose();
    assert.equal(p.st.undo.length, length + 1);
    assert.equal(p.st.dec.get(ids[3]), other);
    const after = val === 'acc' ? five.replace('green', 'blue') : p.get('#ta').value.replace('blue', 'green');
    assert.equal(p.finalText(), after);
    p.undo(); assert.equal(p.finalText(), before);
    p.redo(); assert.equal(p.finalText(), after);
    p.decide([ids[0]], null); choose(); assert.equal(prompts.length, 2);
    assert.equal(p.finalText(), after);
  }
});

test('Clear decisions comes after a safe tab stop and still undoes in one step', () => {
  const p = changes();
  key(p, 'j'); key(p, 'r');
  const clear = p.get('#clearDec');
  assert.equal(clear.hidden, false);
  assert.doesNotMatch(p.get('#summary').innerHTML, /Clear decisions/);
  assert.ok(html.indexOf('id="clearDec"') > html.indexOf('id="tabChanges"'));
  clear.click(); assert.equal(p.finalText(), five);
  p.undo(); assert.equal(p.finalText(), five.replace('$12', '$10'));
});

test('the Review sheet cancels pinned and pending cards, wraps Tab and returns focus', () => {
  const p = changes(), close = p.get('#panelClose'), end = p.get('#exportBtn');
  p.window.narrow = true;
  const mark = p.get('mark');
  p.showCard(p.st.vis[0], mark, true);
  key(p, 'l');
  assert.equal(p.get('#hcard').hidden, true);
  assert.equal(p.document.activeElement, close);
  key(p, 'Tab', { shiftKey: true }); assert.equal(p.document.activeElement, end);
  key(p, 'Tab'); assert.equal(p.document.activeElement, close);
  key(p, 'Escape'); assert.equal(p.document.activeElement, p.get('#dscroll'));
  p.get('#doc').querySelector = () => mark;
  key(p, 'j'); key(p, 'l'); key(p, 'Escape'); p.tick(320);
  assert.equal(p.get('#hcard').hidden, true);
});

// The compared text as a page has it: pieces that are taken out and put in, and marks whose classes really change.
function realText(p) {
  const doc = p.get('#doc'), box = { className: '', children: [] }; let head = '';
  // (as in a page, a piece that is put in leaves the list it was in: the template's, which is a live one)
  // (a paragraph is taller by a line for each removal it shows)
  const high = x => 40 + 20 * (x.html.match(/<del/g) || []).length;
  const piece = html => ({ html, replaceWith(x) { x.from?.splice(x.from.indexOf(x), 1); box.children[box.children.indexOf(this)] = x; }, getBoundingClientRect() { let top = -(p.get('#dscroll').scrollTop || 0); for (const x of box.children) { if (x === this) break; top += high(x); } return { top, bottom: top + high(this), height: high(this) }; } });
  const pieces = html => (html.match(/<p [\s\S]*?<\/p>/g) || []).map(piece);
  Object.defineProperty(doc, 'innerHTML', { get: () => head + '<div class="' + box.className + '">' + box.children.map(x => x.html).join('') + '</div>', set(v) {
    const m = /^([\s\S]*?)<div class="(uni|split|final)[\s\S]*$/.exec(v);
    head = m ? m[1] : v; box.className = m ? m[2] : ''; box.children = pieces(v);
  } });
  doc.lastElementChild = box;
  doc.querySelectorAll = s => {
    const id = /data-h="(\d+)"/.exec(s)?.[1], tag = new RegExp('(<\\w+(?: dir="auto")? class=")([^"]*)("[^>]*? data-h="' + id + '")', 'g');
    return id == null ? [] : box.children.flatMap(el => [...el.html.matchAll(tag)].map((_, k) => {
      const change = fn => { let n = 0; el.html = el.html.replace(tag, (m, a, c, z) => n++ === k ? a + fn(c.split(' ')).join(' ') + z : m); }, now = () => [...el.html.matchAll(tag)][k][2].split(' ');
      return { classList: { contains: c => now().includes(c), toggle: (c, on) => change(l => l.filter(x => x !== c).concat(on ? c : [])), add() {}, remove() {} }, closest: () => el, getClientRects: () => [] };
    })).filter(el => !s.includes(':not(.mvtag)') || !el.classList.contains('mvtag'));
  };
  const create = p.document.createElement;
  p.document.createElement = tag => tag === 'template' ? { content: { children: [] }, set innerHTML(v) { const l = this.content.children = pieces(v); for (const x of l) x.from = l; } } : create(tag);
  return box;
}
// (the classes of a mark in one order: in place they are added at the end)
const sorted = html => html.replace(/ class="([^"]*)"/g, (m, c) => ' class="' + c.split(' ').filter(Boolean).sort().join(' ') + '"');

test('drawing the text again changes only the pieces that read otherwise, and always ends as a full drawing would', () => {
  const para = i => 'Clause ' + i + ' says that the buyer pays $' + (100 + i) + ' in ' + (i % 2 ? 'colour' : 'cash') + ' on Monday, and that the seller waits.';
  const a = Array.from({ length: 12 }, (_, i) => para(i)), b = a.map((x, i) => i % 3 === 0 ? x.replace('$1', '$2') : i % 3 === 1 ? x.replace('colour', 'color').replace('cash', 'coins') : x);
  b.splice(9, 0, ...b.splice(1, 1)); // one paragraph moved down
  const pages = [page(), page()], box = realText(pages[0]);
  for (const p of pages) { p.setTexts({ a: a.join('\n\n'), b: b.join('\n\n') }, {}, ''); p.compareNow(); }
  const [p, full] = pages, rnd = random(31), was = new Map(); let kept = 0;
  assert.ok(p.st.vis.length > 8);
  for (let step = 0; step < 400; step++) {
    const x = rnd(), id = rnd.pick(p.st.M.order), val = rnd.pick(['acc', 'rej', null]), preset = rnd.pick(['all', 'default', 'subst', 'meaning']);
    for (const q of pages) {
      if (x < 0.45) q.decide([id], val); else if (x < 0.7) q.select(id); else if (x < 0.85) q.setPreset(preset);
      else if (x < 0.9) q.bulk('acc'); else if (x < 0.95) q.undo(); else q.redo();
    }
    // the other page draws its text from nothing: another view, and back
    full.setView('split'); full.setView('inline');
    assert.equal(sorted(p.get('#doc').innerHTML), sorted(full.get('#doc').innerHTML), 'after step ' + step);
    for (const el of box.children) { if (was.get(el) === step - 1) kept++; was.set(el, step); }
  }
  assert.ok(kept > 400 * box.children.length * 0.8, 'most pieces are left alone: ' + kept + ' of ' + 400 * box.children.length);
});

test('many decisions made one by one and cleared in one go leave no mark behind', () => {
  // each decision is marked in place, and clearing more than are marked that way draws the text again: a piece that was
  // drawn undecided, and would be drawn so again, still has to be, for the mark it got in between
  const a = Array.from({ length: 170 }, (_, i) => 'Item number' + i + ' costs $' + (1000 + i) + ' here.'), p = page();
  realText(p);
  p.setTexts({ a: a.join('\n\n'), b: a.map(x => x.replace('$1', '$2')).join('\n\n') }, {}, ''); p.compareNow();
  const fresh = p.get('#doc').innerHTML, marked = () => (p.get('#doc').innerHTML.match(/class="[^"]*\bacc\b/g) || []).length;
  for (const id of p.st.vis) p.decide([id], 'acc');
  assert.equal(marked(), 170);
  p.get('#clearDec').click();
  assert.equal(marked(), 0); assert.equal(sorted(p.get('#doc').innerHTML), sorted(fresh));
});

test('the review list is drawn a part at a time, and as far down as a change that is chosen', () => {
  const words = Array.from({ length: 450 }, (_, i) => 'Item number' + i + ' costs $' + (1000 + i) + ' here.');
  const p = page(), list = p.get('#clist'), rows = () => (list.innerHTML.match(/class="ci[ "]/g) || []).length;
  list.insertAdjacentHTML = (where, html) => { list.innerHTML += html; };
  p.setTexts({ a: words.join('\n\n'), b: words.map(w => w.replace('$1', '$2')).join('\n\n') }, {}, '');
  p.compareNow();
  assert.equal(p.st.vis.length, 450);
  const first = rows(); assert.ok(first >= 20 && first < 100, 'a screenful at once: ' + first);
  p.tick(50); const more = rows(); assert.ok(more > first && more < 400);
  p.select(p.st.vis[more + 30]);
  assert.ok(rows() > more + 31 && rows() < 400, 'the rows down to the chosen one, and some below it: ' + rows());
  assert.ok(list.innerHTML.includes('class="ci" data-h="' + p.st.vis[more + 30] + '"') || list.innerHTML.includes('class="ci cur" data-h="' + p.st.vis[more + 30] + '"'));
  for (let i = 0; i < 20; i++) p.tick(50);
  assert.equal(rows(), 400); assert.match(list.innerHTML, /id="moreList">Show all 450 changes/);
  assert.deepEqual([...list.innerHTML.matchAll(/class="ci-num">(\d+)</g)].map(m => +m[1]), Array.from({ length: 400 }, (_, i) => i + 1), 'each once, in order');
  // "Show all" goes on from where the list ends, instead of starting it over
  const button = { remove() { list.innerHTML = list.innerHTML.replace(/<div class="empty-list">[\s\S]*$/, ''); } };
  list.fire('click', { target: { closest: s => s === '#moreList' ? {} : s === '.empty-list' ? button : null } });
  assert.ok(rows() > 400);
  for (let i = 0; i < 20; i++) p.tick(50);
  assert.deepEqual([...list.innerHTML.matchAll(/class="ci-num">(\d+)</g)].map(m => +m[1]), Array.from({ length: 450 }, (_, i) => i + 1));
  // a list that is drawn anew leaves nothing of the last one behind
  p.setPreset('subst'); p.setPreset('all'); p.showCompose();
  for (let i = 0; i < 20; i++) p.tick(50);
  assert.equal(list.innerHTML, '');
});

// The review list as a page lays it out: its rows one under the other in a box 400 high, which scrolls no further than
// its last row. The filters stick over its first 80, or stand open above the rows (open). A short screen scrolls the
// whole panel instead (short), with the summary above the filters.
function realList(p, { open = false, short = false, high = () => 100 } = {}) {
  const list = p.get('#clist'), changes = p.get('#pChanges'), box = short ? p.get('#panel') : changes;
  const start = open ? 500 : short ? 230 : 0, bar = open || short ? 0 : 80;
  const css = +(/\.pbody\{[^}]*scroll-padding-bottom:(\d+)px/.exec(html)?.[1] ?? 0);
  let drawn = '', rows = [], at = 0;
  // (hidden, a box remembers its place. The page finds out how far it can go when it is shown)
  const place = () => { const end = rows.length ? rows.at(-1).y + rows.at(-1).offsetHeight : start; return p.get('#results').hidden ? at : at = Math.max(0, Math.min(at, end - 400)); };
  const row = (id, y) => ({
    y, dataset: { h: id }, offsetHeight: high(+id), getBoundingClientRect: () => ({ top: y - place() }), closest: () => null, classList: { toggle() {} },
    insertAdjacentHTML() {}, querySelector: () => null, contains: () => false, replaceWith() {},
    scrollIntoView() { // (the nearest edge, as a browser does it)
      const pad = changes.style.scrollPadding?.split(' ').map(parseFloat), above = pad ? pad[0] : parseFloat(changes.style.scrollPaddingTop) || 0, below = pad ? pad[2] : css;
      const h = this.offsetHeight, room = 400 - above - below, over = y < at + above, under = y + h > at + 400 - below;
      if (over !== under) box.scrollTop = (over ? h <= room : h > room) ? y - above : y + h + below - 400;
    },
  });
  const draw = v => { drawn = v; let y = start; rows = [...v.matchAll(/<div class="ci[^"]*" data-h="(\d+)"/g)].map(m => { const r = row(m[1], y); y += r.offsetHeight; return r; }); };
  Object.defineProperty(list, 'innerHTML', { get: () => drawn, set: draw });
  Object.defineProperty(list, 'children', { get: () => rows });
  Object.defineProperty(box, 'scrollTop', { get: place, set: v => { at = v; place(); } });
  list.insertAdjacentHTML = (where, html) => draw(drawn + html);
  list.querySelector = s => rows.find(x => s === '.ci[data-h="' + x.dataset.h + '"]') || null;
  changes.clientHeight = 400; changes.getBoundingClientRect = () => ({ top: short ? 150 - place() : 0 });
  changes.computed = { overflowY: short ? 'visible' : 'auto' };
  p.get('#filters').computed = { position: open || short ? 'static' : 'sticky' }; p.get('#filters').offsetHeight = open ? 500 : 80;
  p.document.documentElement = p.get('html');
  // the first row in view, by its change's place in the text, and where it stands
  const first = () => { const x = rows.find(x => x.getBoundingClientRect().top + x.offsetHeight > bar); return [p.st.M.hunks[x.dataset.h].ord, x.getBoundingClientRect().top]; };
  return { box, first, rows: () => rows, scrollTo: (i, top) => { box.scrollTop = start + 100 * i - top; } };
}
// every third change is flagged, so “Meaning only” takes two rows in three away
const shop = Array.from({ length: 300 }, (_, i) => 'Item number' + i + ' costs $' + (1000 + i) + ' in the blue shop.');
const shop2 = shop.map((x, i) => i % 3 ? x.replace('blue', 'green') : x.replace('$1', '$2'));
const drawAll = p => { for (let i = 0; i < 10; i++) p.tick(50); };

test('the review list keeps its place when its rows are drawn again, also where the whole panel scrolls', () => {
  for (const short of [false, true]) {
    const p = page(), { box, first, rows, scrollTo } = realList(p, { short }), say = what => what + (short ? ', on a short screen' : ''), top = short ? -30 : 70;
    p.setTexts({ a: shop.join('\n\n'), b: shop2.join('\n\n') }, {}, ''); p.compareNow(); drawAll(p);
    assert.equal(rows().length, 300);
    scrollTo(201, top); const at = first(); assert.deepEqual(at, [201, top]);
    for (const [what, go] of [['Accept shown', () => p.bulk('acc')], ['Undo', () => p.undo()], ['the one-key shortcuts switched off', () => p.onSetting('keys')]]) { go(); assert.deepEqual(first(), at, say(what)); }
    p.setPreset('meaning'); assert.equal(p.st.vis.length, 100); assert.deepEqual(first(), at, say('its first row is still shown'));
    p.setPreset('all'); drawAll(p); scrollTo(202, top); assert.deepEqual(first(), [202, top]);
    p.setPreset('meaning'); assert.deepEqual(first(), [204, top], say('its first row is hidden: the next one shown takes its place'));
    box.scrollTop = 0; p.setPreset('all'); assert.equal(box.scrollTop, 0, say('at the top it stays at the top'));
    // it is put in its place once: the reader who scrolls on in the next moment is not pulled back
    drawAll(p);
    for (const [what, go] of [['Reject shown', () => p.bulk('rej')], ['a filter', () => p.setPreset('default')], ...short ? [] : [['a change chosen', () => p.select(p.st.vis[210])]]]) {
      drawAll(p); scrollTo(201, top); go(); const there = box.scrollTop += 600;
      for (let i = 0; i < 20; i++) p.frame();
      assert.equal(box.scrollTop, there, say(what));
    }
  }
});

test('the review list stands where it stood after Edit and after a comparison setting, and never goes by an old change number', () => {
  // clauses renumbered by a new one, and one of them moved: with moves off, every change has another number
  const number = l => l.map((x, i) => (i + 1) + '. ' + x).join('\n\n'), b = shop2.slice(); b.splice(90, 0, ...b.splice(20, 1)); b.splice(3, 0, 'A clause that was never here before.');
  for (const short of [false, true]) {
    const p = page(), { box, rows } = realList(p, { short });
    p.setTexts({ a: number(shop), b: number(b) }, {}, ''); p.compareNow();
    assert.ok(rows().length < 100, 'a first look draws a screenful'); drawAll(p); const all = rows().length; assert.ok(all > 290);
    for (const at of [9000, 9030, 18070, 18110, 20050]) {
      box.scrollTop = at; p.showCompose(); p.compareNow(); assert.equal(box.scrollTop, at, 'Edit, and back');
      p.showCompose(); const t = p.get('#tb'); t.fire('beforeinput'); t.value += ' Thanks.'; t.fire('input'); p.compareNow(); assert.equal(box.scrollTop, at, 'Edit, a word typed, and back');
      for (const on of [false, true]) { p.S.moves = on; p.onSetting('moves'); assert.equal(box.scrollTop, at, 'moves ' + (on ? 'on' : 'off')); }
    }
    // another text starts anew: it needs no more than the first look
    p.setTexts({ a: shop.join('\n\n'), b: shop2.join('\n\n') }, {}, ''); p.compareNow(); assert.ok(rows().length < 100, 'another text');
  }
});

test('the categories stay under the pointer while they are switched', () => {
  const p = page(), { box } = realList(p, { open: true });
  p.S.filtersOpen = true; p.setTexts({ a: shop.join('\n\n'), b: shop2.join('\n\n') }, {}, ''); p.compareNow(); drawAll(p);
  for (const at of [0, 120, 330]) { box.scrollTop = at; for (const preset of ['meaning', 'all', 'default', 'subst', 'all']) { p.setPreset(preset); assert.equal(box.scrollTop, at, preset); } }
});

test('stepping back to a tall card shows it from its top, where its buttons are', () => {
  const p = page(), tall = 60, { box, rows } = realList(p, { high: id => id === tall ? 300 : 100 });
  p.setTexts({ a: shop.join('\n\n'), b: shop2.join('\n\n') }, {}, ''); p.compareNow(); drawAll(p);
  const ids = p.st.vis, i = ids.indexOf(tall), card = () => rows()[i].getBoundingClientRect().top;
  p.select(ids[i + 3]); p.select(ids[i + 1]); assert.ok(card() < 80); // (its top under the filters, or above them)
  p.select(tall); assert.equal(card(), 80);
  p.select(ids[i - 3]); p.select(tall); assert.ok(card() >= 80 && card() + 300 <= 400, 'and from above, all of it');
  // an ordinary card leaves room for the one after it
  p.select(ids[i + 5]); assert.equal(rows()[i + 5].getBoundingClientRect().top + 100, 400 - 76); assert.ok(box.scrollTop > 0);
});

test('the rows of the review list are laid out for real, never taken for a height they may not have', () => {
  // Rows left out until they come near are given a guessed height. As they took their real one, the list moved under the
  // reader's hand: by up to 230 pixels at a turn of the wheel in a browser that doesn't hold it steady (Safari before 27).
  assert.doesNotMatch(html.slice(html.indexOf('<style>'), html.indexOf('</style>')), /content-visibility|contain-intrinsic/);
});

test('the minimap and the first J go by where a change is drawn: an accepted move counts at its new place', () => {
  const p = changes(), doc = p.get('#doc'), sc = p.get('#dscroll'), ids = p.st.vis;
  Object.assign(sc, { scrollTop: 0, scrollHeight: 3000, clientHeight: 600, offsetTop: 50, offsetWidth: 800, clientWidth: 790 });
  // the first change has a mark that isn't drawn and another far down; the rest stand one under the other
  const mark = (id, top, height) => ({ dataset: { h: String(id) }, getBoundingClientRect: () => ({ top: height ? top - sc.scrollTop : 0, height }), getClientRects: () => height ? [{}] : [] });
  const marks = [mark(ids[0], 0, 0), ...ids.slice(1).map((id, i) => mark(id, 400 * (i + 1), 20)), mark(ids[0], 2800, 20)];
  doc.querySelectorAll = s => s === '.h0' ? marks : [];
  p.decide([ids[0]], 'acc'); p.tick(120);
  assert.equal(p.st.pos.get(ids[0]), 2800);
  assert.deepEqual([...p.get('#minimap').innerHTML.matchAll(/class="tk[^"]*" data-h="(\d+)" style="top:([\d.]+)%/g)].map(m => [+m[1], Math.round(m[2] * 30)]),
    [...ids.slice(1).map((id, i) => [id, 400 * (i + 1)]), [ids[0], 2800]], 'a tick for each, from the top down');
  sc.scrollTop = 500; key(p, 'j'); assert.equal(p.st.cur, ids[2], 'J: the first one below the top edge of the view');
  p.select(-1); key(p, 'k'); assert.equal(p.st.cur, ids[1], 'K: the last one above it');
  p.select(-1); sc.scrollTop = 2900; key(p, 'j'); assert.equal(p.st.cur, ids[1], 'and round to the top again');
});

test('the text keeps its place when what stands above it grows or shrinks', () => {
  const p = page(), sc = p.get('#dscroll'), box = realText(p);
  p.setTexts({ a: shop.join('\n\n'), b: shop2.join('\n\n') }, {}, ''); p.compareNow();
  const first = () => { const el = box.children.find(x => x.getBoundingClientRect().bottom > 0); return [/number\d+/.exec(el.html)[0], el.getBoundingClientRect().top]; };
  sc.scrollTop = 9015; const at = first(), high = () => box.children.reduce((s, x) => s + x.getBoundingClientRect().height, 0), before = high();
  for (const [what, go] of [['a filter', () => p.setPreset('meaning')], ['all shown again', () => p.setPreset('all')], ['no mechanics', () => p.setPreset('subst')], ['Accept shown', () => p.bulk('acc')], ['Undo', () => p.undo()]]) {
    go(); assert.deepEqual(first(), at, what);
    if (what === 'a filter') assert.ok(high() < before - 3000, 'the text really shrank');
  }
});

test('choosing a move that was accepted brings its new place into view, not the hidden old one', () => {
  const p = changes(), doc = p.get('#doc'), id = p.st.vis[1], seen = [];
  const mark = (name, drawn) => ({ classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, closest: () => null, getClientRects: () => drawn ? [{}] : [], scrollIntoView() { seen.push(name); } });
  const marks = [mark('old place', false), mark('new place', true)];
  doc.querySelector = () => marks[0]; doc.querySelectorAll = s => s.includes('"' + id + '"') ? marks : [];
  p.select(id); assert.deepEqual(seen, ['new place']);
});

test('on a phone a message stands clear of the bar with Compare', () => {
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>')), at = css.indexOf('@media (max-width:820px)'), phone = css.slice(at, css.indexOf('\n}', at));
  assert.match(phone, /\.compose-bar\{position:sticky;bottom:0/);
  assert.ok(+/body:has\(#compose:not\(\[hidden\]\)\) \.toasts\{bottom:(\d+)px\}/.exec(phone)?.[1] >= 100, 'above the bar, which is about 100 high');
});

test('the page shows once the script has set it up, and only a script that never got there says so', () => {
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>')), boot = script.slice(script.indexOf('/* ---------- boot'));
  assert.match(css, /\n\.app\{visibility:hidden;animation:reveal [^}]*!important\}/, 'hidden at first, and shown after a moment all the same (also with reduced motion)');
  assert.match(css, /:root\[data-ready\] \.app\{visibility:visible/);
  assert.match(css, /:root\[data-ready\] \.nojs\{display:none\}/);
  assert.match(boot, /\nupdateCounts\(\);\ndocument\.documentElement\.dataset\.ready = '';[^\n]*\n(?:\/\/[^\n]*\n)*if \(location\.hash === '#example'\) loadExample\(true\);\n\}\)\(\);\s*$/,
    'when all is set up, and before an address ending in #example opens its text: hidden, that couldn’t take the focus, and no key scrolled it');
  assert.ok(html.indexOf('class="nojs"') > html.indexOf('</script>'), 'the message stands after the script: a page still loading has not failed');
});

// ---------- the card where the review panel is out of sight ----------
// (a press on one of its buttons, and a mark in the text for every change to stand on)
const press = (p, act) => p.get('#hcard').fire('click', { target: { closest: s => s === '[data-act]' ? { dataset: { act } } : null } });
function marked(p) { const mark = p.get('mark'); p.get('#doc').querySelector = () => mark; return mark; }
const decided = p => p.st.vis.map(id => p.st.dec.get(id) || '-').join(' ');

test('a step shows its card once the text stands still, however long that takes and wherever the pointer rests', () => {
  const p = changes(), card = p.get('#hcard'), doc = p.get('#doc'), sc = p.get('#dscroll');
  p.S.panel = false; marked(p); sc.scrollTop = 0; p.st.card.rest = false; // (the pointer has moved since the text was drawn)
  const other = { dataset: { h: String(p.st.vis[3]) }, classList: { contains: () => false } }, target = Object.assign(new p.window.Element(), { closest: s => s === '.h' ? other : null });
  key(p, 'j');
  for (let i = 1; i <= 12; i++) {
    sc.scrollTop = i * 90; p.tick(60);
    // text that moves under a resting pointer: the browser says that the pointer left one change, and came to another or to none
    doc.fire('mouseout', { relatedTarget: null }); if (i % 2) doc.fire('mouseover', { target, clientX: 5, clientY: 5 }); p.tick(220); p.tick(300);
    assert.equal(card.hidden, true, 'still scrolling');
  }
  p.tick(60); p.tick(60);
  assert.equal(card.hidden, false); assert.equal(p.st.card.id, p.st.vis[0]); assert.ok(p.st.card.pinned);
  // a text drawn again in the meantime has no card, and none comes later
  for (const go of [() => p.setPreset('meaning'), () => key(p, 'e')]) {
    key(p, 'j'); go(); for (let i = 0; i < 4; i++) p.tick(60);
    assert.equal(card.hidden, true);
  }
});

test('a step to a change whose card is open already brings its card all the same', () => {
  for (const narrow of [false, 'window']) for (const clicked of [false, true]) {
    const p = review(), card = p.get('#hcard'), sc = p.get('#dscroll'), id = p.st.vis[0], what = (clicked ? 'clicked' : 'pointed at') + (narrow ? ', narrow window' : '');
    p.S.panel = false; p.window.narrow = narrow; marked(p); sc.scrollTop = 0;
    // the part of it that the card stands at scrolls out of view
    const part = { isConnected: true, getClientRects: () => [{ top: 20 - sc.scrollTop, bottom: 40 - sc.scrollTop }] };
    if (clicked) p.select(id);
    p.showCard(id, part, clicked); assert.equal(card.hidden, false);
    key(p, 'j'); assert.equal(p.st.cur, id);
    for (let i = 1; i < 4; i++) { sc.scrollTop = 90 * i; sc.fire('scroll'); p.tick(60); }
    p.tick(60); p.tick(60);
    assert.equal(card.hidden, false, what); assert.equal(p.st.card.id, id); assert.ok(p.st.card.pinned);
  }
});

test('a step past the last row of the review list closes the sheet and brings the card', () => {
  const long = Array.from({ length: 450 }, (_, i) => 'Item number' + i + ' costs $' + (1000 + i) + ' here.');
  for (const narrow of ['window', true]) {
    const p = page(), card = p.get('#hcard'), sheet = p.get('#results').classList; realList(p); marked(p);
    p.setTexts({ a: long.join('\n\n'), b: long.map(x => x.replace('$1', '$2')).join('\n\n') }, {}, ''); p.compareNow(); drawAll(p);
    p.window.narrow = narrow; key(p, 'l'); p.select(p.st.vis[399]); assert.ok(sheet.contains('panel-open')); assert.equal(card.hidden, true);
    p.get('#clist').contains = () => true; key(p, 'j'); p.tick(60); p.tick(60); // (the focus is in the list)
    assert.equal(p.st.cur, p.st.vis[400]); assert.ok(!sheet.contains('panel-open')); assert.equal(p.document.activeElement, p.get('#dscroll'));
    assert.equal(card.hidden, false, narrow === true ? 'on a phone' : 'in a narrow window'); assert.equal(p.st.card.id, p.st.vis[400]);
  }
});

test('on a phone the card docks at once, the text and the messages end above it, and every way out gives the room back', () => {
  const p = changes(), card = p.get('#hcard'), room = () => [p.get('.docpane').style.marginBottom, p.get('#toasts').style.bottom];
  p.window.narrow = true; marked(p);
  for (const [what, out] of [['Close', () => press(p, 'close')], ['the review panel', () => key(p, 'l')], ['Final', () => p.setView('final')], ['a filter', () => p.setPreset('all')], ['Esc', () => key(p, 'Escape')], ['Edit', () => key(p, 'e')]]) {
    p.setView('inline'); p.get('#results').classList.remove('panel-open'); p.select(-1);
    card.offsetHeight = 190; p.get('#nextBtn').click();
    assert.equal(card.hidden, false, 'no wait: its place doesn’t depend on the text'); assert.ok(card.classList.contains('dock'));
    assert.deepEqual(room(), ['190px', '200px']);
    for (const act of ['prev', 'next', 'close', 'acc', 'rej']) assert.match(card.innerHTML, new RegExp('data-act="' + act + '"'));
    const at = p.st.vis.indexOf(p.st.cur);
    card.offsetHeight = 230; press(p, 'next'); assert.equal(p.st.cur, p.st.vis[at + 1]); assert.deepEqual(room(), ['230px', '240px'], 'a taller one');
    press(p, 'prev'); assert.equal(p.st.cur, p.st.vis[at]);
    out(); assert.equal(card.hidden, true, what); assert.deepEqual(room(), ['', ''], what);
    if (what === 'Close') assert.equal(p.st.cur, -1, 'the next step starts from the text on screen');
  }
});

test('a decision on the docked card brings up the next change, and a second tap decides nothing', () => {
  const p = changes(), ids = p.st.vis, card = p.get('#hcard'), pass = () => { p.st.card.cameAt -= 700; };
  p.window.narrow = true; marked(p); p.get('#nextBtn').click(); pass();
  press(p, 'acc'); assert.equal(p.st.cur, ids[1]); assert.equal(p.st.card.id, ids[1]); assert.match(card.innerHTML, /hc-act wait/, 'come up by itself, it waits');
  press(p, 'acc'); press(p, 'rej'); assert.equal(decided(p), 'acc - - - -'); assert.equal(p.st.cur, ids[1]);
  pass(); press(p, 'rej'); assert.equal(decided(p), 'acc rej - - -'); assert.equal(p.st.cur, ids[2]);
  // stepping back is not held up, and a decision taken back stays in view
  press(p, 'prev'); assert.equal(p.st.cur, ids[1]); assert.doesNotMatch(card.innerHTML, /hc-act wait/, 'chosen with the card’s own arrows, it is ready at once');
  press(p, 'rej'); assert.equal(decided(p), 'acc - - - -'); assert.equal(p.st.cur, ids[1]); assert.equal(card.hidden, false);
  press(p, 'next'); press(p, 'next'); press(p, 'acc'); assert.equal(decided(p), 'acc - - acc -');
  // the last open one puts the card away
  p.bulk('acc'); p.decide([ids[4]], null); p.select(ids[4], { card: true }); pass(); press(p, 'acc');
  assert.equal(card.hidden, true); assert.ok(notes(p).some(m => m.includes('Every shown')));
});

test('a docked card that has just come up decides nothing either: its buttons can stand right under the finger', () => {
  const at = h => ({ dataset: { h: String(h) }, classList: { contains: () => false } });
  const tap = (p, s, el) => p.get('#doc').fire('click', { clientX: 5, clientY: 5, target: Object.assign(new p.window.Element(), { closest: x => x === s ? el : null }) });
  const ways = {
    'a change in the text': () => { const p = changes(), id = p.st.vis[2]; return [p, id, () => tap(p, '.h', at(id))]; },
    'a row of the review list': () => { const p = changes(), id = p.st.vis[2]; return [p, id, () => { key(p, 'l'); p.get('#clist').fire('click', { target: { closest: s => s === '.ci' ? at(id) : null } }); }]; },
    'a “moved” tag': () => {
      const { p, move } = movedTime(), tags = [p.get('from'), p.get('to')]; p.setPreset('all');
      for (const t of tags) { t.dataset.h = String(move); t.classList.add('mvtag'); }
      p.get('#doc').querySelectorAll = s => s.startsWith('.mvtag') ? tags : [];
      return [p, move, () => tap(p, '.mvtag', tags[0])];
    },
    'Next in the bar': () => { const p = changes(); return [p, p.st.vis[0], () => p.get('#nextBtn').click()]; },
  };
  for (const [what, make] of Object.entries(ways)) for (const before of [undefined, 'acc']) {
    const [p, id, open] = make(), card = p.get('#hcard'), say = then => what + (before ? ', accepted before' : '') + ': ' + then;
    p.window.narrow = true; marked(p); if (before) p.decide([id], before);
    open(); assert.equal(card.hidden, false, say('the card')); assert.equal(p.st.card.id, id);
    press(p, 'acc'); press(p, 'rej'); assert.equal(p.st.dec.get(id), before, say('a second tap')); assert.equal(p.st.card.id, id);
    assert.match(card.innerHTML, /hc-act wait/, say('dimmed for as long'));
    p.st.card.cameAt -= 700; press(p, 'acc'); assert.equal(p.st.dec.get(id), before ? undefined : 'acc', say('a tap once it was there to read'));
  }
});

test('Accept and Reject stay in reach on a docked card, however many flags its change has', () => {
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.match(css, /\.hcard\.dock\{[^}]*max-height:50vh/); assert.match(css, /\n\.dock \.hc-act\{position:sticky;bottom:0;[^}]*background:/);
});

test('a card beside the text stays on the change it decided, with or without the review panel', () => {
  for (const panel of [true, false]) {
    const p = changes(), id = p.st.vis[1], card = p.get('#hcard'), mark = marked(p);
    p.S.panel = panel; p.select(id); p.showCard(id, mark, true);
    assert.doesNotMatch(card.innerHTML, /data-act="(?:next|close)"/);
    press(p, 'acc'); assert.equal(p.st.cur, id); assert.equal(p.st.card.id, id); assert.equal(card.hidden, false);
    press(p, 'rej'); assert.equal(decided(p), '- rej - - -'); press(p, 'rej'); assert.equal(decided(p), '- - - - -');
    assert.equal(p.get('.docpane').style.marginBottom, undefined, 'it takes no room');
  }
});

test('Ctrl+Z after A goes back to the change it undoes, unless the reader has gone elsewhere', () => {
  for (const narrow of [false, true]) {
    const p = changes(), ids = p.st.vis; p.window.narrow = narrow; marked(p);
    key(p, 'j'); key(p, 'a'); key(p, 'a'); assert.equal(p.st.cur, ids[2]);
    key(p, 'z', { ctrlKey: true }); assert.equal(p.st.cur, ids[1]);
    key(p, 'z', { ctrlKey: true }); assert.equal(p.st.cur, ids[0]); assert.equal(p.st.dec.size, 0);
    key(p, 'y', { ctrlKey: true }); assert.equal(p.st.cur, ids[1]); assert.equal(decided(p), 'acc - - - -');
    p.select(ids[4]); key(p, 'z', { ctrlKey: true }); assert.equal(p.st.cur, ids[4]); assert.equal(p.st.dec.size, 0);
  }
});

test('a decision on a change the filters hide leads to the next one after it, not back to the first', () => {
  for (const narrow of [false, true]) {
    const p = changes(), door = p.st.vis[3], days = p.st.vis[4]; p.window.narrow = narrow; marked(p);
    p.setPreset('meaning'); assert.ok(!p.st.visSet.has(door)); assert.equal(p.st.vis.length, 4);
    p.select(door); p.showCard(door, p.get('mark'), true); p.st.card.cameAt -= 700;
    if (narrow) press(p, 'rej'); else key(p, 'r');
    assert.equal(p.st.dec.get(door), 'rej'); assert.equal(p.st.cur, days);
    // from the last one it goes round to the first that is open
    p.select(days, { card: true }); p.st.card.cameAt -= 700; if (narrow) press(p, 'acc'); else key(p, 'a');
    assert.equal(p.st.cur, p.st.vis[0]);
  }
});

test('Edit and back keeps the place in the text, also after a word typed, and another text starts at the top', () => {
  const p = changes(), sc = p.get('#dscroll'), b = p.get('#tb'), back = () => { sc.scrollTop = 0; p.compareNow(); return sc.scrollTop; };
  sc.scrollTop = 1234; key(p, 'e'); assert.equal(back(), 1234);
  key(p, 'e'); b.fire('beforeinput'); b.value += ' Thanks.'; b.fire('input'); assert.equal(back(), 1234);
  key(p, 'Enter', { ctrlKey: true }); assert.equal(sc.scrollTop, 0, 'a place is gone back to once');
  for (const [what, go] of [['a file', () => p.setTexts({ b: deposit }, {}, '')], ['the example', () => p.get('#exampleBtn').click()], ['Undo to other texts', () => p.undo()], ['Swap', () => p.get('#swapBtn').click()], ['the box pasted over', () => editBox(p, 'insertFromPaste', fee, true)]]) {
    sc.scrollTop = 900; p.showCompose(); go(); assert.equal(back(), 0, what);
  }
  sc.scrollTop = 700; p.setTexts({ b: deposit }, {}, ''); assert.equal(sc.scrollTop, 0, 'dropped on the open review');
});

test('short windows let the whole panel scroll, including its list and footer', () => {
  const rule = html.match(/@media \(max-height:\d+px\)[^{]*\{[^@]+/)?.[0] || '';
  assert.match(rule, /\.panel-open \.panel[^{}]*\{top:0/);
  assert.match(rule, /\.panel\{[^}]*overflow(?:-y)?:auto/);
  assert.match(rule, /\.pbody\{[^}]*overflow:visible/);
  assert.match(rule, /\.phead\{[^}]*position:sticky/);
});

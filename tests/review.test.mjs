// Run the page's own event handlers and renderers on small stand-ins for the controls.
// The tests can finish reads and timers in a chosen order, without a browser or a clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine, html, script } from './diffy.mjs';

const ui = script.slice(script.indexOf("'use strict';", script.indexOf('DIFFY UI')), script.indexOf('/* ---------- boot'));
const start = new Function('Engine', 'document', 'window', 'navigator', 'history', 'setTimeout', 'clearTimeout',
  'const location = {}, localStorage = {}, innerHeight = 720, innerWidth = 1280, matchMedia = q => ({ matches: window.narrow && q.includes("max-width"), addEventListener() {} }), requestAnimationFrame = () => {}, getSelection = () => window.getSelection();\n' +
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
  window.confirm = () => true;
  const app = start(Engine, document, window, navigator, { pushState() {} }, (fn, ms) => {
    const job = { fn, ms }; timers.add(job); return job;
  }, job => timers.delete(job));
  const tick = ms => { for (const t of [...timers]) if (t.ms === ms && timers.delete(t)) t.fn(); };
  return { ...app, get, document, window, navigator, tick };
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

test('short windows let the whole panel scroll, including its list and footer', () => {
  const rule = html.match(/@media \(max-height:\d+px\)[^{]*\{[^@]+/)?.[0] || '';
  assert.match(rule, /\.panel-open \.panel[^{}]*\{top:0/);
  assert.match(rule, /\.panel\{[^}]*overflow(?:-y)?:auto/);
  assert.match(rule, /\.pbody\{[^}]*overflow:visible/);
  assert.match(rule, /\.phead\{[^}]*position:sticky/);
});

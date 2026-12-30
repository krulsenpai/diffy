// Tests of the engine and of the file reader. Run them with:  node --test tests/*.test.mjs
// No dependencies and no browser. After editing the script in diffy.html, run node rehash.mjs first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { html, script, cspHash, scriptHash, Engine as E, newEngine, EX_A, EX_B, random, readFile, openFile, zip, decisions } from './diffy.mjs';
import { drawn, words } from './pdf-make.mjs';

const file = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replace(/\r\n?/g, '\n');

const acceptAll = M => E.merge(M, () => true);
const rejectAll = M => E.merge(M, () => false);
const label = h => h.sub + (h.flags.length ? ' [' + h.flags.join(', ') + ']' : '');
const labels = M => M.order.map(id => label(M.hunks[id]));
const renderAll = M => { E.renderUnified(M, { markup: true }); E.renderSplit(M, { markup: true }); E.critic(M, null); };

test('the script matches the hash in the Content-Security-Policy', () => {
  assert.equal(scriptHash, cspHash, 'the browser would refuse to run the script: run node rehash.mjs');
});

test('the whole script parses', () => { new Function(script); });

test('the version in the comment at the top of the file is the one the app shows', () => {
  const inScript = /const VERSION = '(\d+\.\d+\.\d+)'/.exec(script), inComment = /^<!doctype html>\n<!--\n\s*Diffy (\d+\.\d+\.\d+):/.exec(html);
  assert.ok(inScript && inComment, 'a version like 1.2.3 in both places');
  assert.equal(inComment[1], inScript[1]);
});

test('the changelog has an entry for this version, which becomes the release notes', () => {
  const version = /const VERSION = '([^']+)'/.exec(script)[1];
  const entry = new RegExp('^## ' + version.replace(/\./g, '\\.') + '\\n+([^#]+)', 'm').exec(file('CHANGELOG.md'));
  assert.ok(entry && entry[1].trim().length > 20, 'CHANGELOG.md needs a "## ' + version + '" section that says what changed');
});

test('the page people share and the app describe themselves the same way', () => {
  // index.html is the address that gets shared; a link preview is drawn from these labels
  const labels = page => ['<title>([^<]+)</title>', 'name="description" content="([^"]+)"', 'property="og:title" content="([^"]+)"', 'property="og:description" content="([^"]+)"', 'property="og:image" content="([^"]+)"']
    .map(re => (new RegExp(re).exec(page) || [])[1]);
  const app = labels(html), front = labels(file('index.html'));
  assert.ok(app.every(Boolean), 'diffy.html has a title, a description and a picture for link previews');
  assert.deepEqual(front, app);
  assert.equal(app[0], app[2]); assert.equal(app[1], app[3]);
});

test('nothing in the app is a clickable link', () => {
  // an address in Diffy is plain text to copy; this covers the page and every piece of HTML the script builds
  assert.equal((html.match(/<a[\s>]/gi) || []).length, 0, 'no <a> element anywhere in diffy.html');
  assert.ok(!/window\.open|location\.(?:href|assign|replace)\s*[=(]/.test(script), 'no code that navigates');
});

test('the browser is asked not to remember the texts, and writing assistants and translators to leave them alone', () => {
  // without autocomplete="off" the browser filled both boxes again after Back, and kept them to restore the tab
  // without writingsuggestions="false" Edge can send the text of a box to Microsoft, to guess the next words
  for (const id of ['ta', 'tb']) {
    const tag = new RegExp('<textarea id="' + id + '"[^>]*>').exec(html)[0];
    for (const at of ['autocomplete="off"', 'spellcheck="false"', 'writingsuggestions="false"', 'data-gramm="false"', 'data-gramm_editor="false"', 'data-enable-grammarly="false"', 'data-lt-active="false"']) assert.ok(tag.includes(at), id + ': ' + at);
  }
  // every place that shows the texts, or the names of their files, and the redline page Diffy exports
  for (const id of ['ta', 'tb', 'topMid', 'nameA', 'nameB', 'dscroll', 'clist', 'hcard', 'toasts']) assert.match(html, new RegExp('id="' + id + '"[^>]*translate="no"'), id);
  assert.ok(script.includes('<!doctype html><html lang="en" data-theme="light" translate="no">'), 'the exported redline');
});

test('the marks keep their colours on paper, in Diffy and in the exported redline', () => {
  // (the rule stood among the print styles only, which the redline doesn't take: printed with the print window's default,
  // no background graphics, the redline lost its flag dots and underlines and its tints)
  const marks = html.slice(html.indexOf('/* @redline-start'), html.indexOf('/* @redline-end */')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = /([^{}]*)\{[^}]*\bprint-color-adjust:exact/.exec(marks);
  assert.ok(rule, 'a print-color-adjust rule among the marks the redline takes');
  const sels = rule[1].split(',').map(s => s.trim());
  for (const sel of ['.h .d', '.h .i', '.h.fl', '.mvtag', '.ctl']) assert.ok(sels.includes(sel), sel);
});

test('printing uses the light palette whatever the theme', () => {
  const css = html.split('<style>')[1].split('</style>')[0];
  // Printing inherits :root. Neither the system preference nor a manual choice may override it.
  const palette = /:root\{([^}]*)\}/.exec(css)[1];
  assert.match(palette, /color-scheme:light/);
  assert.match(css, /@media print\{/);
  const paper = css.replace(/@media screen[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
  assert.doesNotMatch(paper, /data-theme|data-oled|color-scheme:dark/);
  for (const name of ['--bg', '--tx', '--del', '--ins', '--mv', '--flag']) {
    const rule = new RegExp(name + ':([^;]+)', 'g');
    assert.deepEqual(paper.match(rule), [palette.match(rule)[0]], name);
  }
});

test('the built-in example is classified as expected', () => {
  const M = E.compare(EX_A, EX_B, {});
  // "The damage occured…" stays where it was: its paragraph is split in front of it and the sentence is edited.
  // (It was once read as moved, because paragraph breaks were lined up by position.) "A public meeting…" does move,
  // and its date changed on the way: a change of its own.
  assert.deepEqual(labels(M), [
    'Reworded [number]', 'Reworded [scope]', 'Removed [tone]', 'Look-alike word [name, lookalike]', 'Quote style',
    'Reworded [modal]', 'Quote style', 'Contraction', 'UK/US spelling', 'Spelling',
    'Paragraph split', 'Spelling', 'Punctuation added', 'Added [scope]',
    'Sentence moved & edited', 'Reworded [number]', 'Added [polarity]', 'Reworded [polarity]',
  ]);
  assert.equal(M.stats.wordsA, 141);
  assert.equal(M.stats.wordsB, 145);
});

/* ---------- accepting everything gives the revised text, rejecting everything gives the original ---------- */
const PAIRS = [
  ['example', EX_A, EX_B],
  ['identical', 'Same text. Twice.\n', 'Same text. Twice.\n'],
  ['empty original', '', 'Now there is text.\n'],
  ['empty revision', 'There was text.\n', ''],
  ['no final newline', 'One line', 'One line, changed'],
  ['spacing only', 'Same text.  Twice.\n', 'Same text. Twice.\n\n'],
  ['leading blank lines', '\n\n  Indented start. More.\n', 'Indented start. More!\n'],
  ['paragraph split', 'One sentence here. Another sentence there.\n', 'One sentence here.\n\nAnother sentence there.\n'],
  ['paragraph merged', 'One sentence here.\n\nAnother sentence there.\n', 'One sentence here. Another sentence there.\n'],
  ['paragraph moved', 'Alpha paragraph stays first.\n\nBravo paragraph will travel down.\n\nCharlie paragraph stays put.\n\nDelta ends it.\n', 'Alpha paragraph stays first.\n\nCharlie paragraph stays put.\n\nDelta ends it.\n\nBravo paragraph will travel down.\n'],
  ['Markdown', '# Title\n\nSome **bold** text with a [link](https://example.com/a) and `code`.\n\n- item one\n- item two\n', '## Title\n\nSome *bold* text with a [link](https://example.com/b) and code.\n\n- item one\n- item 2\n- item three\n'],
  ['Japanese', '日本語の文章です。これは二番目の文です。\n\n第三段落。数字は一千二百です。\n', '日本語の文章でした。これは二番目の文です。\n\n第三段落。数字は一千三百です。\n'],
  ['hidden characters', 'Pay to paypal.com today.\n', 'Pay to p\u0430ypal.com to\u200Bday.\n'],
  ['wrapped email', 'This line of an email\nis hard wrapped at some\ncolumn width. It goes on.\n\nSecond paragraph.\n', 'This line of an email is hard wrapped\nat some other column width. It goes on.\n\nSecond paragraph.\n'],
];
const OPTIONS = [{}, { markdown: false }, { paraMode: 'line' }, { paraMode: 'blank' }, { moves: false }];

for (const [name, a, b] of PAIRS) {
  test('round trip: ' + name, () => {
    for (const opt of OPTIONS) {
      const M = E.compare(a, b, opt), where = ' with ' + JSON.stringify(opt);
      assert.equal(acceptAll(M), b, 'accepting everything should give the revised text' + where);
      assert.equal(rejectAll(M), a, 'rejecting everything should give the original' + where);
      renderAll(M);
    }
  });
}

/* ---------- the same, on a few thousand random edits ---------- */
const pair = name => PAIRS.find(p => p[0] === name)[1];
const BASES = [
  EX_A, EX_B, pair('Markdown'), pair('Japanese'), pair('wrapped email'),
  '\n\n  Leading blank lines.  Double  spaces\tand tabs.\nSecond line here.\n\nLast line without newline',
  'He said "no." She didn\'t agree; it\'s not allowed... Is it? Yes! Mr. Smith arrived at 5 p.m. on Jan. 3.\n',
];
const SPACES = [' ', '  ', '\n', '\n\n', '\t', ' \n', '\n\n\n', ''];
const EXTRAS = ['not', 'must', 'all', 'never', '12', '15%', '**', '_', '"', '“', '”', ',', '.', '—', '(', ')', 'Marta', '\u200B', 'https://x.io/q', '~~', '[', '](u)', '#', '- ', 'é', 'colour', 'color'];
function mutate(s, rnd) {
  const parts = s.split(/(\s+)/);
  for (let k = 1 + Math.floor(rnd() * 5); k > 0; k--) {
    const i = Math.floor(rnd() * parts.length), op = Math.floor(rnd() * 8);
    if (op === 0) parts.splice(i, 1);
    else if (op === 1) parts.splice(i, 0, rnd.pick(EXTRAS), rnd.pick(SPACES));
    else if (op === 2 && i + 2 < parts.length) { const t = parts[i]; parts[i] = parts[i + 2]; parts[i + 2] = t; }
    else if (op === 3) { if (/^\s+$/.test(parts[i] || '')) parts[i] = rnd.pick(SPACES); }
    else if (op === 4) parts[i] = (parts[i] || '').toUpperCase();
    else if (op === 5) { const j = Math.floor(rnd() * parts.length), seg = parts.splice(i, Math.min(12, parts.length - i)); parts.splice(Math.min(j, parts.length), 0, ...seg); }
    else if (op === 6) parts[i] = (parts[i] || '') + rnd.pick(EXTRAS);
    else parts.splice(i, Math.floor(rnd() * 6));
  }
  return parts.join('');
}
function randomPair(rnd) {
  const base = rnd.pick(BASES);
  let a = rnd() < 0.3 ? mutate(base, rnd) : base, b = mutate(rnd() < 0.2 ? rnd.pick(BASES) : a, rnd);
  const opt = { markdown: rnd() < 0.7, paraMode: rnd.pick(['auto', 'auto', 'blank', 'line']), moves: rnd() < 0.8 };
  return { a, b, opt };
}

test('round trip: 3,000 random edits', () => {
  const rnd = random(12345);
  for (let run = 0; run < 3000; run++) {
    const { a, b, opt } = randomPair(rnd), M = E.compare(a, b, opt);
    const where = ' (run ' + run + ', ' + JSON.stringify(opt) + ')\noriginal: ' + JSON.stringify(a) + '\nrevised:  ' + JSON.stringify(b);
    assert.equal(acceptAll(M), b, 'accept all' + where);
    assert.equal(rejectAll(M), a, 'reject all' + where);
    renderAll(M);
  }
});

test('with any mix of decisions, the Final text holds the words that were chosen: none glued together, none lost', () => {
  const isWord = t => t.kind === E.K.W || t.kind === E.K.N;
  const rnd = random(777);
  for (let run = 0; run < 1000; run++) {
    const { a, b, opt } = randomPair(rnd), M = E.compare(a, b, opt);
    const dec = new Map();
    for (const id of M.order) { const r = rnd(); if (r < 0.4) dec.set(id, 'acc'); else if (r < 0.8) dec.set(id, 'rej'); }
    for (const pend of [true, false]) {
      const isNew = h => dec.has(h.id) ? dec.get(h.id) === 'acc' : pend, out = E.merge(M, isNew), chosen = [];
      for (const e of M.entries) {
        if (e.mv && (e.mv === 'dst') !== isNew(M.hunks[e.m])) continue; // moved text stands at one of its two places
        const side = e.k === '=' ? 'b' : (e.k === '~' ? isNew(M.hunks[e.h]) : e.k === '+') ? 'b' : 'a';
        const t = e.k === '-' && isNew(M.hunks[e.h]) || e.k === '+' && !isNew(M.hunks[e.h]) ? null : (side === 'b' ? M.B.toks[e.b] : M.A.toks[e.a]);
        if (t && isWord(t)) chosen.push(t.t);
      }
      assert.deepEqual(E._t.parseDoc(out, opt).toks.filter(isWord).map(t => t.t), chosen, 'run ' + run + ', undecided changes ' + (pend ? 'accepted' : 'rejected'));
    }
    const isNew = h => dec.has(h.id) ? dec.get(h.id) === 'acc' : true;
    assert.equal(typeof E.critic(M, h => dec.get(h.id) || null), 'string');
    E.renderUnified(M, { markup: false, cls: h => dec.has(h.id) ? ' ' + dec.get(h.id) : '' });
  }
});

test('CriticMarkup with every change decided is just the merged text', () => {
  const rnd = random(4242);
  for (let run = 0; run < 500; run++) {
    const { a, b, opt } = randomPair(rnd), M = E.compare(a, b, opt);
    const dec = new Map(M.hunks.map(h => [h.id, rnd() < 0.5 ? 'acc' : 'rej']));
    assert.equal(E.critic(M, h => dec.get(h.id)), E.merge(M, h => dec.get(h.id) === 'acc'), 'run ' + run);
  }
});

/* ---------- regressions: bugs that were found and fixed ---------- */
// (the tag is the move's own colour in both views: no class of an added or removed word)
const moveTags = html => [...html.matchAll(/<span class="mvtag" data-goto="(\w+)" data-h="(\d+)"[^>]*>moved (to|from) (.)<\/span>/gu)].map(m => ({ to: m[1], id: +m[2], word: m[3], arrow: m[4] }));
const arrowsById = tags => { const by = new Map(); for (const t of tags) by.set(t.id, (by.get(t.id) || '') + t.arrow); return by; };

test('a move tag says where the text went, or where it came from', () => {
  // "A public meeting…" moved up in the example: "moved from ↓" where it is now, "moved to ↑" where it was
  const M = E.compare(EX_A, EX_B, {});
  assert.deepEqual(moveTags(E.renderUnified(M, {})).map(t => 'moved ' + t.word + ' ' + t.arrow), ['moved from ↓', 'moved to ↑']);
  for (const html of [E.renderUnified(M, {}), E.renderSplit(M, {})]) for (const t of moveTags(html)) assert.equal(t.word, t.to === 'dst' ? 'to' : 'from');
});

test('the arrows on a move point at each other, whichever way the text moved', () => {
  const [, a, b] = PAIRS.find(p => p[0] === 'paragraph moved'); // "Bravo…" moves down; in the example "A public meeting…" moves up
  for (const [M, down] of [[E.compare(a, b, {}), true], [E.compare(EX_A, EX_B, {}), false]]) {
    assert.deepEqual(M.hunks.filter(h => h.kind === 'move').map(h => h.down), [down]);
    // inline: reading from the top, the first tag of a move points down at the second, which points back up
    assert.deepEqual([...arrowsById(moveTags(E.renderUnified(M, {}))).values()], ['↓↑']);
    // side by side: the original column holds the old place, which is above the new one only when the text moved down
    for (const t of moveTags(E.renderSplit(M, {}))) assert.equal(t.arrow, (t.to === 'dst') === M.hunks[t.id].down ? '↓' : '↑', 'move ' + t.id + ', tag leading to ' + t.to);
  }
});

test('move arrows stay consistent on random edits', () => {
  const rnd = random(99);
  let moves = 0;
  for (let run = 0; run < 1500; run++) {
    const { a, b, opt } = randomPair(rnd), M = E.compare(a, b, Object.assign(opt, { moves: true }));
    const by = arrowsById(moveTags(E.renderUnified(M, {})));
    // every move has a tag at both ends, even when one end starts right after a paragraph break
    for (const h of M.hunks) if (h.kind === 'move') { moves++; assert.equal(by.get(h.id), '↓↑', 'run ' + run + ', move ' + h.id); }
  }
  assert.ok(moves > 25, 'the random edits should produce moves to check (got ' + moves + ')');
});

test('a snippet never starts or ends with a paragraph mark', () => {
  // a paragraph moved to the end takes the break in front of it along: the break is not part of what the snippet shows
  const [, pa, pb] = PAIRS.find(p => p[0] === 'paragraph moved'), M = E.compare(pa, pb, {}), first = M.hunks.find(h => h.kind === 'move');
  assert.ok(first.b.some(t => M.B.toks[t].kind === E.K.PB), 'the move holds a paragraph break');
  assert.equal(E.textOf(M.B, first.b, 0), 'Bravo paragraph will travel down.');
  const rnd = random(31337);
  let inner = 0;
  for (let run = 0; run < 800; run++) {
    const { a, b, opt } = randomPair(rnd), R = E.compare(a, b, opt);
    for (const h of R.hunks) for (const [D, list] of [[R.A, h.a], [R.B, h.b]]) {
      const s = E.textOf(D, list, 0);
      assert.ok(!/^¶|¶$/.test(s), 'run ' + run + ': ' + JSON.stringify(s));
      if (/\S ¶ \S/.test(s)) inner++;
    }
  }
  assert.ok(inner > 0, 'a mark between two paragraphs of one change is still shown');
});

test('one moved sentence is not called a paragraph, a moved paragraph is', () => {
  const one = E.compare(
    'Agreement\n\nThe goods ship in 30 days.\n\nThis whole paragraph will be removed in the revision. It has two sentences.\n\nSame text here.\n',
    'Agreement\n\nThe goods ship in 30 days.\n\nSame text here.\n\nA brand new closing paragraph was added. It also has two sentences.\n', {});
  assert.deepEqual(one.hunks.filter(h => h.kind === 'move').map(h => h.sub), ['Sentence moved & edited']);
  const [, a, b] = PAIRS.find(p => p[0] === 'paragraph moved');
  assert.deepEqual(E.compare(a, b, {}).hunks.filter(h => h.kind === 'move').map(h => h.sub), ['Paragraph moved']);
});

test('words and paragraphs are counted the way the comparison reads the text', () => {
  assert.deepEqual(E.countDoc('One two.\n\nThree **four** five.\n', {}), { words: 5, paras: 2 });
  assert.deepEqual(E.countDoc('First line\nsecond line\n', { paraMode: 'line' }), { words: 4, paras: 2 });
  assert.equal(E.countWords(EX_A, {}), 141);
  assert.deepEqual(E.countDoc('', {}), { words: 0, paras: 0 });
});

test('a comparison made after counting the words comes out exactly as one made without counting', () => {
  // At each pause in typing, Diffy counts the words of a box and then compares the two texts, and the comparison takes
  // the text as the count read it instead of reading it again (1.1.6). A comparison changes what it reads, so one reading
  // may serve one side of one comparison only, and only for the same text read with the same settings. The reference is
  // a second engine that never counts, and so reads every text afresh.
  const fresh = newEngine(), used = new WeakSet(), isWord = t => t.kind === E.K.W || t.kind === E.K.N;
  // what a comparison shows and gives back: the list, both views, CriticMarkup, and the Final text with every third change
  // accepted, every third rejected and the rest undecided, taken one way and then the other
  const shows = (X, M) => ({
    list: labels(M), stats: { ...M.stats, ms: 0 },
    inline: X.renderUnified(M, { markup: true }), split: X.renderSplit(M, { markup: true }),
    critic: X.critic(M, h => h.ord % 3 === 0 ? 'acc' : h.ord % 3 === 1 ? 'rej' : null),
    final: [true, false].map(pend => X.merge(M, h => h.ord % 3 === 0 ? true : h.ord % 3 === 1 ? false : pend)),
  });
  const count = (text, opt, where) => {
    const D = fresh._t.parseDoc(text, opt);
    assert.deepEqual(E.countDoc(text, opt), { words: D.toks.filter(isWord).length, paras: D.paras.length }, 'the count with ' + JSON.stringify(opt) + where);
  };
  const compare = (a, b, opt, where) => {
    const M = E.compare(a, b, opt);
    where += ', with ' + JSON.stringify(opt);
    assert.ok(M.A !== M.B, 'each side has a reading of its own' + where);
    assert.ok(!used.has(M.A) && !used.has(M.B), 'a reading serves one comparison only' + where);
    used.add(M.A); used.add(M.B);
    assert.deepEqual(shows(E, M), shows(fresh, fresh.compare(a, b, opt)), 'the comparison' + where);
  };
  const [, a, b] = PAIRS.find(p => p[0] === 'Markdown'), [, wa, wb] = PAIRS.find(p => p[0] === 'wrapped email'), o = { paraMode: 'auto', markdown: true, moves: true };
  count(a, o, ''); compare(a, b, o, ': it takes the reading of the original');
  compare(a, b, o, ': the next comparison reads the texts again');
  count(b, o, ''); compare(b, b, o, ': a text compared with itself');
  count(a, o, ''); compare(a, b, { ...o, markdown: false }, ': counted with Markdown, compared without');
  count(wa, o, ''); compare(wa, wb, { ...o, paraMode: 'line' }, ': counted by paragraphs, compared line by line');
  count(a, {}, ''); compare(a, b, {}, ': counted and compared with the engine’s defaults, which differ for Markdown');
  count(a.replace(/\n/g, '\r\n'), o, ''); compare(a, b, o, ': counted with Windows line breaks, compared without');
  count(a, o, ''); count(b, o, ''); compare(a, b, o, ': both texts counted, the revised one last');
  // then counts and comparisons in any order, with settings switched between them
  const rnd = random(116), settings = () => rnd() < 0.1 ? {} : { paraMode: rnd.pick(['auto', 'blank', 'line']), markdown: rnd() < 0.6, moves: rnd() < 0.8 };
  for (let run = 0; run < 150; run++) {
    const p = randomPair(rnd), texts = [p.a, p.b, mutate(p.b, rnd), p.a.replace(/\n/g, '\r\n')];
    let opt = p.opt;
    for (let step = 0; step < 6; step++) {
      const where = ' (run ' + run + ', step ' + step + ')';
      if (rnd() < 0.2) opt = settings();
      for (let c = Math.floor(rnd() * 3); c > 0; c--) count(rnd.pick(texts), rnd() < 0.8 ? opt : settings(), where);
      const x = rnd.pick(texts);
      compare(x, rnd() < 0.15 ? x : rnd.pick(texts), opt, where);
    }
  }
});

test('words of plain letters are read the short way exactly as the full rules read them', () => {
  // Most words of a text are plain letters with a space after them, and those are read without the long pattern that
  // knows web addresses, emails and emoji. The reference is an engine whose short way is closed.
  const short = 'if (j > i && endsWord(s, j))';
  const full = newEngine(code => { assert.ok(code.includes(short), 'the short way, where this test closes it'); return code.replace(short, 'if (false)'); });
  const PIECES = ['word', 'Word', 'a', 'I', 'http', 'https', 'don', 't', 'x.org', ' ', ' ', ' ', '  ', '\n', '\n\n', '\t', '.', '.', ',', ';', ':', '://', '!', '?', '@', '-', '_', '+', '/', "'", '’', '"',
    '(', ')', '[', ']', '<b>', '*', '**', '`', '|', '#', '1', '20', 'é', 'ß', '°C', '¹', '…', '漢字', '👍', chr(0xAD), chr(0x200B), chr(0xA0), chr(0x2028), chr(0xFEFF)];
  const rnd = random(2612);
  for (let run = 0; run < 4000; run++) {
    const text = Array.from({ length: 1 + Math.floor(rnd() * 14) }, () => rnd.pick(PIECES)).join(''), opt = { markdown: rnd() < 0.7 };
    assert.deepEqual(E._t.parseDoc(text, opt), full._t.parseDoc(text, opt), JSON.stringify(text) + ', with ' + JSON.stringify(opt));
  }
});

/* ---------- rendering ---------- */
test('each view comes in pieces, one element each, and is those pieces in a box', () => {
  // the page draws a piece again only when it changed, so a piece must never be two elements, or half of one
  const rnd = random(515);
  for (let run = 0; run < 400; run++) {
    const { a, b, opt } = randomPair(rnd), M = E.compare(a, b, opt), pick = M.hunks.map(() => rnd.pick(['acc', 'rej', undefined])), hid = M.hunks.map(() => rnd() < 0.3);
    const o = { markup: rnd() < 0.5, dec: h => pick[h.id], cls: h => pick[h.id] ? ' ' + pick[h.id] : '', hidden: h => hid[h.id] };
    const inline = E.unifiedParts(M, o), split = E.splitParts(M, o);
    assert.equal(E.renderUnified(M, o), '<div class="uni">' + inline.join('') + '</div>');
    assert.equal(E.renderSplit(M, o), '<div class="split">' + split.join('') + '</div>');
    for (const [name, pieces] of [['p', inline], ['div', split]]) for (const piece of pieces) {
      let depth = 0; const ends = [];
      for (const m of piece.matchAll(/<(\/?)(\w+)[^>]*>/g)) { depth += m[1] ? -1 : 1; if (!depth) ends.push(m.index + m[0].length); }
      assert.ok(piece.startsWith('<' + name + ' '), piece);
      assert.deepEqual(ends, [piece.length], 'one element, closed at its end: ' + piece);
    }
  }
});

test('a phrase that was added or removed is marked in one piece, not word by word', () => {
  const added = E.renderUnified(E.compare('The cat sat.\n', 'The cat quietly and calmly sat.\n', {}), {});
  assert.match(added, /<ins class="i">quietly and calmly<\/ins>/);
  const removed = E.renderUnified(E.compare('The big old grey cat sat.\n', 'The cat sat.\n', {}), {});
  assert.match(removed, /<del class="d">big old grey<\/del>/);
  const split = E.renderSplit(E.compare('The cat sat.\n', 'The cat quietly and calmly sat.\n', {}), {});
  assert.match(split, /<ins class="i">quietly and calmly<\/ins>/);
});

test('Markdown pairs nested marks without crossing different delimiters', () => {
  const pairs = s => E._t.parseDoc(s, { markdown: true }).toks.map(t => t.pair ?? -1);
  assert.deepEqual(pairs('*a *b* c*'), [6, -1, 4, -1, 2, -1, 0, -1]);
  assert.deepEqual(pairs('*a **b* c**'), [4, -1, -1, -1, 0, -1, -1, -1]);
  assert.ok(pairs('*a_ '.repeat(12000)).every(p => p === -1));
});

test('changing the spelling of paired Markdown marks never leaves half a pair', () => {
  for (const n of [1, 2, 3]) for (const inner of ['important', 'First sentence. Second sentence.']) {
    const wrap = c => 'This is ' + c.repeat(n) + inner + c.repeat(n) + '.';
    const a = wrap('*'), b = wrap('_'), M = E.compare(a, b);
    assert.deepEqual(labels(M), ['Markup style']);
    assert.equal(acceptAll(M), b); assert.equal(rejectAll(M), a);
    assert.equal((E.renderUnified(M, { markup: true }).match(/data-h="0"/g) || []).length, 2);
  }
  const M = E.compare('The **old** and **late** fees.', 'The __old__ and __late__ fees.');
  assert.equal(M.order.length, 2);
  assert.equal(E.merge(M, h => h.ord === 0), 'The __old__ and **late** fees.');
});

test('both emphasis marks stay together when words next to either mark also change', () => {
  for (const n of [1, 2, 3]) for (const reverse of [false, true]) {
    const old = '*'.repeat(n), fresh = '_'.repeat(n);
    const text = (verb, mark, noun, when) => 'Please ' + verb + ' ' + mark + noun + mark + ' ' + when + ' as agreed.';
    const a = text('pay', old, 'rent', 'today'), b = text('settle', fresh, 'fees', 'tomorrow');
    const M = reverse ? E.compare(b, a) : E.compare(a, b);
    const style = M.order.map(id => M.hunks[id]).find(h => h.sub === 'Markup style');
    assert.ok(style);
    assert.equal(E.merge(M, h => (h === style) !== reverse), text('pay', fresh, 'rent', 'today'));
    assert.equal(E.merge(M, h => (h !== style) !== reverse), text('settle', old, 'fees', 'tomorrow'));
    for (let mask = 0; mask < 2 ** M.order.length; mask++) {
      const take = h => !!(mask & 1 << h.ord), result = E.merge(M, take);
      assert.match(result, / ([*_]+)(rent|fees)\1 /);
      assert.equal(E.critic(M, h => take(h) ? 'acc' : 'rej'), result);
    }
  }
});

test('emphasis that moves or changes extent stays paired under every combination of decisions', () => {
  const pairs = [
    ['Please **pay** rent today.', 'Please pay fees __today__.'],
    ['Please **pay** rent today.', 'Please __pay rent__ today.'],
    ['Please **pay rent. Sign** today.', 'Please pay __rent. Sign today__.'],
    ['Please **pay rent. Sign** today.', 'Please __pay rent__. Sign today.'],
    ['We **pay** by Friday.', 'We __pay__ and __sign__ by Friday.'],
  ];
  for (const n of [1, 2, 3]) for (const [x, y] of pairs) for (const same of [false, true]) {
    const a = x.replaceAll('**', '*'.repeat(n)), b = y.replaceAll('__', (same ? '*' : '_').repeat(n));
    for (const [from, to] of [[a, b], [b, a]]) {
      const M = E.compare(from, to);
      assert.equal(acceptAll(M), to); assert.equal(rejectAll(M), from);
      assert.ok(M.order.length < 10);
      for (let mask = 0; mask < 2 ** M.order.length; mask++) {
        const take = h => !!(mask & 1 << h.ord), result = E.merge(M, take);
        for (const ch of ['*', '_']) assert.equal((result.split(ch.repeat(n)).length - 1) % 2, 0, result);
        assert.equal(E.critic(M, h => take(h) ? 'acc' : 'rej'), result);
      }
    }
  }
});

test('a bare web address inside emphasis ends before its closing mark and keeps literal path characters', () => {
  for (const scheme of ['HTTPS', 'https', 'HtTp']) for (const n of [1, 2, 3]) {
    const url = scheme + '://example.org/Pay_a*b';
    const draft = mark => 'Read ' + mark + 'this ' + url + mark + ' now.';
    const a = draft('*'.repeat(n)), b = draft('_'.repeat(n)), M = E.compare(a, b);
    assert.deepEqual(labels(M), ['Markup style']);
    assert.equal(E.merge(M, h => h.flags.length > 0), a); assert.equal(acceptAll(M), b);
    for (const t of [a, b]) {
      const change = E.compare(t, t.replace('Pay', 'pay'));
      assert.ok(change.order.some(i => change.hunks[i].flags.includes('link')));
    }
    for (const suffix of ['__', '**']) {
      const literal = url + suffix;
      for (const markdown of [true, false]) {
        const words = E._t.parseDoc('Read ' + literal + ' now.', { markdown }).toks.map(t => t.t);
        assert.ok(words.includes(literal));
      }
    }
  }
});

test('a change that only removes or only adds words says so in its class', () => {
  const cls = (a, b) => /<span class="(h [^"]*)"/.exec(E.renderUnified(E.compare(a, b, {}), {}))[1].split(' ');
  assert.ok(cls('The big cat sat.\n', 'The cat sat.\n').includes('od'));
  assert.ok(cls('The cat sat.\n', 'The big cat sat.\n').includes('oi'));
  const both = cls('The big cat sat.\n', 'The small cat sat.\n');
  assert.ok(!both.includes('od') && !both.includes('oi'));
  assert.ok(cls('Keep this.\n\nDrop this whole paragraph.\n\nKeep that.\n', 'Keep this.\n\nKeep that.\n').includes('od'));
});

test('side by side: a row with no change showing is marked as the same on both sides', () => {
  const M = E.compare(EX_A, EX_B, {});
  const rows = html => [...html.matchAll(/<div class="(row[^"]*)">/g)].map(m => m[1]);
  assert.deepEqual(rows(E.renderSplit(M, {})), ['row same', 'row', 'row', 'row']);
  // with every change filtered out, every row is the same
  assert.deepEqual(new Set(rows(E.renderSplit(M, { cls: () => ' off' }))), new Set(['row same']));
  // a paragraph that exists on one side only gets a row of its own, with a gap on the other side
  const added = E.compare('One stays.\n\nTwo stays.\n', 'One stays.\n\nA new paragraph arrives here.\n\nTwo stays.\n', {});
  assert.deepEqual(rows(E.renderSplit(added, {})), ['row same', 'row gap', 'row same']);
  assert.deepEqual(new Set(rows(E.renderSplit(added, { cls: () => ' off' }))), new Set(['row same', 'row gap same']));
});

/* ---------- where a change is marked, and where its flag dot goes ---------- */
// The first mark of a change carries the class h0: the flag dot is drawn in front of it, and the minimap and the
// keyboard go there. A mark is blank when it holds nothing, or nothing but a space or a line break (an empty .nl).
const marks = html => [...html.matchAll(/<span class="h ([^"]*)" data-h="(\d+)">((?:<(del|ins) class="[di] s">(?:\s|<span class="nl"><\/span>)*<\/\4>)*<\/span>)?/g)]
  .map(m => ({ id: +m[2], first: /\bh0\b/.test(m[1]), flagged: /\bfl\b/.test(m[1]), blank: m[3] !== undefined }));
const columns = html => { const c = { a: '', b: '' }; for (const m of html.matchAll(/<div class="cell (a|b)[^"]*">([\s\S]*?)<\/div>/g)) c[m[1]] += m[2]; return c; };
// ends: how many ends of a move the view shows. Inline shows both, and each has a first mark; a column shows one.
function checkMarks(M, list, where, ends) {
  const firsts = new Map();
  for (const m of list) {
    // (a blank mark may come first: the line break a change opens with on one side only stands in a mark in front of it)
    if (!firsts.has(m.id)) { if (m.blank) continue; assert.ok(m.first, where + ': change ' + m.id + ' has marks before its first one'); firsts.set(m.id, 0); }
    if (m.first) firsts.set(m.id, firsts.get(m.id) + 1);
    assert.ok(!(m.first && m.blank), where + ': change ' + m.id + ' starts with a mark that holds no words');
  }
  for (const [id, n] of firsts) assert.equal(n, M.hunks[id].kind === 'move' ? ends : 1, where + ': first marks of change ' + id);
}

test('side by side: each column puts the flag dot on the first words of a change', () => {
  const M = E.compare(EX_A, EX_B, {}), col = columns(E.renderSplit(M, {}));
  const dots = html => marks(html).filter(m => m.first && m.flagged).map(m => label(M.hunks[m.id]));
  const flagged = M.order.map(id => M.hunks[id]).filter(h => h.flags.length);
  // a flagged change has a dot in each column where it has words: "probably" was only removed and "not" only added,
  // so each of those has one dot, and the others have two (the date changed in the moved sentence too)
  assert.deepEqual(dots(col.a).sort(), flagged.filter(h => h.a.length).map(label).sort());
  assert.deepEqual(dots(col.b).sort(), flagged.filter(h => h.b.length).map(label).sort());
  assert.ok(!dots(col.a).includes('Added [polarity]') && !dots(col.b).includes('Removed [tone]') && dots(col.a).includes('Reworded [polarity]') && dots(col.b).includes('Reworded [polarity]'));
  // the dot of the moved "A public meeting…" once sat in front of "The committee will approve", which hadn't changed
  assert.ok(!marks(col.a).some(m => m.blank) && !marks(col.b).some(m => m.blank), 'no mark without words');
  assert.match(col.a, /<p[^>]*>The committee will approve/);
});

test('an edit made to moved text is a change of its own, decided apart from the move', () => {
  const M = E.compare(EX_A, EX_B, {}), mv = M.hunks.find(h => h.kind === 'move'), ed = M.hunks[M.order[M.order.indexOf(mv.id) + 1]];
  assert.deepEqual([label(mv), label(ed), ed.finfo[0][1]], ['Sentence moved & edited', 'Reworded [number]', '“4” → “14”']);
  // the move decides where the sentence stands, the edit what its date is
  const end = (m, e) => E.merge(M, h => h === mv ? m : h === ed ? e : true).trim().split('\n').pop();
  const meeting = n => 'A public meeting is scheduled for March ' + n + ', and everyone is welcome to attend.', rest = 'The committee will not approve the funding unless the community supports it. Volunteers have already offered to paint the railings.';
  assert.equal(end(true, true), meeting(14) + ' ' + rest);
  assert.equal(end(true, false), meeting(4) + ' ' + rest);
  assert.equal(end(false, true), rest + ' ' + meeting(14));
  assert.equal(end(false, false), rest + ' ' + meeting(4));
  // inline, the edit is drawn where the sentence stands: at its new place, or at its old one once the move is rejected
  const at = dec => { const html = E.renderUnified(M, { dec }); return html.indexOf('<ins class="i">14</ins>') > html.indexOf('paint the railings') ? 'old' : 'new'; };
  assert.equal(at(() => undefined), 'new');
  assert.equal(at(h => h === mv ? 'acc' : undefined), 'new');
  assert.equal(at(h => h === mv ? 'rej' : undefined), 'old');
  // CriticMarkup: an open move is one suggestion at each place, its open edit taken at the new one and refused at the
  // old one; once the move is decided, the edit is a suggestion of its own where the sentence stands
  const note = '; Numbers & dates: “4” → “14”<<}', cm = E.critic(M, () => null);
  // (the space between the moved sentence and the one it now stands in front of comes and goes with it)
  assert.ok(cm.includes('\n\n{++' + meeting(14) + ' ++}{>>moved here' + note + 'The committee') && cm.includes('{-- ' + meeting(4) + '--}{>>moved from here' + note), cm);
  const kept = E.critic(M, h => h === mv ? 'acc' : null);
  assert.ok(kept.includes('\n\nA public meeting is scheduled for March {~~4~>14~~}') && !kept.includes('railings. A public'), kept);
});

test('negations changed in two places of a sentence are two changes, each flagged', () => {
  // Joining them (tried in 1.0.4, taken out again) kept a reader from deciding two independent negations apart, as in
  // "may not keep pets and may not sublet", and made one change of two places in the sentence.
  assert.deepEqual(read('The committee will approve the funding if the community supports it.', 'The committee will not approve the funding unless the community supports it.'), ['Added [polarity]', 'Reworded [polarity]']);
  assert.deepEqual(read('The tenant may keep pets and may sublet the flat.', 'The tenant may not keep pets and may not sublet the flat.'), ['Added [polarity]', 'Added [polarity]']);
});

test('a negation that now negates another word is flagged', () => {
  // the same words in another order: harmless when a clause moved with its "not", not when the "not" changed words
  const M = E.compare('The tenant may not sublet, and the landlord must repair the roof.\n', 'The tenant may sublet, and the landlord must not repair the roof.\n', {});
  assert.deepEqual(labels(M), ['Word order [polarity]']);
  assert.equal(M.hunks[M.order[0]].finfo[0][1], 'Negation moved: “not sublet” → “not repair”');
  assert.deepEqual(read('You cannot leave, and we can stay.', 'You can leave, and we cannot stay.'), ['Word order [polarity]']);
  assert.deepEqual(read('On Monday, the board did not approve the budget.', 'The board did not approve the budget on Monday.'), ['Word order', 'Capitalization']);
});

test('a hidden character inside a word is a change of that character, not of the word', () => {
  const ZWSP = String.fromCharCode(0x200b), SHY = String.fromCharCode(0xad);
  // "today" with a zero-width space in it was read as the date word removed: a false "Numbers & dates" flag
  const M = E.compare('Meet today at noon.\n', 'Meet to' + ZWSP + 'day at noon.\n', {});
  assert.deepEqual(labels(M), ['Hidden character added [lookalike]']);
  assert.equal(acceptAll(M), 'Meet to' + ZWSP + 'day at noon.\n'); assert.equal(rejectAll(M), 'Meet today at noon.\n');
  assert.deepEqual(read('The infor' + SHY + 'mation is here.', 'The information is here.'), ['Hidden character removed [lookalike]']);
  // a look-alike address and a hidden character are two changes, each flagged for what it is
  assert.deepEqual(read('Send it to paypal.com today.', 'Send it to pаypal.com to' + ZWSP + 'day.'), ['Reworded [lookalike, link]', 'Hidden character added [lookalike]']);
  // a word that really changed keeps its flags, and the hidden character in it is flagged too
  assert.deepEqual(read('Meet today.', 'Meet to' + ZWSP + 'morrow.'), ['Reworded [number, lookalike]']);
});

test('a raised or lowered figure after a figure is part of the number: €10⁶ → €106 is a changed figure, not typography', () => {
  const sup = c => String.fromCharCode({ 2: 0xB2, 6: 0x2076 }[c]), sub2 = String.fromCharCode(0x2082);
  // (it was filed as typography, which the Default filters hide: a million became 106 under "Same wording")
  const M = E.compare('The approved budget is €10' + sup(6) + '.\n', 'The approved budget is €106.\n', {});
  assert.deepEqual([labels(M), M.hunks[M.order[0]].finfo[0][1]], [['Reworded [number]'], '“10' + sup(6) + '” → “106”']);
  assert.equal(acceptAll(M), 'The approved budget is €106.\n'); assert.equal(rejectAll(M), 'The approved budget is €10' + sup(6) + '.\n');
  assert.deepEqual(read('We need 10' + sup(2) + ' units.', 'We need 102 units.'), ['Reworded [number]']);
  assert.deepEqual(read('The budget is 106 euros.', 'The budget is 10' + sup(6) + ' euros.'), ['Reworded [number]']);
  assert.deepEqual(read('Write 10' + sub2 + ' here.', 'Write 102 here.'), ['Reworded [number]']);
  // a hidden character between the figure and its power is a change of that character only, and hides no power
  const ZWSP = String.fromCharCode(0x200b);
  assert.deepEqual(read('Use 10' + ZWSP + sup(6) + ' units.', 'Use 10' + sup(6) + ' units.'), ['Hidden character removed [lookalike]']);
  assert.deepEqual(read('Use 10' + ZWSP + sup(6) + ' units.', 'Use 10' + ZWSP + '6 units.'), ['Reworded [number]']);
  // after a letter it is a unit, a formula or a footnote mark, and the same either way
  assert.deepEqual(read('The room is 12 m' + sup(2) + '.', 'The room is 12 m2.'), ['Typography']);
  assert.deepEqual(read('Pour the H' + sub2 + 'O in.', 'Pour the H2O in.'), ['Typography']);
  assert.deepEqual(read('The court agreed' + String.fromCharCode(0xB9) + ' at once.', 'The court agreed1 at once.'), ['Typography']);
});

test('a change\'s context starts with "…" only when its paragraph goes on further back', () => {
  const M = E.compare(EX_A, EX_B, {}), ctx = sub => E.contextBefore(M, M.hunks.find(h => E.textOf(M.B, h.b, 0) === sub), 4);
  assert.equal(ctx('Marta'), 'Dr.');
  assert.equal(ctx('15'), '…repairs would cost roughly');
});

test('inline: the space in front of a move, or of a respelled word, stays outside its mark', () => {
  const M = E.compare(EX_A, EX_B, {}), html = E.renderUnified(M, {});
  // the space in front of a move stays outside its mark, so the dot and the tag don't sit against the sentence before
  assert.match(html, /paint the railings\. <span class="h [^"]*\bmv\b[^"]*\bh0\b/);
  // and a respelled word keeps the space before it outside its mark too
  assert.match(html, /expect the <span class="h c-spelling [^"]*"[^>]*><del class="d">colo<\/del>/);
});

function ledger(down, entry) {
  const line = 'Quarterly bicycle storage ' + entry;
  const rest = ['Office supplies\t80', 'Printing and postage\t60', 'Utilities\t45'];
  return ['Item\tDebit\tCredit', ...(down ? [...rest, line] : [line, ...rest])].join('\n');
}

test('a moved row keeps the chosen column when its preceding word is decided separately', () => {
  const row = (word, tabs, down) => ledger(down, word + tabs + '500');
  for (const gap of ['\t', ' ']) for (const reverse of [false, true]) {
    const src = row('rent', gap, false), dst = row('fee', '\t\t', true);
    const M = reverse ? E.compare(dst, src) : E.compare(src, dst);
    assert.equal(M.order.length, 2);
    const move = M.hunks.find(h => h.kind === 'move');
    assert.ok(move);
    for (const down of [false, true]) for (const fee of [false, true]) {
      const pick = h => (h === move ? down : fee) !== reverse;
      const expected = row(fee ? 'fee' : 'rent', down ? '\t\t' : gap, down);
      assert.equal(E.merge(M, pick), expected);
      assert.equal(E.critic(M, h => pick(h) ? 'acc' : 'rej'), expected);
    }
  }
});

test('a moved cell keeps its separator exactly once, independently of its first word or symbol', () => {
  const row = (down, gap, value) => ledger(down, 'rent' + gap + value + '\tDue');
  for (const [old, next] of [
    ['500', '-500'], ['500', '+500'], ['500', '−500'], ['$500', '-$500'],
    ['500', 'USD 500'], ['500', '(500)'], ['500', '**500**'], ['500', '600'],
    ['USD 500', 'EUR 600'], ['paid', 'partly paid'], ['500', '500 USD'],
  ]) for (const [before, gap] of [['\t', '\t'], ['\t', '\t\t'], ['\t', ' \t\t '], [' ', '\t\t']]) for (const reverse of [false, true]) {
    const a = row(false, before, old), b = row(true, gap, next);
    const m = reverse ? E.compare(b, a) : E.compare(a, b);
    const move = m.hunks.find(h => h.kind === 'move');
    assert.ok(move, JSON.stringify([old, next, gap]));
    // Build the answer from cells, without using the comparison as an oracle.
    for (const down of [true, false]) for (const edit of [true, false]) {
      const pick = h => (h === move ? down : edit) !== reverse;
      const expected = row(down, down ? gap : before, edit ? next : old);
      assert.equal(E.merge(m, pick), expected);
      assert.equal(E.critic(m, h => pick(h) ? 'acc' : 'rej'), expected);
    }
  }
});

test('three decisions keep the label, the position of a cell and its contents independent', () => {
  const row = (down, fee, value) => ledger(down, (fee ? 'fee' : 'rent') + (down ? '\t\t' : '\t') + value);
  for (const next of ['USD 500', '-500', '500.00', '600']) for (const reverse of [false, true]) {
    const a = row(false, false, '500'), b = row(true, true, next);
    const m = reverse ? E.compare(b, a) : E.compare(a, b);
    const changes = m.order.map(i => m.hunks[i]), move = changes.find(h => h.kind === 'move');
    const label = changes.find(h => h !== move && h.a.some(i => m.A.toks[i].t === (reverse ? 'fee' : 'rent')));
    assert.ok(move && label); assert.equal(changes.length, 3);
    for (const down of [false, true]) for (const fee of [false, true]) for (const value of [false, true]) {
      const pick = h => (h === move ? down : h === label ? fee : value) !== reverse;
      const dec = h => pick(h) ? 'acc' : 'rej', expected = row(down, fee, value ? next : '500');
      assert.equal(E.merge(m, pick), expected);
      assert.equal(E.critic(m, dec), expected);
      for (const draw of [E.renderUnified, E.renderSplit]) {
        assert.deepEqual((draw(m, { dec }).match(/⇥+/g) || []).sort(), ['⇥', '⇥⇥']);
      }
    }
  }
});

test('editing adjacent values in a moved row cannot carry a sign across a cell boundary', () => {
  const row = (down, debit, credit) => ledger(down, 'rent\t' + (debit ? '500 USD' : 'USD -500') + '\t' + (credit ? '-100' : '100'));
  const m = E.compare(row(false, false, false), row(true, true, true));
  assert.equal(m.order.length, 3);
  for (const draw of [E.renderUnified, E.renderSplit]) assert.doesNotMatch(draw(m, {}), /⇥/);
  for (const down of [false, true]) for (const debit of [false, true]) for (const credit of [false, true]) {
    const pick = h => h.kind === 'move' ? down : h.sub === 'Sign added' ? credit : debit;
    assert.equal(E.merge(m, pick), row(down, debit, credit));
    assert.equal(E.critic(m, h => pick(h) ? 'acc' : 'rej'), row(down, debit, credit));
  }
});

test('filling an empty cell in a moved row leaves the next cell in place', () => {
  const row = (down, fill) => ledger(down, 'rent\t' + (fill ? '40' : '') + '\t$500');
  for (const reverse of [false, true]) {
    const m = E.compare(row(reverse, reverse), row(!reverse, !reverse));
    assert.equal(m.order.length, 2);
    for (const down of [false, true]) for (const fill of [false, true]) {
      const pick = h => (h.kind === 'move' ? down : fill) !== reverse;
      assert.equal(E.merge(m, pick), row(down, fill));
      assert.equal(E.critic(m, h => pick(h) ? 'acc' : 'rej'), row(down, fill));
    }
  }
});

test('a tab added before, inside or after a replacement shows with that change in both marked views', () => {
  for (const [x, y] of [['500', '600'], ['DUE', 'Due'], ['colour', 'color']]) {
    const row = s => 'Item\tDebit\tCredit\nRent\t' + s + '\tPaid';
    const a = row(x), b = row(y);
    for (const render of [E.renderUnified, E.renderSplit]) {
      const marks = M => [...render(M, {}).matchAll(/class="wsm">([^<]+)</g)].map(m => m[1]);
      assert.deepEqual(marks(E.compare(a, b)), []);
      for (const moved of [row('\t' + y), row(y + '\t')]) for (const [old, revised] of [[a, moved], [moved, a]]) {
        const M = E.compare(old, revised);
        // A separator after a case-only edit has its own spacing decision.
        assert.equal(M.order.length, x === 'DUE' && moved === row(y + '\t') ? 2 : 1);
        assert.ok(marks(M).join(' ').includes('⇥⇥'), render(M, {}));
        assert.equal(acceptAll(M), revised); assert.equal(rejectAll(M), old);
        assert.equal(E.critic(M, () => 'acc'), revised);
        assert.equal(E.critic(M, () => 'rej'), old);
      }
      assert.ok(marks(E.compare(row('500\t100'), row('600\t\t200'))).join(' ').includes('⇥⇥'));
    }
  }
});

test('a change is first marked where its words are, in every view, on random edits', () => {
  const rnd = random(2024);
  for (let run = 0; run < 1000; run++) {
    const { a, b, opt } = randomPair(rnd), M = E.compare(a, b, opt), col = columns(E.renderSplit(M, { markup: true }));
    checkMarks(M, marks(E.renderUnified(M, { markup: true })), 'run ' + run + ', inline', 2);
    for (const side of ['a', 'b']) {
      checkMarks(M, marks(col[side]), 'run ' + run + ', side by side, column ' + side, 1);
      assert.ok(!marks(col[side]).some(m => m.blank), 'run ' + run + ', side by side, column ' + side + ': a mark without words');
    }
  }
});

/* ---------- reading the edits: what gets flagged, and what it is called ---------- */
const read = (a, b) => labels(E.compare(a + '\n', b + '\n', {}));
const sentences = text => E._t.parseDoc(text, {}).units.filter(u => u.kind === 's').length;

test('a word changed next to a number is not a changed number', () => {
  assert.deepEqual(read('In 2019 a study found that sales rose by 5 in March.', 'In 2019 the study found that sales rose by 5 during March.'), ['Reworded', 'Reworded']);
  assert.deepEqual(read('I am 5 years old.', 'I was 5 years old.'), ['Word form']);
  assert.deepEqual(read('It costs USD 500 a month.', 'It costs USD 600 a month.'), ['Reworded [number]']);
  assert.deepEqual(read('Take 5 mg daily.', 'Take 5 g daily.'), ['Reworded [number]']);
});

test('a.m. and p.m. are part of the time', () => {
  assert.deepEqual(read('Come at 5 p.m. on Friday.', 'Come at 5 a.m. on Friday.'), ['Reworded [number]']);
});

test('an address with digits in it is a link, not a number', () => {
  assert.deepEqual(read('See https://example.com/terms for details.', 'See https://example.com/terms-2026 for details.'), ['Reworded [link]']);
});

test('case matters in a bare link path, query or fragment', () => {
  const link = part => 'See https://example.org/' + part + ' for details.';
  for (const part of ['Pay', 'bill?account=A1', 'terms#Section']) {
    const M = E.compare(link(part), link(part.toLowerCase()));
    assert.deepEqual(M.hunks[M.order[0]].flags, ['link']);
    assert.equal(rejectAll(M), link(part)); assert.equal(acceptAll(M), link(part.toLowerCase()));
  }
  assert.deepEqual(flagsOf(link('Pay'), link('Pay').replace('example', 'EXAMPLE')), []);
});

test('a web address stays one link with any capitalization of its protocol', () => {
  for (const protocol of ['HTTP', 'Https', 'hTtP', 'HTTPS']) for (const part of ['/Pay', '?bill=A1', '#Section']) {
    const url = protocol + '://example.org' + part, a = 'See ' + url + ' for details.';
    const M = E.compare(a, a.replace(part, part.toLowerCase()));
    assert.equal(M.order.length, 1);
    assert.deepEqual(M.hunks[M.order[0]].flags, ['link']);
    assert.ok(M.A.toks.some(t => t.t === url));
    assert.deepEqual(flagsOf(a, a.replace(protocol, protocol.toLowerCase()).replace('example', 'EXAMPLE')), []);
  }
});

test('the same amount written another way is a number format, with words or symbols', () => {
  assert.deepEqual(read('It is 12% of revenue.', 'It is 12 percent of revenue.'), ['Number format']);
  assert.deepEqual(read('The fee is $1,500.00 a month.', 'The fee is $1500 a month.'), ['Number format']);
});

test('"No." ends a sentence unless a number follows; "sat." is a word, "Sat." a day', () => {
  assert.equal(sentences('Did it work? No. He left early.'), 3);
  assert.equal(sentences('See No. 7 for details.'), 1);
  assert.equal(sentences('The cat sat. The dog ran.'), 2);
  assert.equal(sentences('We meet on Sat. 5 June. Bring fig. 3 with you.'), 2);
  assert.equal(sentences('Dr. Okafor met Mr. Smith at 5 p.m. today.'), 1);
});

test('the first word of a sentence is a name only with support', () => {
  assert.deepEqual(read('Customers may cancel at any time.', 'Clients may cancel at any time.'), ['Reworded']);
  assert.deepEqual(read('1. Boil the water first.', '1. Heat the water first.'), ['Reworded']);
  // support: the same word capitalized in mid-sentence, or a capitalized word right after it
  const M = E.compare('Maria signed it. Then we thanked Maria for it.\n', 'Marta signed it. Then we thanked Maria for it.\n', {});
  assert.deepEqual(labels(M), ['Look-alike word [name, lookalike]']);
  assert.equal(M.hunks[M.order[0]].finfo[0][1], '“Maria” → “Marta”');
  assert.deepEqual(read('New York was chosen.', 'New Jersey was chosen.'), ['Reworded [name]']);
});

test('dashes and quotes set differently are typography, not spelling', () => {
  assert.deepEqual(read('He left -- quickly.', 'He left — quickly.'), ['Dash style']);
  assert.deepEqual(read('He said "wait" twice.', 'He said “wait” twice.'), ['Quote style', 'Quote style']);
});

test('a clause moved inside a sentence is one change in word order', () => {
  const a = 'On Monday, the board approved the budget.\n', b = 'The board approved the budget on Monday.\n';
  const M = E.compare(a, b, {});
  assert.deepEqual(labels(M), ['Word order', 'Capitalization']);
  assert.equal(acceptAll(M), b);
  assert.equal(rejectAll(M), a);
  // each change can still be decided on its own
  const order = M.hunks.find(h => h.cat === 'order');
  assert.equal(E.merge(M, h => h === order), 'the board approved the budget on Monday.\n');
});

test('a sentence replaced word for word is called rewritten', () => {
  assert.deepEqual(read('Our team worked hard to finish the project before the deadline despite many setbacks.',
    'Despite numerous obstacles, the project was completed on schedule thanks to the team\'s dedication.'), ['Sentence rewritten [scope]']);
  assert.ok(!read('Yes, we agree.', 'No, we refuse.').some(l => l.startsWith('Sentence rewritten')), 'a three-word sentence is not a rewrite');
});

test('a reordered list item is a move, and the new numbers are numbering', () => {
  // one item changed places; the other stayed and was renumbered. A moved item's own new number is not an edit to it.
  assert.deepEqual(read('1. Wash the rice.\n2. Boil the water.\n3. Add salt.', '1. Wash the rice.\n2. Add salt.\n3. Boil the water.'), ['Paragraph moved', 'Numbering']);
});

/* ---------- lining up: which sentence is compared with which ---------- */
test('a paragraph added among edited paragraphs does not shift the ones after it', () => {
  // paragraph breaks used to be lined up by position: every paragraph after the new one was compared with the wrong
  // one, or reported as moved
  assert.deepEqual(read(
    'Alpha project starts in spring and needs two engineers.\n\nBravo project is on hold until the budget is approved.\n\nCharlie project ships next week to the first customer.',
    'Zulu project was added after the last review meeting.\n\nAlpha project starts in summer and needs two engineers.\n\nBravo project is on hold until the new budget is approved.\n\nCharlie project ships next week to the first buyer.'),
  ['Paragraph added', 'Reworded', 'Added', 'Reworded']);
});

test('a sentence whose words were only respelled is not rewritten', () => {
  // few whole words are shared, so the sentences are matched by their letters; each fix is then a change of its own
  const us = read('The organisation analysed the colour of the programme. The centre recognised the defence of the labour council.',
    'The organization analyzed the color of the program. The center recognized the defense of the labor council.');
  assert.deepEqual(us, Array(8).fill('UK/US spelling'));
  assert.deepEqual(read('The comittee recieved it on Wendesday. Its definately a seperate enviroment.', 'The committee received it on Wednesday. It\'s definitely a separate environment.'),
    ['Spelling', 'Spelling', 'Spelling', 'Commonly confused', 'Spelling', 'Spelling', 'Spelling']);
  // a sentence that really was rewritten still is, and a reworded phrase is not cut up into look-alike pairs
  assert.deepEqual(read('Our team worked hard to finish the project before the deadline despite many setbacks.',
    'Despite numerous obstacles, the project was completed on schedule thanks to the team\'s dedication.'), ['Sentence rewritten [scope]']);
  assert.deepEqual(read('We need to make it work today.', 'We need to take it away today.'), ['Reworded']);
});

/* ---------- clause and list numbers ---------- */
const CLAUSES = ['The Supplier shall deliver the Goods.', 'Risk passes to the Buyer on delivery.', 'Title passes to the Buyer on payment.', 'The Buyer shall inspect the Goods.'];
const numbered = (list, fmt) => list.map((s, i) => fmt(i + 1) + ' ' + s).join('\n\n');
const withNew = CLAUSES.slice(0, 1).concat('The Supplier shall give notice of each delivery.', CLAUSES.slice(1));

test('a clause added to a numbered text is one addition and one renumbering', () => {
  const styles = [n => '3.' + n, n => n + '.', n => n + ')', n => '(' + 'abcdefg'[n - 1] + ')', n => '(' + ['i', 'ii', 'iii', 'iv', 'v'][n - 1] + ')', n => 'Article ' + n + '.', n => '§ ' + n];
  for (const fmt of styles) for (const markdown of [true, false]) {
    const M = E.compare(numbered(CLAUSES, fmt) + '\n', numbered(withNew, fmt) + '\n', { markdown }), where = fmt(2) + (markdown ? '' : ', Markdown off');
    // (the new clause is flagged for its words: "shall", "each", "Supplier")
    assert.deepEqual(labels(M), ['Paragraph added [modal, scope, name]', 'Numbering'], where);
    const h = M.hunks[M.order[1]];
    assert.equal(h.places, 3, where + ': the three clauses after the new one');
    assert.deepEqual([h.tier, h.flags.length], ['mech', 0], where + ': never a changed figure');
    assert.equal(acceptAll(M), numbered(withNew, fmt) + '\n', where);
    assert.equal(rejectAll(M), numbered(CLAUSES, fmt) + '\n', where);
    // taking the new clause while leaving the old numbers is possible, and gives what it says
    assert.equal(E.merge(M, x => x !== h), numbered(withNew, fmt).replace(fmt(3), fmt(2)).replace(fmt(4), fmt(3)).replace(fmt(5), fmt(4)) + '\n', where);
  }
});

test('a figure is not taken for a clause number', () => {
  // a reference in the text, a figure a paragraph opens with, and a decimal that only looks like "3.5"
  assert.deepEqual(read('The fee in clause 4.2 applies. See Section 8 and Schedule 1.', 'The fee in clause 4.3 applies. See Section 9 and Schedule 2.'),
    ['Reworded [number]', 'Reworded [number]', 'Reworded [number]']);
  assert.deepEqual(read('12 members voted for the motion.\n\n30 days later it passed.', '15 members voted for the motion.\n\n60 days later it passed.'), ['Reworded [number]', 'Reworded [number]']);
  assert.deepEqual(read('3.5 million people live here.\n\n3.6 million live there.', '3.6 million people live here.\n\n3.7 million live there.'), ['Reworded [number]', 'Reworded [number]']);
  // one numbered paragraph alone is not a list
  assert.deepEqual(read('3.1 The Supplier shall deliver the Goods.', '4.1 The Supplier shall deliver the Goods.'), ['Reworded [number]']);
});

test('tenancy dates stay separate when clause numbers are accepted or rejected', () => {
  const clauses = CLAUSES.slice(0, 3);
  const draft = (numbered, dates) => clauses.map((s, i) => (numbered ? (i + 1) + '. ' : '') + s)
    .concat('Dates', (dates[0] || '') + 'Start of tenancy', (dates[1] || '') + 'End of tenancy').join('\n\n') + '\n';
  for (const markdown of [true, false]) for (const dates of [['01.01.24 ', '01.01.25 '], ['1.1.24 ', '1.1.25 '], ['12.11.24 ', '12.11.25 ']]) {
    const a = draft(false, []), b = draft(true, dates);
    for (const reverse of [false, true]) {
      const M = E.compare(reverse ? b : a, reverse ? a : b, { markdown }), changes = M.order.map(id => M.hunks[id]);
      assert.equal(changes.length, 3);
      assert.equal(changes[0].places, 3);
      assert.deepEqual(changes.slice(1).map(h => h.flags), [['number'], ['number']]);
      assert.equal(E.merge(M, h => !!h.numbering === reverse), draft(false, dates));
      assert.equal(E.merge(M, h => !!h.numbering !== reverse), draft(true, []));
      assert.equal(E.merge(M, h => (h === changes[1]) !== reverse), draft(false, dates.slice(0, 1)));
    }
  }
  // A run of genuine subclauses can cross from one digit to two.
  const M = E.compare(clauses.join('\n\n'), numbered(clauses, n => '5.4.' + (8 + n)));
  assert.deepEqual(labels(M), ['Numbering']);
  assert.equal(M.hunks[M.order[0]].places, 3);
});

test('an earlier list with the same prefix cannot turn tenancy dates into automatic numbers', () => {
  const draft = (list, dates) => [list ? '1.1.1 The tenant signs.' : 'The tenant signs.', list ? '1.1.2 The owner pays.' : 'The owner pays.',
    'Dates', (dates ? '1.1.24 ' : '') + 'Start of tenancy', (dates ? '1.1.25 ' : '') + 'End of tenancy'].join('\n\n');
  for (const reverse of [false, true]) {
    const M = E.compare(draft(reverse, reverse), draft(!reverse, !reverse));
    assert.deepEqual(labels(M), ['Numbering', ...Array(2).fill((reverse ? 'Removed' : 'Added') + ' [number]')]);
    assert.equal(E.merge(M, h => !!h.numbering === reverse), draft(false, true));
    assert.equal(E.merge(M, h => !!h.numbering !== reverse), draft(true, false));
  }
  const items = Array.from({ length: 18 }, (_, k) => 'The tenant signs item ' + (k + 1) + '.');
  const M = E.compare(items.join('\n\n'), numbered(items, n => '1.1.' + (n + 7)));
  assert.deepEqual(labels(M), ['Numbering']); assert.equal(M.hunks[M.order[0]].places, items.length);
  const nested = '5.4.9 Terms\n\n5.4.9.1 Scope\n\n5.4.9.2 Conditions\n\n5.4.10 Remedies\n\nThe buyer pays.\n\n5.4.11 Notice';
  assert.deepEqual(read(nested.replace(/^[\d.]+ /gm, ''), nested), ['Numbering']);
});

test('dates below a heading stay separate even when their years continue the previous clause numbers', () => {
  for (const year of [10, 24]) for (const heading of ['## Tenancy dates', '## 3.1 Tenancy dates', '<h3>Tenancy dates</h3>', 'Tenancy dates\n===']) {
    const text = (numbers, dates) => {
      const prefix = n => '1.1.' + n + ' ';
      const terms = Array.from({ length: year - 8 }, (_, i) => (numbers ? prefix(i + 8) : '') + 'The tenant signs item ' + (i + 8) + '.');
      return [...terms, heading, (dates ? prefix(year) : '') + 'Start of tenancy', (dates ? prefix(year + 1) : '') + 'End of tenancy'].join('\n\n');
    };
    for (const reverse of [false, true]) {
      const M = E.compare(text(reverse, reverse), text(!reverse, !reverse));
      assert.equal(E.merge(M, h => !!h.numbering === reverse), text(false, true));
      assert.equal(E.merge(M, h => !!h.numbering !== reverse), text(true, false));
      assert.equal(M.order.filter(id => M.hunks[id].flags.includes('number')).length, 2);
    }
  }
  const outline = '## 5.4.9 Scope\n\n## 5.4.10 Payment\n\n## 5.4.11 Notice';
  assert.deepEqual(read(outline.replace(/[\d.]+ /g, ''), outline), ['Numbering']);
});

test('single and blank line breaks put the same boundary between clause numbers and tenancy dates', () => {
  for (const gap of ['\n', '\n\n']) for (const between of ['\n', '\n\n']) for (const markdown of [true, false]) {
    const text = (number, dates) => (number ? '1.1.8 ' : '') + 'The tenant signs.\n\n' + (number ? '1.1.9 ' : '') +
      'The owner pays.\n\nTenancy dates' + gap + (dates ? '1.1.10 ' : '') + 'Start of tenancy' + between + (dates ? '1.1.11 ' : '') + 'End of tenancy';
    for (const reverse of [false, true]) {
      const M = E.compare(text(reverse, reverse), text(!reverse, !reverse), { markdown });
      assert.equal(E.merge(M, h => !!h.numbering === reverse), text(false, true));
      assert.equal(E.merge(M, h => !!h.numbering !== reverse), text(true, false));
      assert.equal(M.order.filter(id => M.hunks[id].flags.includes('number')).length, 2);
    }
  }
});

test('a long numbered text with one clause added stays two changes', () => {
  const list = Array.from({ length: 60 }, (_, i) => 'Clause about item ' + (i * 7 % 13) + ' and matter ' + i + ' stays as it was.');
  const longer = list.slice(0, 4).concat('A new clause goes in here.', list.slice(4));
  const M = E.compare(numbered(list, n => n + '.') + '\n', numbered(longer, n => n + '.') + '\n', {});
  assert.deepEqual(labels(M), ['Paragraph added', 'Numbering']);
  assert.equal(M.hunks[M.order[1]].places, 56);
});

test('a pasted heading separates dates from clauses even without Markdown formatting', () => {
  for (const markdown of [true, false]) for (const heading of ['## Tenancy dates', 'Tenancy dates', 'Dates', 'Dates of Tenancy']) {
    const clauses = '1.1.8 The tenant signs.\n\n1.1.9 The owner pays.\n\n';
    const dates = heading + '\n\n1.1.10 Start of tenancy\n\n1.1.11 End of tenancy';
    const plain = s => s.replace(/^[\d.]+ /gm, '');
    const M = E.compare(plain(clauses + dates), clauses + dates, { markdown });
    assert.equal(E.merge(M, h => !h.numbering), plain(clauses) + dates);
    assert.equal(M.order.length, 3);
    const sequence = clauses + '1.1.9.1 Scope\n\nThe buyer pays.\n\n1.1.10 Notice';
    assert.deepEqual(labels(E.compare(plain(sequence), sequence, { markdown })), ['Numbering']);
  }
});

test('clause numbers that only one draft has are one change, as when a Word file meets its own PDF', () => {
  const plain = CLAUSES.join('\n\n') + '\n', about = M => M.order.map(id => { const h = M.hunks[id]; return [h.sub, h.numbering, h.places, h.tier, h.flags.length]; });
  for (const fmt of [n => n + '.', n => '1.' + n, n => '1.' + n + '.', n => n + ')', n => '(' + 'abcd'[n - 1] + ')', n => '[' + n + ']']) for (const markdown of [true, false]) {
    const own = numbered(CLAUSES, fmt) + '\n', where = fmt(2) + (markdown ? '' : ', Markdown off');
    for (const [a, b, side] of [[plain, own, 'b'], [own, plain, 'a']]) {
      const M = E.compare(a, b, { markdown });
      assert.deepEqual(about(M), [['Numbering', side, 4, 'mech', 0]], where);
      assert.equal(acceptAll(M), b, where); assert.equal(rejectAll(M), a, where);
    }
  }
  // numbers that changed and numbers that were added are two decisions
  const mixed = ['4. ' + CLAUSES[0], '5. ' + CLAUSES[1], CLAUSES[2], CLAUSES[3]].join('\n\n') + '\n';
  assert.deepEqual(about(E.compare(mixed, numbered(CLAUSES, n => n + '.') + '\n', {})), [['Numbering', 'both', 2, 'mech', 0], ['Numbering', 'b', 2, 'mech', 0]]);
  // a clause that moved, and has a number in one draft only, was not edited on the way
  assert.deepEqual(read(CLAUSES.join('\n\n'), numbered([CLAUSES[3], ...CLAUSES.slice(0, 3)], n => '(' + 'abcd'[n - 1] + ')')).sort(), ['Numbering', 'Paragraph moved']);
  // the mark of a footnote that was added is no such number, and neither is a word or a figure beside one
  assert.deepEqual(read('The fee is due.[1] The rent is low. The bill was paid.[2]', 'The fee is due.[1] The rent is low.[2] The bill was paid.[3]'), ['Added', 'Numbering']);
  assert.deepEqual(read(CLAUSES.slice(0, 2).join('\n\n'), 'Clause 1. ' + CLAUSES[0] + '\n\nClause 2. ' + CLAUSES[1]), ['Added', 'Added']);
});

/* ---------- changes that are easy to miss ---------- */
test('two names or two figures that change places are flagged', () => {
  const swap = (a, b) => { const M = E.compare(a + '\n', b + '\n', {}), h = M.hunks[M.order[0]]; return [label(h), h.finfo.map(f => f[1]).join(' | ')]; };
  assert.deepEqual(swap('The Seller shall indemnify the Buyer against all losses.', 'The Buyer shall indemnify the Seller against all losses.'),
    ['Word order [name]', 'Changed places: “Seller”, “Buyer” → “Buyer”, “Seller”']);
  assert.deepEqual(swap('John owes Mary 50 dollars.', 'Mary owes John 50 dollars.'), ['Word order [name]', 'Changed places: “John”, “Mary” → “Mary”, “John”']);
  assert.deepEqual(swap('The buyer pays 5 on day 10.', 'The buyer pays 10 on day 5.'), ['Word order [number]', 'Changed places: “5”, “10” → “10”, “5”']);
  // a clause that moved inside its sentence is still only a change of word order
  assert.deepEqual(read('On Monday, the board approved the budget in London.', 'The board approved the budget in London on Monday.'), ['Word order', 'Capitalization']);
  assert.deepEqual(read('In 2019, sales were 5 million.', 'Sales were 5 million in 2019.'), ['Word order', 'Capitalization']);
});

test('units written out, and the period of a rate, belong to the figure', () => {
  assert.deepEqual(read('The pipe is 10 miles long and 5 inches wide.', 'The pipe is 10 meters long and 5 feet wide.'), ['Reworded [number]', 'Reworded [number]']);
  assert.deepEqual(read('Interest accrues at 5% per annum. The fee is 200 dollars per hour.', 'Interest accrues at 5% per month. The fee is 200 dollars per day.'), ['Reworded [number]', 'Reworded [number]']);
  assert.deepEqual(read('Damages are 500 per day.', 'Damages are 500 per week.'), ['Reworded [number]']);
  // the same length, weight or share written another way
  assert.deepEqual(read('It is 10 km away.', 'It is 10 kilometres away.'), ['Number format']);
  assert.deepEqual(read('It rose by 10 per cent.', 'It rose by 10%.'), ['Number format']);
  assert.deepEqual(read('Interest is 5% per annum.', 'Interest is 5% per year.'), ['Number format']);
});

test('"and" put where "or" was is flagged', () => {
  assert.deepEqual(read('The Landlord and the Agent must approve it.', 'The Landlord or the Agent must approve it.'), ['Reworded [scope]']);
  assert.deepEqual(read('Bring cash or a card.', 'Bring cash and a card.'), ['Reworded [scope]']);
  // a list that only got longer or shorter is not
  assert.deepEqual(read('Rent includes water, heating and electricity.', 'Rent includes water and heating.'), ['Reworded']);
});

/* ---------- changes that only look like something ---------- */
test('a figure that changed is never a spelling fix', () => {
  // "10,000" and "100,000" are one doubled character apart, which is what a typo looks like
  assert.deepEqual(read('The fee is 10,000 a month.', 'The fee is 100,000 a month.'), ['Reworded [number]']);
  assert.deepEqual(read('Add 100 ml of water.', 'Add 1000 ml of water.'), ['Reworded [number]']);
  assert.deepEqual(read('It took 11 days.', 'It took 111 days.'), ['Reworded [number]']);
});

test('the same figures set another way are not a changed number', () => {
  assert.deepEqual(read('Call +1 (555) 010-9999 today.', 'Call +1 555 010 9999 today.'), ['Brackets removed', 'Punctuation removed']);
  assert.deepEqual(read('We meet at 9am.', 'We meet at 9 am.'), ['Number format']);
  assert.deepEqual(read('Take 500mg daily.', 'Take 500 mg daily.'), ['Number format']);
  // but one digit of it changed is
  assert.deepEqual(read('Call +1 (555) 010-9999 today.', 'Call +1 (555) 010-9998 today.'), ['Reworded [number]']);
  assert.deepEqual(read('Take 500mg daily.', 'Take 500kg daily.'), ['Reworded [number]']);
});

test('a word put right is the same word, whatever list its right spelling is on', () => {
  assert.deepEqual(read('You shoudl sign here.', 'You should sign here.'), ['Spelling']);            // "should" is an obligation word
  assert.deepEqual(read('It is definately true.', 'It is definitely true.'), ['Spelling']);        // "definitely" a tone word
  assert.deepEqual(read('See you on Wendesday.', 'See you on Wednesday.'), ['Spelling']);          // "Wednesday" a date
  assert.deepEqual(read('See you tomorow.', 'See you tomorrow.'), ['Spelling']);
  assert.deepEqual(read('He dont know.', 'He doesn\'t know.'), ['Word form']);                      // no negation was added
  assert.deepEqual(read('He don\'t know.', 'He doesn\'t know.'), ['Word form']);
  // another day, or another word that only looks like this one, is still flagged
  assert.deepEqual(read('See you on Tuesday.', 'See you on Thursday.'), ['Reworded [number]']);
  assert.deepEqual(read('The house is old.', 'The horse is old.'), ['Look-alike word [lookalike]']);
  assert.deepEqual(read('It is allowed.', 'It is not allowed.'), ['Added [polarity]']);
});

test('a month and its short form are the same month', () => {
  assert.deepEqual(read('Due Jan 5, Feb. 12 and Sept 3.', 'Due January 5, February 12 and September 3.'), ['Abbreviation', 'Abbreviation', 'Abbreviation']);
  assert.deepEqual(read('Due Jan 5.', 'Due Jun 5.'), ['Reworded [number]']);
});

/* ---------- what real documents showed: licence versions, Word files, two editions of a book ---------- */
test('the script holds no character that cannot be seen', () => {
  // special spaces, joiners, direction marks, variation selectors and combining marks are written as their codes,
  // so an editor cannot drop or change what it does not show
  const ranges = [[0, 8], [0xB, 0xC], [0xE, 0x1F], [0x7F, 0xA0], [0xAD, 0xAD], [0x300, 0x36F], [0x1680, 0x1680], [0x180B, 0x180E], [0x2000, 0x200F], [0x2028, 0x202F], [0x205F, 0x206F], [0x3000, 0x3000], [0xFE00, 0xFE0F], [0xFEFF, 0xFEFF]];
  const found = [...script].filter(c => { const n = c.codePointAt(0); return ranges.some(([lo, hi]) => n >= lo && n <= hi); }).map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase());
  assert.deepEqual(found, []);
});

test('a function word, or a word in capitals, is not a name', () => {
  // licences write "You" with a capital, and shout "WITHOUT ANY WARRANTY"
  assert.deepEqual(read('We ask that You keep the notice.', 'We ask that everyone keep the notice.'), ['Reworded [scope]']);
  assert.deepEqual(read('This comes WITHOUT ANY WARRANTY, without any warranty of title.', 'This comes WITHOUT WARRANTY, without any warranty of title.'), ['Removed [scope]']);
  // "MAY" in capitals is the verb, unless a figure stands next to it
  assert.deepEqual(read('In that case YOU MAY NOT copy it, as you may know.', 'In that case YOU MUST NOT copy it, as you may know.'), ['Reworded [modal]']);
  assert.deepEqual(read('Payment is due on 4 MAY 2024.', 'Payment is due on 4 JUNE 2024.'), ['Reworded [number]']);
  // an acronym is still a name, and so is a defined term
  assert.deepEqual(read('It is released under the GNU terms.', 'It is released under the BSD terms.'), ['Reworded [name]']);
  assert.deepEqual(read('We told the Buyer about it.', 'We told the Seller about it.'), ['Reworded [name]']);
});

test('the first word of a Title Case heading, and a plural, are not changed names', () => {
  assert.deepEqual(read('Remote Network Interaction and Use\n\nThe body stays as it was.', 'Distant Network Interaction and Use\n\nThe body stays as it was.'), ['Reworded']);
  assert.deepEqual(read('It is under the General Public License of the Foundation.', 'It is under the General Public Licenses of the Foundation.'), ['Word form']);
  assert.deepEqual(read('New York was chosen.', 'New Jersey was chosen.'), ['Reworded [name]']);
});

test('the copyright sign is not a change of tone, and "(c)" is the same sign', () => {
  assert.deepEqual(read('Copyright (c) 2007 Acme.', 'Copyright © 2007 Acme.'), ['Typography']);
  assert.deepEqual(read('Made by Acme.', 'Made by Acme™.'), ['Punctuation added']);
  assert.deepEqual(read('Well done.', 'Well done!'), ['Punctuation changed [tone]']);
});

test('a number word that is no figure where it stands is not a changed number', () => {
  assert.deepEqual(read('No third party may use it.', 'No party may use it.'), ['Removed']);
  assert.deepEqual(read('We suggest you think about it.', 'We suggest you first think about it.'), ['Added']);
  // one ordinal put for another is, also above "twelfth"
  assert.deepEqual(read('See the thirteenth chapter.', 'See the fourteenth chapter.'), ['Reworded [number]']);
  assert.deepEqual(read('He came first.', 'He came second.'), ['Reworded [number]']);
  assert.deepEqual(read('We use a two-step method.', 'We use a three-step method.'), ['Reworded [number]']);
});

test('a line break that becomes a paragraph break is a paragraph split', () => {
  assert.deepEqual(read('Title here.\n\nNotes\nAlthough the rule is strict, it has exceptions.', 'Title here.\n\nNotes\n\nAlthough the rule is strict, it has exceptions.'), ['Paragraph split']);
  // hard-wrapped text is still read as running sentences
  assert.equal(sentences('This line of an email\nis hard wrapped at some\ncolumn width. It goes on.\n\nSecond paragraph.'), 3);
});

test('payment amounts stay separate from added clause numbers and from one another', () => {
  const terms = ['The vendor must ship.', 'The buyer must pay.', 'The vendor must provide a receipt.'];
  const draft = (numbered, prices) => terms.map((t, i) => (numbered ? (i + 1) + '. ' : '') + t).concat(
    ['Payment 1', 'Payment 2'].map((s, i) => s + (prices ? '\t' + prices[i] : ''))).join('\n\n') + '\n';
  const prices = [500, 600], a = draft(false), b = draft(true, prices);
  for (const reverse of [false, true]) {
    const M = reverse ? E.compare(b, a) : E.compare(a, b), changes = M.order.map(id => M.hunks[id]);
    assert.equal(changes.length, 3);
    assert.equal(changes[0].places, 3);
    assert.deepEqual(changes.slice(1).map(h => h.flags), [['number'], ['number']]);
    assert.equal(E.merge(M, h => !!h.numbering === reverse), draft(false, prices));
    assert.equal(E.merge(M, h => !!h.numbering !== reverse), draft(true));
  }
  assert.deepEqual(read('Payment 1\tMay\t500\nPayment 2\tMay\t600', 'Payment 1\tMay\t550\nPayment 2\tMay\t650'),
    ['Reworded [number]', 'Reworded [number]']);
});

test('the page numbers of a contents page are numbering', () => {
  const body = '\nIntroduction\n\nWe begin here.\n\nMethod\n\nWhat we did.\n\nResults\n\nWhat we found.\n';
  const a = 'Contents\n\nIntroduction\t3\n\nMethod\t9\n\nResults\t14\n' + body, b = 'Contents\n\nIntroduction\t3\n\nMethod\t10\n\nResults\t15\n' + body;
  const M = E.compare(a, b, {});
  assert.deepEqual(labels(M), ['Numbering']);
  assert.equal(M.hunks[M.order[0]].places, 2);
  assert.equal(acceptAll(M), b); assert.equal(rejectAll(M), a);
  // A page number present only in the contents of one draft is not an automatic clause number.
  const added = E.compare(a.replace(/\t\d+/g, ''), a);
  assert.equal(added.order.length, 3);
  assert.ok(added.order.every(id => !added.hunks[id].numbering));
  // the last column of a price list is not a page number: no line of it is a heading somewhere else
  assert.deepEqual(read('Coffee\t3\n\nTea\t2\n\nCake\t4', 'Coffee\t4\n\nTea\t2\n\nCake\t5'), ['Reworded [number]', 'Reworded [number]']);
});

test('a short line that changed is reworded, not a rewritten sentence', () => {
  assert.deepEqual(read('15 May 2018', '07 March 2019'), ['Reworded [number]']);
  assert.deepEqual(read('Item\n\nWidget\n\n10', 'Item\n\nWidget\n\n12'), ['Reworded [number]']);
});

test('a footnote mark belongs to its sentence, and renumbered marks are numbering', () => {
  assert.equal(sentences('The court agreed.[1] The appeal failed.[2] Costs were awarded.[3]'), 3);
  assert.equal(sentences('The court agreed.¹ The appeal failed.² Costs were awarded.'), 3);
  // the way Diffy writes the footnotes of a Word file: marks in the text, the notes listed at the end
  const notes = list => list.map((s, i) => '[' + (i + 1) + '] ' + s).join('\n\n') + '\n';
  const a = 'The court agreed.[1] The appeal failed.[2] Costs were awarded.[3]\n\n' + notes(['Smith v Jones.', 'Ibid.', 'Rule 44.']);
  const b = 'The court agreed.[1] The ruling was narrow.[2] The appeal failed.[3] Costs were awarded.[4]\n\n' + notes(['Smith v Jones.', 'Brown v Green.', 'Ibid.', 'Rule 44.']);
  const M = E.compare(a, b, {});
  assert.deepEqual(labels(M), ['Sentence added', 'Numbering', 'Paragraph added [name]']);
  assert.equal(M.hunks[M.order[1]].places, 4);
  assert.equal(acceptAll(M), b); assert.equal(rejectAll(M), a);
  // a number in brackets with a space before it is a reference, and stays a changed number
  assert.deepEqual(read('As shown in [2], it holds.', 'As shown in [3], it holds.'), ['Reworded [number]']);
});

test('two complete edits with a word between them stay two changes', () => {
  assert.deepEqual(read('Pay 1,500 by 1 May at the latest.', 'Pay 15,000 by 1 June at the latest.'), ['Reworded [number]', 'Reworded [number]']);
  assert.deepEqual(read('Register at https://example.com/register until Friday.', 'Register at https://example.com/signup until Monday.'), ['Reworded [link]', 'Reworded [number]']);
  assert.deepEqual(read('He dont know wether to go.', 'He doesn\'t know whether to go.'), ['Word form', 'Spelling']);
  // a reworded phrase is still one change, and so is a number given in words and in figures
  assert.deepEqual(read('We need to make it work today.', 'We need to take it away today.'), ['Reworded']);
  assert.deepEqual(read('It runs for a period of twelve (12) months.', 'It runs for a period of twenty-four (24) months.'), ['Reworded [number]']);
});

/* ---------- found by reviewing 1.0.4 before its release ---------- */
test('an edit made to text that moved down starts at its new place, where it is drawn', () => {
  const a = 'Alpha paragraph stays first and is long enough.\n\nThe meeting is on March 4 in the town hall.\n\nBravo paragraph stays in the middle of it all.\n\nCharlie paragraph stays at the end of the text.\n';
  const b = 'Alpha paragraph stays first and is long enough.\n\nBravo paragraph stays in the middle of it all.\n\nCharlie paragraph stays at the end of the text.\n\nThe meeting is on March 14 in the town hall.\n';
  const M = E.compare(a, b, {}), ed = M.hunks[M.order[1]];
  assert.deepEqual(labels(M), ['Paragraph moved & edited', 'Reworded [number]']);
  assert.equal(M.entries[ed.first].mv, 'dst');
  assert.equal(E.contextBefore(M, ed, 4), '…meeting is on March');
});

test('a hidden character in a word is flagged whatever else changed in it', () => {
  const ZWSP = String.fromCharCode(0x200b);
  assert.deepEqual(read('We meet Today.', 'We meet to' + ZWSP + 'day.'), ['Capitalization [lookalike]']);
});

test('the word a negation applies to is looked for in its own sentence', () => {
  const M = E.compare('He said we will not, and they will. Then all stop.\n', 'He said we will, and they will not. Then all stop.\n', {});
  assert.equal(M.hunks[M.order[0]].finfo[0][1], 'Negation moved: “not and” → “not”');
});

test('inline, moved text is drawn right whether its move is accepted or rejected, on random edits', () => {
  const rnd = random(5150);
  let moves = 0;
  for (let run = 0; run < 1500; run++) {
    const { a, b, opt } = randomPair(rnd), M = E.compare(a, b, Object.assign(opt, { moves: true }));
    if (!M.hunks.some(h => h.kind === 'move' && h.first >= 0)) continue;
    moves++;
    for (const d of ['acc', 'rej']) {
      const html = E.renderUnified(M, { markup: true, dec: h => h.kind === 'move' ? d : undefined, cls: h => h.kind === 'move' ? ' ' + d : '' });
      checkMarks(M, marks(html), 'run ' + run + ', moves ' + d, 2);
    }
  }
  assert.ok(moves > 25, 'the random edits should produce moves to check (got ' + moves + ')');
});

// what a CriticMarkup editor makes of the export when every suggestion in it is taken, or refused
const take = (s, yes) => s.replace(/\{>>[\s\S]*?<<\}/g, '').replace(/\{\+\+([\s\S]*?)\+\+\}/g, (m, x) => yes ? x : '').replace(/\{--([\s\S]*?)--\}/g, (m, x) => yes ? '' : x).replace(/\{~~([\s\S]*?)~>([\s\S]*?)~~\}/g, (m, x, y) => yes ? y : x);

test('CriticMarkup: taking every suggestion gives the Final text, refusing them the text with those changes rejected, on random edits and decisions', () => {
  // The export and the Final text are written by the same code, so they agree to the letter whatever was decided.
  // With nothing decided, that is the revised text, and the words of the original (its line breaks and indentation
  // follow the revised text, by design).
  const flat = s => s.replace(/\s+/g, ' ').trim();
  const rnd = random(8086);
  for (let run = 0; run < 2000; run++) {
    const { a, b, opt } = randomPair(rnd), M = E.compare(a, b, opt), dec = new Map();
    if (run % 3) for (const id of M.order) { const r = rnd(); if (r < 0.3) dec.set(id, 'acc'); else if (r < 0.6) dec.set(id, 'rej'); }
    if (M.critic) continue; // the drafts already hold CriticMarkup symbols
    const d = h => dec.get(h.id) || null, open = h => !d(h) && !h.layout;
    const cm = E.critic(M, d), where = 'run ' + run + '\n' + cm;
    assert.equal(take(cm, true), E.merge(M, h => d(h) ? d(h) === 'acc' : true), where);
    assert.equal(take(cm, false), E.merge(M, h => d(h) ? d(h) === 'acc' : !open(h)), where);
    if (!dec.size) { assert.equal(take(cm, true), b, where); assert.equal(flat(take(cm, false)), flat(a), where); }
  }
});

test('CriticMarkup: a paragraph that is kept and one that is suggested stay two paragraphs', () => {
  // a paragraph taken out and another put in: with the removal refused, the new paragraph was glued onto the old one
  const a = 'The intro stays as it is.\n\nThe charter was amended in 1923 to admit women.\n', b = 'The intro stays as it is.\n\nExtend the misting array to Chambers 6 and 7.\n';
  const M = E.compare(a, b, {}), [rem, add] = M.order.map(id => M.hunks[id]);
  assert.equal(E.critic(M, h => h === rem ? 'rej' : null), 'The intro stays as it is.\n\nThe charter was amended in 1923 to admit women.{++\n\nExtend the misting array to Chambers 6 and 7.++}{>>Numbers & dates: Added “6”, “7”; Names: Added “Chambers”<<}\n');
  assert.equal(E.critic(M, h => h === add ? 'acc' : null), 'The intro stays as it is.{--\n\nThe charter was amended in 1923 to admit women.--}{>>Numbers & dates: Removed “1923”<<}\n\nExtend the misting array to Chambers 6 and 7.\n');
  // a paragraph split is one suggestion, and the indentation of a paragraph stays outside the suggestion that opens it
  assert.equal(E.critic(E.compare('One sentence here. Another sentence there.\n', 'One sentence here.\n\nAnother sentence there.\n', {}), null), 'One sentence here.{~~ ~>\n\n~~}Another sentence there.\n');
  assert.equal(E.critic(E.compare('  Alpha beta.\n', '  beta.\n', {}), null), '  {--Alpha --}beta.\n');
  assert.equal(E.critic(E.compare('Intro stays.\n', '  Indented intro stays.\n', {}), null), '{++  Indented++}{~~Intro~> intro~~} stays.\n');
});

test('a word in front of "I" is no name for the capital of "I"', () => {
  // "Should I…" was read as a name, which also hid what the word really is
  assert.deepEqual(flagsOf('Should I sign it?', 'Must I sign it?'), ['modal: “should” → “must”']);
  assert.deepEqual(flagsOf('May I come in?', 'Can I come in?'), ['modal: “may” → “can”']);
  assert.deepEqual(read('Later I left the room.', 'Afterwards I left the room.'), ['Reworded']);
  // a capitalized word after it still makes a name of the first word of a sentence
  assert.deepEqual(read('New York was chosen.', 'New Jersey was chosen.'), ['Reworded [name]']);
});

test('a degree sign and its letter are the unit of the figure before them', () => {
  assert.deepEqual(flagsOf('Store it at 4 °C overnight.', 'Store it at 4 °F overnight.'), ['number: “4 °C” → “4 °F”']);
  assert.deepEqual(flagsOf('Heat the oven to 180°C.', 'Heat the oven to 200°C.'), ['number: “180°C” → “200°C”']);
  assert.deepEqual(read('Keep it at 4 °C overnight.', 'Store it at 4 °C overnight.'), ['Reworded']);
});

/* ---------- found with two Word files full of planted traps ---------- */
const flagsOf = (a, b) => { const M = E.compare(a + '\n', b + '\n', {}); return M.order.flatMap(id => M.hunks[id].finfo.map(f => f[0] + ': ' + f[1])); };
const chr = (...codes) => String.fromCodePoint(...codes);

test('a name after a label, or in a sentence made mostly of names, is flagged', () => {
  // the capitals of a heading in Title Case say nothing; those of what a label introduces are the writer's own
  assert.deepEqual(flagsOf('Landlord: John Smith', 'Landlord: Jane Doe'), ['name: “John”, “Smith” → “Jane”, “Doe”']);
  assert.deepEqual(flagsOf('Landlord: John Michael Smith', 'Landlord: John Michael Doe'), ['name: “Smith” → “Doe”']);
  assert.deepEqual(flagsOf('Landlord: Smith', 'Landlord: Jones'), ['name: “Smith” → “Jones”']);
  assert.deepEqual(flagsOf('Witness — John Smith', 'Witness — Jane Doe'), ['name: “John”, “Smith” → “Jane”, “Doe”']);
  assert.deepEqual(flagsOf('Two people signed: John Smith and Mary Jones.', 'Two people signed: Jane Doe and Mary Jones.'), ['name: “John”, “Smith” → “Jane”, “Doe”']);
  // a line with a verb in small letters is a sentence, however many names it holds
  assert.deepEqual(flagsOf('Mary Jones met John Smith.', 'Mary Jones met Jane Doe.'), ['name: “John”, “Smith” → “Jane”, “Doe”']);
  assert.deepEqual(flagsOf('The Landlord is John Smith.', 'The Landlord is Jane Doe.'), ['name: “John”, “Smith” → “Jane”, “Doe”']);
  assert.deepEqual(flagsOf('Signed for the Society by Priya Raman.', 'Signed for the Society by Tomasz Wierzbicki.'), ['name: “Priya”, “Raman” → “Tomasz”, “Wierzbicki”']);
  // still no name: one capitalized word after a label, a sentence after one, the words of a heading
  assert.deepEqual(read('Note: Smith must sign.', 'Note: Jones must sign.'), ['Reworded']);
  assert.deepEqual(read('Note: Customers may cancel at any time.', 'Note: Clients may cancel at any time.'), ['Reworded']);
  assert.deepEqual(read('Disclaimer of Warranty and Liability Terms\n\nThe body stays as it was.', 'Disclaimer of Warranty and Indemnity Terms\n\nThe body stays as it was.'), ['Reworded']);
  // the label keeps its own names when a sentence follows it
  assert.deepEqual(flagsOf('The Work or the Software: the work as it is distributed.', 'The Work or the Program: the work as it is distributed.'), ['name: “Software” → “Program”']);
});

test('a month or a day is a date after a dash or a colon, and as the first word of a sentence', () => {
  assert.deepEqual(read('Mean humidity by chamber, August–October.', 'Mean humidity by chamber, August–November.'), ['Reworded [number]']);
  assert.deepEqual(flagsOf('Readings for August-October.', 'Readings for August-November.'), ['number: “August-October” → “August-November”']);
  assert.deepEqual(read('The month chosen: October.', 'The month chosen: November.'), ['Reworded [number]']);
  assert.deepEqual(read('October is the deadline.', 'November is the deadline.'), ['Reworded [number]']);
  assert.deepEqual(read('Readings for April–May.', 'Readings for April–March.'), ['Reworded [number]']);
  // the short forms of the days, with a figure or another date beside them
  assert.deepEqual(flagsOf('Open Mon–Fri.', 'Open Mon–Sat.'), ['number: “Fri” → “Sat”']);
  assert.deepEqual(flagsOf('The meeting is on Mon 3 May.', 'The meeting is on Tue 3 May.'), ['number: “Mon” → “Tue”']);
  assert.deepEqual(read('The meeting is on Mon 3 May.', 'The meeting is on Monday 3 May.'), ['Abbreviation']);
  // "May", "March" and the short forms are other words too
  assert.deepEqual(read('March on, said the captain.', 'Walk on, said the captain.'), ['Reworded']);
  assert.deepEqual(read('The sun rose early.', 'The moon rose early.'), ['Reworded']);
  assert.deepEqual(flagsOf('It was made by Sun Microsystems of California.', 'It was made by Oracle of California.'), ['name: “Sun”, “Microsystems” → “Oracle”']);
});

test('a box ticked, a comparison turned round and the sign of a grade are flagged', () => {
  assert.deepEqual(flagsOf('☐ The tenant may keep pets.', '☒ The tenant may keep pets.'), ['polarity: “☐” → “☒”']);
  assert.deepEqual(flagsOf('☐ Pets allowed', '☑ Pets allowed'), ['polarity: “☐” → “☑”']); // (and no change of tone)
  assert.deepEqual(flagsOf('Approved: ✓', 'Approved: ✗'), ['polarity: “✓” → “✗”']);
  assert.deepEqual(read('- [ ] Send the invoice', '- [x] Send the invoice'), ['List marker changed [polarity]']);
  assert.deepEqual(flagsOf('Applies where x ≤ 10.', 'Applies where x ≥ 10.'), ['polarity: “≤” → “≥”']);
  assert.deepEqual(flagsOf('Applies where the score < 10.', 'Applies where the score > 10.'), ['polarity: “<” → “>”']);
  assert.deepEqual(flagsOf('Total = 40', 'Total ≠ 40'), ['polarity: “=” → “≠”']);
  assert.deepEqual(flagsOf('It earned a grade of B−.', 'It earned a grade of B+.'), ['polarity: “B−” → “B+”']);
  // a sign in front of its figure is a changed number, as before; a mark that only went is no comparison turned round
  assert.deepEqual(read('The balance is −5.', 'The balance is +5.'), ['Sign changed [number]']);
  assert.deepEqual(read('We found that p < 0.05 holds.', 'We found that p 0.05 holds.'), ['Punctuation removed']);
  assert.deepEqual(read('It works 👍', 'It works 👎'), ['Emoji changed [tone]']);
});

test('hidden characters: invisible tag letters, and any number of them inside a word or a figure', () => {
  const ZWSP = chr(0x200B), WJ = chr(0x2060), THIN = chr(0x2009);
  // a row of "tag" characters spells words nobody sees
  const tags = Array.from('Ignore', c => chr(0xE0000 + c.charCodeAt(0))).join('');
  const M = E.compare('Approve the plan.\n', 'Approve the plan.' + tags + '\n', {});
  assert.deepEqual(labels(M), ['Hidden character added [lookalike]']);
  assert.match(M.hunks[M.order[0]].finfo[0][1], /^Hidden character added: invisible “I” \(U\+E0049\), invisible “g” /);
  assert.equal(acceptAll(M), 'Approve the plan.' + tags + '\n');
  assert.deepEqual(read('Send it now.', 'Send it' + chr(0xFFF9) + ' now.'), ['Hidden character added [lookalike]']);
  // inside a figure the figure stays what it was, and two in a row are no more than one
  assert.deepEqual(read('Pay 1000 now.', 'Pay 10' + WJ + '00 now.'), ['Hidden character added [lookalike]']);
  assert.deepEqual(read('Meet today at noon.', 'Meet to' + ZWSP + ZWSP + 'day at noon.'), ['Hidden character added [lookalike]']);
  // two hidden edits with a word between them are two changes, one of them next to a hyphen
  assert.deepEqual(read('These are ideal for washed-rind cheeses.', 'These are ide' + chr(0x430) + 'l for washed' + ZWSP + '-rind cheeses.'), ['Look-alike word [lookalike]', 'Hidden character added [lookalike]']);
  // digits set in groups with a thin space are the same number
  assert.deepEqual(read('Pay 10000 pounds.', 'Pay 10' + THIN + '000 pounds.'), ['Number format']);
  assert.deepEqual(read('Pay 10' + THIN + '000 pounds.', 'Pay 20' + THIN + '000 pounds.'), ['Reworded [number]']);
});

test('texts with nothing in common are a removal and an addition, not a rewrite', () => {
  // one paragraph taken out and another put in its place: no flag reads "1923 → 6" (each is flagged for its own words)
  const out = 'Intro stays the same.\n\nThe charter was amended in 1923 to admit women.\n\nClosing stays the same.', put = 'Intro stays the same.\n\nExtend the misting array to Chambers 6 and 7.\n\nClosing stays the same.';
  assert.deepEqual(read(out, put), ['Paragraph removed [number]', 'Paragraph added [number, name]']);
  assert.deepEqual(flagsOf(out, put), ['number: Removed “1923”', 'number: Added “6”, “7”', 'name: Added “Chambers”']);
  assert.deepEqual(read('[2] The original charter is kept in a frame the cats are not permitted to sit on.', '[2] Letter from Hygrotek Ltd to the committee, 9 November 2026.'), ['Paragraph removed [polarity, number, modal]', 'Paragraph added [number, name]']);
  // a line brought up to date is still that line, each of its figures a change of its own
  assert.deepEqual(flagsOf('Licence text\n\nVersion 1, February 1989\n\nThe body stays as it was.', 'Licence text\n\nVersion 2, June 1991\n\nThe body stays as it was.'), ['number: “1” → “2”', 'number: “1989”, “February” → “1991”, “June”']);
  // and a few words put for a few others are one change, whatever they say
  assert.deepEqual(read('15 May 2018', '07 March 2019'), ['Reworded [number]']);
});

test('a sentence or a paragraph added or taken out whole is flagged for its words, as inside a sentence', () => {
  // A deleted clause had no flag while deleting only its "not" had one, so "Meaning only" hid the deleted clause.
  const lease = 'The rent is due monthly. The tenant shall not sublet the flat. Keys are kept by the agent.';
  assert.deepEqual(read(lease, lease.replace(' not', '')), ['Removed [polarity]']);
  assert.deepEqual(read(lease, lease.replace(' The tenant shall not sublet the flat.', '')), ['Sentence removed [polarity, modal]']);
  assert.deepEqual(read(lease, lease.replace('monthly.', 'monthly. The landlord may enter at any time without notice.')), ['Sentence added [polarity, modal, scope]']);
  const M = E.compare('Intro.\n\nThe tenant pays £200 towards moving costs.\n\nEnd.\n', 'Intro.\n\nEnd.\n', {}), h = M.hunks[M.order[0]];
  assert.deepEqual([label(h), h.tier, h.finfo[0][1]], ['Paragraph removed [number]', 'meaning', 'Removed “£200”']);
  // a sentence with no word that calls for a flag has none, as anywhere else
  assert.deepEqual(read(lease, lease.replace(' Keys are kept by the agent.', '')), ['Sentence removed']);
  assert.equal(acceptAll(M), 'Intro.\n\nEnd.\n'); assert.equal(rejectAll(M), 'Intro.\n\nThe tenant pays £200 towards moving costs.\n\nEnd.\n');
});

test('the row of a table is one line, and each of its cells a change of its own', () => {
  const rows = list => list.map(cells => cells.join(' | ')).join('\n\n');
  const head = ['Variety', 'Chamber', 'Wheels', 'Age', 'Grade'], old = ['Old Chandler', '2', '118', '78', 'A+'], tomme = ['Schoolteacher\'s Tomme', '3', '154', '18', 'A'];
  const M = E.compare(
    rows([head, old, ['Washed Rind No. 4', '4', '96', '10', 'B'], tomme, ['Limestone Brie', '5', '87', '6', 'B−'], ['Net', '12,694.50', '9,558.00', '−24.7%']]) + '\n',
    rows([head, old, tomme, ['Washed Rind No. 4', '4', '96', '12', 'B+'], ['Net', '12,730.50', '9,824.00', '−22.8%']]) + '\n', {});
  // a row that moved and a row that went: the figures of the one are not read into the other
  assert.deepEqual(labels(M), ['Paragraph moved & edited', 'Paragraph removed [polarity, number, name]', 'Reworded [number]', 'Punctuation added [polarity]', 'Reworded [number]', 'Reworded [number]', 'Reworded [number]']);
  // (the row that went is flagged for its own grade, figures and name)
  assert.deepEqual(M.order.flatMap(id => M.hunks[id].finfo.map(f => f[1])), ['Removed “B−”', 'Removed “5”, “87”, “6”', 'Removed “Limestone”, “Brie”', '“10” → “12”', 'Added “B+”', '“12,694.50” → “12,730.50”', '“9,558.00” → “9,824.00”', '“−24.7%” → “−22.8%”']);
  // the first word of a cell is like the first word of a line: no name for its capital
  assert.deepEqual(read('Electricity | 3,900.00 | Old meter', 'Electricity | 3,900.00 | Misting array'), ['Reworded']);
  assert.deepEqual(flagsOf('Cheddar | Old Chandler | 118', 'Cheddar | Old Miller | 118'), ['name: “Chandler” → “Miller”']);
  // cells set apart by tabs: a figure is never read together with the one in the next cell
  assert.deepEqual(flagsOf('Widget\t10\t4.50', 'Widget\t12\t4.50'), ['number: “10” → “12”']);
});

/* ---------- the Word reader ---------- */
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const rels = list => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(([id, type, target, outside]) => '<Relationship Id="' + id + '" Type="' + REL + type + '" Target="' + target + '"' + (outside ? ' TargetMode="External"' : '') + '/>').join('') + '</Relationships>';
const part = (tag, inner) => '<w:' + tag + ' ' + NS + '>' + inner + '</w:' + tag + '>';
const p = (...runs) => '<w:p>' + runs.join('') + '</w:p>';
const r = (text, props) => '<w:r>' + (props ? '<w:rPr>' + props + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + text + '</w:t></w:r>';
const fld = kind => '<w:r><w:fldChar w:fldCharType="' + kind + '"/></w:r>', instr = text => '<w:r><w:instrText xml:space="preserve">' + text + '</w:instrText></w:r>';
const field = (code, result) => fld('begin') + instr(code) + fld('separate') + r(result) + fld('end');
const table = list => '<w:tbl>' + list.map(cells => '<w:tr>' + cells.map(c => '<w:tc>' + c + '</w:tc>').join('') + '</w:tr>').join('') + '</w:tbl>';
// the text Diffy reads from a Word file with this body (more: its other parts; links: what its main part points to)
const word = (body, more, links) => readFile('test.docx', zip(Object.assign({
  '_rels/.rels': rels([['rId1', 'officeDocument', 'word/document.xml']]), 'word/document.xml': part('document', '<w:body>' + body + '</w:body>'),
  'word/_rels/document.xml.rels': rels(links || []) }, more)));

test('Word: compressed parts keep their text and links whatever the archive order', async () => {
  const body = p(r('A café. '), '<w:hyperlink r:id="link">' + r('Terms') + '</w:hyperlink>');
  const parts = {
    'word/_rels/document.xml.rels': rels([['link', 'hyperlink', 'https://example.org/terms', true]]),
    'word/document.xml': part('document', '<w:body>' + body + '</w:body>'),
  };
  for (const packed of [false, true]) for (const entries of [Object.entries(parts), Object.entries(parts).reverse()]) {
    assert.equal(await readFile('terms.docx', zip(Object.fromEntries(entries), packed)), 'A café. [Terms](https://example.org/terms)\n');
  }
});

test('Word: a table is read row by row', async () => {
  assert.equal(await word(p(r('Before.')) + table([
    [p(r('Variety')), p(r('Wheels')), p(r('Notes'))],
    [p(r('Old Chandler')), p(r('118')), p()],                                                         // an empty cell at the end leaves nothing
    [p(r('Two')) + p(r('paragraphs')), table([[p(r('inner a')), p(r('inner b'))]]), p(r('one'), '<w:r><w:br/></w:r>', r('two'))],
    [p(), p(), p()]]) + p(r('After.'))),
  'Before.\n\nVariety | Wheels | Notes\n\nOld Chandler | 118\n\nTwo paragraphs | inner a | inner b | one two\n\nAfter.\n');
});

test('Word: struck-through words and the address of a link are written the Markdown way', async () => {
  // runs struck one after another are one struck passage; text that is hidden is left out
  assert.equal(await word(p(r('Kept. '), r('Figures are ', '<w:strike/>'), r('provisional', '<w:strike/>'), r(' until audited. ', '<w:dstrike/>'), r('Not struck', '<w:strike w:val="false"/>'), r(' and '), r('hidden', '<w:vanish/>'), r('shown.'))),
    'Kept. ~~Figures are provisional until audited.~~ Not struck and shown.\n');
  // a link whose words are its address says it already, and a link to a place in the same file has none
  assert.equal(await word(
    p(r('See the '), '<w:hyperlink r:id="rId7">' + r('Society website') + '</w:hyperlink>', r(' or '), '<w:hyperlink r:id="rId8">' + r('https://example.org/a') + '</w:hyperlink>', r(' or '), '<w:hyperlink w:anchor="top">' + r('the top') + '</w:hyperlink>', r('.')) +
    p(field(' HYPERLINK "https://example.org/a page" \\o "tip" ', 'these words'), r(' and '), field(' HYPERLINK \\l "bookmark" ', 'those'), r('.')),
    null, [['rId7', 'hyperlink', 'https://example.org/accounts/2026', true], ['rId8', 'hyperlink', 'https://example.org/a', true]]),
  'See the [Society website](https://example.org/accounts/2026) or https://example.org/a or the top.\n\n[these words](<https://example.org/a page>) and those.\n');
  // so a link that keeps its words and points somewhere else is a flagged change
  const link = to => word(p(r('See the '), '<w:hyperlink r:id="rId7">' + r('Society website') + '</w:hyperlink>', r('.')), null, [['rId7', 'hyperlink', to, true]]);
  assert.deepEqual(labels(E.compare(await link('https://example.org/2026'), await link('https://example.org/2026-revised'), {})), ['Link changed [link]']);
});

test('Word: the part of an address after # belongs to it, though Word keeps it apart, in a link and in a field', async () => {
  // (two files whose links differed only there read the same: "No differences")
  const terms = place => word(p('<w:hyperlink r:id="rId7" w:anchor="' + place + '">' + r('these terms') + '</w:hyperlink>', r(' and '), field(' HYPERLINK "https://example.org/terms" \\l "' + place + '" ', 'those'), r('.')),
    null, [['rId7', 'hyperlink', 'https://example.org/terms', true]]);
  assert.equal(await terms('section-2'), '[these terms](https://example.org/terms#section-2) and [those](https://example.org/terms#section-2).\n');
  assert.deepEqual(labels(E.compare(await terms('section-2'), await terms('section-9'), {})), ['Link changed [link]', 'Link changed [link]']);
  // the words of a link can be that whole address, a tip can stand before the part, and a part can hold a space
  assert.equal(await word(p('<w:hyperlink r:id="rId7" w:anchor="b">' + r('https://example.org/a#b') + '</w:hyperlink>', r(', '), field(' HYPERLINK "https://example.org/a" \\o "tip" \\l "Part 2" ', 'this'), r('.')), null, [['rId7', 'hyperlink', 'https://example.org/a', true]]),
    'https://example.org/a#b, [this](<https://example.org/a#Part 2>).\n');
});

test('Word: a simple hyperlink field compares its address just like a field in separate runs', async () => {
  const link = place => word(p('<w:fldSimple w:instr=" HYPERLINK &quot;https://example.org/terms&quot; \\l &quot;' + place + '&quot; ">' + r('read ') + r('this') + '</w:fldSimple>'));
  const a = await link('rent'), b = await link('fee');
  assert.equal(a, '[read this](https://example.org/terms#rent)\n');
  assert.equal(b, await word(p(field(' HYPERLINK "https://example.org/terms" \\l "fee" ', 'read this'))));
  assert.deepEqual(labels(E.compare(a, b)), ['Link changed [link]']);
});

test('Word: headers first, footers last, notes numbered, page numbers left out', async () => {
  const text = await word(p(r('Body text.'), '<w:r><w:footnoteReference w:id="2"/></w:r>'), {
    'word/header1.xml': part('hdr', p(r('Society · DRAFT'))), 'word/header2.xml': part('hdr', p(r('Society · DRAFT'))), 'word/header3.xml': part('hdr', p()),
    'word/footer1.xml': part('ftr', p(r('Page '), field(' PAGE  \\* MERGEFORMAT ', '3'), r(' of '), '<w:fldSimple w:instr=" NUMPAGES "><w:r><w:t>12</w:t></w:r></w:fldSimple>')),
    'word/footer2.xml': part('ftr', p(r('Zebra Ltd'))),
    'word/footnotes.xml': part('footnotes', '<w:footnote w:type="separator" w:id="0">' + p(r('—')) + '</w:footnote><w:footnote w:id="2">' + p(r(' A note with a '), '<w:hyperlink r:id="rId1">' + r('link') + '</w:hyperlink>', r('.')) + '</w:footnote>'),
    'word/_rels/footnotes.xml.rels': rels([['rId1', 'hyperlink', 'https://example.org/note', true]]),
  }, [['rId1', 'header', 'header1.xml'], ['rId2', 'header', 'header2.xml'], ['rId3', 'header', 'header3.xml'], ['rId4', 'footer', 'footer2.xml'], ['rId5', 'footer', 'footer1.xml'], ['rId6', 'footnotes', 'footnotes.xml'], ['rId7', 'constructor', 'x.xml']]);
  // the same header on every kind of page is read once; "Page 3 of 12" would change with the length of the file
  assert.equal(text, 'Society · DRAFT\n\nBody text.[1]\n\n[1] A note with a [link](https://example.org/note).\n\nPage # of #\n\nZebra Ltd\n');
});

test('Word: tick boxes, equations and fields', async () => {
  const sym = (font, code) => '<w:r><w:sym w:font="' + font + '" w:char="' + code + '"/></w:r>';
  const box = on => '<w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:checkBox><w:default w:val="0"/>' + (on ? '<w:checked/>' : '') + '</w:checkBox></w:ffData></w:fldChar></w:r>' + instr(' FORMCHECKBOX ') + fld('end');
  // the boxes of the symbol fonts, and those of a form: a box ticked in one draft is a flagged change
  const boxes = (one, two) => word(p(sym('Wingdings', one), r(' Pets are allowed.')) + p(sym('Wingdings', two), r(' Subletting is allowed.')));
  assert.equal(await boxes('F0A8', 'F0FE'), '☐ Pets are allowed.\n\n☑ Subletting is allowed.\n');
  assert.deepEqual(labels(E.compare(await boxes('F0A8', 'F0FE'), await boxes('F0FE', 'F0A8'), {})), ['Punctuation changed [polarity]', 'Punctuation changed [polarity]']);
  assert.equal(await word(p(box(false), r(' I agree.')) + p(box(true), r(' I disagree.'))), '☐ I agree.\n\n☒ I disagree.\n');
  // a glyph the reader has no character for stays in the text, written one way whichever way the file writes it
  const odd = await word(p(r('d'), sym('Symbol', 'F0B7'), r('e'), sym('Symbol', '00DA'), sym('Symbol', 'F0DA'), sym('Arial', '2713')));
  assert.equal(odd, 'd•e' + chr(0xF0DA) + chr(0xF0DA) + '✓\n');
  assert.equal(await word(p(r('Area is '), '<m:oMath><m:r><m:t>πr</m:t></m:r><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:oMath>', r(' square units.'))), 'Area is πrx2 square units.\n');
  // the result of a field inside another field's instruction is no text
  assert.equal(await word(p(r('Total: '), fld('begin'), instr(' IF '), field(' PAGE ', '2'), instr(' = 1 "one" "many" '), fld('separate'), r('many'), fld('end'), r(' pages.'))), 'Total: many pages.\n');
  assert.equal(await word(p(r('left'), '<w:r><w:ptab w:relativeTo="margin" w:alignment="right" w:leader="none"/></w:r>', r('right'))), 'left\tright\n');
});

test('Word: the main part by another name, and files that are no .docx', async () => {
  const body = part('document', '<w:body>' + p(r('The main part has another name.')) + '</w:body>');
  assert.equal(await readFile('other.docx', zip({ '_rels/.rels': rels([['rId1', 'officeDocument', 'word/document2.xml']]), 'word/document2.xml': body })), 'The main part has another name.\n');
  assert.equal(await readFile('plain.docx', zip({ 'word/document.xml': body })), 'The main part has another name.\n');
  const old = Uint8Array.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1].concat(Array(600).fill(0)));
  await assert.rejects(readFile('old.doc', old), /older Word file/);
  await assert.rejects(readFile('locked.docx', old), /protected with a password/);
  await assert.rejects(readFile('sheet.xls', old), /isn’t plain text, a PDF, or a Word or LibreOffice Writer document/);
  await assert.rejects(readFile('broken.docx', zip({ 'word/document.xml': '<w:document ' + NS + '><w:body>' })), /This Word file looks damaged/);
});

/* ---------- the LibreOffice reader ---------- */
const ODF = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0"';
// The parts of a LibreOffice file (.odt) with this body (auto: the automatic styles of its text; pages: the page styles,
// with their headers and footers), and the text Diffy reads from it.
const odf = (body, auto, pages, type) => zip({ mimetype: type || 'application/vnd.oasis.opendocument.text',
  'content.xml': '<office:document-content ' + ODF + '><office:automatic-styles>' + (auto || '') + '</office:automatic-styles><office:body><office:text>' + body + '</office:text></office:body></office:document-content>',
  ...pages ? { 'styles.xml': '<office:document-styles ' + ODF + '><office:master-styles>' + pages + '</office:master-styles></office:document-styles>' } : {} });
const odt = (...parts) => readFile('test.odt', odf(...parts));
const tp = (...parts) => '<text:p>' + parts.join('') + '</text:p>', span = (name, text) => '<text:span text:style-name="' + name + '">' + text + '</text:span>';
const look = (name, props, family) => '<style:style style:name="' + name + '" style:family="' + (family || 'text') + '"><style:text-properties ' + props + '/></style:style>';
const cells = (...rows) => rows.map(list => '<table:table-row>' + list.map(c => c === null ? '<table:covered-table-cell/>' : '<table:table-cell>' + c + '</table:table-cell>').join('') + '</table:table-row>').join('');
const note = (kind, text) => '<text:note text:note-class="' + kind + '"><text:note-citation>*</text:note-citation><text:note-body>' + text + '</text:note-body></text:note>';

test('LibreOffice: paragraphs, headings and lists, with the spaces, tabs and line breaks the file shows', async () => {
  // A space more than one is written <text:s>, and the spaces, tabs and line ends of the file itself count as one
  // space, none at the start of a paragraph: so a file written out with indentation reads the same. The figure of a
  // numbered heading or list item is the program's, as in Word, and left out.
  assert.equal(await odt('<text:h text:outline-level="1"><text:number>1.</text:number>Terms</text:h>' +
    tp('Rent is due <text:s text:c="2"/>monthly.<text:tab/>Late fees<text:line-break/>apply.') +
    '\n  <text:p>\n    Written out\t with\n    <text:span>indentation</text:span>.</text:p>\n  ' + tp('<text:s/>One space first.') +
    '<text:list><text:list-item><text:number>2.</text:number><text:p>An item</text:p><text:list><text:list-item><text:p>A sub-item</text:p></text:list-item></text:list></text:list-item></text:list>' + tp()),
  'Terms\n\nRent is due   monthly.\tLate fees\napply.\n\nWritten out with indentation.\n\n One space first.\n\nAn item\n\nA sub-item\n');
});

test('LibreOffice: a run of spaces is at most 65,535 long, as LibreOffice reads it', async () => {
  // (the file says how many: LibreOffice shows at most 65,535, and one run of hundreds of millions would freeze the tab)
  const run = c => odt(tp('a<text:s text:c="' + c + '"/>b'));
  assert.equal(await run(70000), 'a' + ' '.repeat(65535) + 'b\n');
  assert.equal(await run(2000000000), 'a' + ' '.repeat(65535) + 'b\n');
});

test('LibreOffice: a table is read row by row', async () => {
  // as a Word table is; a cell merged into the one before it (covered) is no cell of its own
  assert.equal(await odt(tp('Before.') + '<table:table><table:table-column table:number-columns-repeated="3"/><table:table-header-rows>' + cells([tp('Variety'), tp('Wheels'), tp('Notes')]) + '</table:table-header-rows>' + cells(
    [tp('Old Chandler'), tp('118'), tp()],
    [tp('Two') + tp('paragraphs'), '<table:table>' + cells([tp('inner a'), tp('inner b')]) + '</table:table>', tp('one<text:line-break/>two')],
    ['<text:p>Merged</text:p>', null, tp('x')],
    [tp(), tp(), tp()]) + '</table:table>' + tp('After.')),
  'Before.\n\nVariety | Wheels | Notes\n\nOld Chandler | 118\n\nTwo paragraphs | inner a | inner b | one two\n\nMerged | x\n\nAfter.\n');
});

test('Word and LibreOffice: a payment that switches columns in a nested table is a change', async () => {
  const docx = rows => word(table([[p(r('May')), table(rows.map(row => row.map(t => p(r(t))))) + p(), p(r('End'))]]));
  const grid = rows => '<table:table>' + cells(...rows) + '</table:table>';
  const writer = rows => odt(grid([[tp('May'), grid(rows.map(row => row.map(t => tp(t)))) + tp(), tp('End')]]));
  for (const open of [docx, writer]) {
    const statement = (debit, credit) => open([['Item', 'Debit', 'Credit'], ['Rent', debit, credit]]);
    const a = await statement('500', ''), b = await statement('', '500');
    assert.equal(a, 'May | Item | Debit | Credit Rent | 500 | End\n');
    assert.equal(b, 'May | Item | Debit | Credit Rent |  | 500 | End\n');
    const diff = E.compare(a, b);
    assert.ok(diff.order.some(id => !['space', 'typo'].includes(diff.hunks[id].cat)));
  }
});

test('Word: a merged label keeps a payment in its column in a nested table', async () => {
  const cell = t => p(r(t)), head = ['Item', 'Debit', 'Credit'].map(cell);
  const statement = rows => word(table([[cell('Tenant statement') + table([head, rows]) + p()]]));
  const span = n => '<w:tcPr><w:gridSpan w:val="' + n + '"/></w:tcPr>' + cell('Rent');
  const a = await statement([cell('Rent'), cell('500'), p()]), b = await statement([span(2), cell('500')]);
  assert.equal(a, 'Tenant statement Item | Debit | Credit Rent | 500\n');
  assert.equal(b, 'Tenant statement Item | Debit | Credit Rent |  | 500\n');
  assert.equal(await statement([cell('Rent'), p(), cell('500')]), b);
  assert.equal(await statement([span(1), cell('500'), p()]), a);
  assert.equal(await word(table([head, [span(2), cell('500')]])), 'Item | Debit | Credit\n\nRent |  | 500\n');
  // A merged heading and two adjacent descriptions do not add an empty data column.
  assert.equal(await word(table([head, [span(2), cell('Notes')]])), 'Item | Debit | Credit\n\nRent | Notes\n');
  assert.equal(await statement([span(3), cell('500')]), 'Tenant statement Item | Debit | Credit Rent |  |  | 500\n');
  const M = E.compare(a, b);
  assert.ok(M.order.some(id => !['space', 'typo'].includes(M.hunks[id].cat)));
  assert.equal(acceptAll(M), b); assert.equal(rejectAll(M), a);
});

test('Word: a payment in the first row still moves when its label spans two columns', async () => {
  const rent = '<w:tcPr><w:gridSpan w:val="2"/></w:tcPr>' + p(r('Rent')), amount = p(r('USD 500'));
  const debit = await word(table([[p(r('Rent')), amount, p()]])), credit = await word(table([[rent, amount]]));
  assert.equal(debit, 'Rent | USD 500\n');
  assert.equal(credit, 'Rent |  | USD 500\n');
  assert.equal(await word(table([[p(r('Rent')), p(), amount]])), credit);
  // A technical diagram uses several wide cells to line up the bits in a byte.
  const bit = '<w:tcPr><w:gridSpan w:val="2"/></w:tcPr>' + p(r('0'));
  assert.equal(await word(table([[p(r('byte 1')), bit, p(r('1')), bit]])), 'byte 1 | 0 | 1 | 0\n');
});

test('Word and LibreOffice: widening a label keeps a currency amount under the right heading', async () => {
  const head = ['Item', 'Debit', 'Credit'], asWord = t => p(r(t));
  const wordRow = row => word(table([head.map(asWord), row]));
  const writerRow = row => odt('<table:table>' + cells(head.map(t => tp(t))) + '<table:table-row>' + row + '</table:table-row></table:table>');
  const cell = (t, attr = '') => '<table:table-cell' + attr + '>' + tp(t) + '</table:table-cell>';
  for (const value of ['500', 'USD 500', '500 EUR', '€500']) {
    const debit = 'Item | Debit | Credit\n\nRent | ' + value + '\n', credit = debit.replace('Rent | ', 'Rent |  | ');
    assert.equal(await wordRow(['Rent', value, ''].map(asWord)), debit);
    assert.equal(await wordRow(['<w:tcPr><w:gridSpan w:val="2"/></w:tcPr>' + asWord('Rent'), asWord(value)]), credit);
    assert.equal(await writerRow(cell('Rent') + cell(value) + cell('')), debit);
    assert.equal(await writerRow(cell('Rent', ' table:number-columns-spanned="2"') + '<table:covered-table-cell/>' + cell(value)), credit);
  }
  const skipped = n => word('<w:tbl><w:tr><w:trPr><w:gridBefore w:val="' + n + '"/></w:trPr><w:tc>' + asWord('500') + '</w:tc></w:tr></w:tbl>');
  assert.equal(await skipped(1), ' | 500\n'); assert.equal(await skipped(2), ' |  | 500\n');
  await assert.rejects(skipped(1000000), /damaged/);
  await assert.rejects(writerRow(cell('Rent', ' table:number-columns-spanned="1000000"') + cell('500')), /damaged/);
});

test('LibreOffice: footnotes and endnotes are numbered and listed at the end', async () => {
  assert.equal(await odt(tp('Body text.', note('footnote', tp('A note with a <text:a xlink:type="simple" xlink:href="https://example.org/note">link</text:a>.')), ' More text.', note('endnote', tp('An endnote.') + tp('Its second paragraph.')))),
    'Body text.[1] More text.[2]\n\n[1] A note with a [link](https://example.org/note).\n\n[2] An endnote. Its second paragraph.\n');
});

test('LibreOffice: tracked changes are read as accepted', async () => {
  // The file keeps what a tracked change deleted apart from the text, with who deleted it and when; what it inserted
  // stands in the text.
  const info = '<office:change-info><dc:creator>A. Writer</dc:creator><dc:date>2026-11-30T10:00:00</dc:date></office:change-info>';
  assert.equal(await odt('<text:tracked-changes><text:changed-region text:id="ct1"><text:deletion>' + info + tp('not ') + '</text:deletion></text:changed-region><text:changed-region text:id="ct2"><text:insertion>' + info + '</text:insertion></text:changed-region></text:tracked-changes>' +
    tp('The tenant may <text:change text:change-id="ct1"/>sublet <text:change-start text:change-id="ct2"/>the whole flat<text:change-end text:change-id="ct2"/>.')),
  'The tenant may sublet the whole flat.\n');
});

test('LibreOffice: struck-through words and the address of a link are written the Markdown way', async () => {
  // Words struck through by hand, one passage after another, a whole paragraph, and words in it that are not. A note
  // in struck-through words is not struck through itself.
  assert.equal(await odt(tp('Kept. ', span('S', 'Figures are '), span('S', 'provisional'), span('D', ' until audited. '), span('N', 'Not struck'), ' and shown.') +
    '<text:p text:style-name="SP">Struck <text:span text:style-name="N">not</text:span> struck' + note('footnote', tp('A note.')) + '</text:p>',
  look('S', 'style:text-line-through-style="solid"') + look('D', 'style:text-line-through-style="solid" style:text-line-through-type="double"') + look('N', 'style:text-line-through-style="none"') + look('SP', 'style:text-line-through-style="solid"', 'paragraph')),
  'Kept. ~~Figures are provisional until audited.~~ Not struck and shown.\n\n~~Struck~~ not ~~struck~~[1]\n\n[1] A note.\n');
  // a link whose words are its address says it already, and a link to a place in the same file has none
  assert.equal(await odt(tp('See the <text:a xlink:type="simple" xlink:href="https://example.org/accounts/2026">Society website</text:a> or <text:a xlink:href="https://example.org/a">https://example.org/a</text:a> or <text:a xlink:href="#Top">the top</text:a>.') +
    tp('<text:a xlink:href="https://example.org/a page">these words</text:a>.')),
  'See the [Society website](https://example.org/accounts/2026) or https://example.org/a or the top.\n\n[these words](<https://example.org/a page>).\n');
  // so a link that keeps its words and points somewhere else is a flagged change
  const link = to => odt(tp('See the <text:a xlink:href="' + to + '">Society website</text:a>.'));
  assert.deepEqual(labels(E.compare(await link('https://example.org/2026'), await link('https://example.org/2026-revised'), {})), ['Link changed [link]']);
});

test('LibreOffice: a link written in pieces is one link', async () => {
  // LibreOffice writes one link in pieces where its look changes. Pieces side by side, to the same address, are one link,
  // so a draft that holds the link whole reads the same; with anything between them, they are two.
  const a = (t, to) => '<text:a xlink:type="simple" xlink:href="' + (to || 'https://example.org/ipr') + '">' + t + '</text:a>';
  assert.equal(await odt(tp('See ' + a('the ') + a(span('B', 'IPR')) + a(' page') + ' and ' + a('https://example.org/') + a('ipr') + '.')),
    'See [the IPR page](https://example.org/ipr) and https://example.org/ipr.\n');
  assert.equal(await odt(tp(a('one', 'https://a.example/') + a('two', 'https://b.example/') + ' ' + a('three', 'https://b.example/'))),
    '[one](https://a.example/)[two](https://b.example/) [three](https://b.example/)\n');
});

test('LibreOffice: hidden text, comments and the descriptions of images are left out; text boxes are read', async () => {
  const comment = '<office:annotation><dc:creator>A. Reviewer</dc:creator><dc:date>2026-11-30T10:00:00</dc:date><text:p>Is this right?</text:p></office:annotation>';
  const image = '<draw:frame draw:name="Photo"><draw:image xlink:href="Pictures/photo.png"><svg:title>Photo</svg:title><svg:desc>The house from the street</svg:desc></draw:image></draw:frame>';
  assert.equal(await odt(tp('Shown', span('H', ' hidden'), ' and', comment, ' kept.<office:annotation-end/>') + '<text:p text:style-name="HP">A hidden paragraph.</text:p>' +
    '<text:section text:name="S1" text:display="none">' + tp('A hidden section.') + '</text:section>' + tp('Shown <text:variable-set text:name="x" text:display="none">42</text:variable-set>too.') +
    tp('See', image, ' the house.<draw:frame><draw:text-box>' + tp('In a box.') + '</draw:text-box></draw:frame>') + tp('Date: <loext:content-control>1 May 2026</loext:content-control>'),
  look('H', 'text:display="none"') + look('HP', 'text:display="none"', 'paragraph')),
  'Shown and kept.\n\nShown too.\n\nSee the house.\n\nIn a box.\n\nDate: 1 May 2026\n');
});

test('LibreOffice: the headers and footers of the page styles in use, page numbers left out', async () => {
  // As in a Word file: headers first, footers last, each once. A page style counts when it is the first, or a style
  // starts it; one left over from a template (here Leftover) shows on no page, and neither does a footer switched off.
  const page = (name, ...parts) => '<style:master-page style:name="' + name + '">' + parts.join('') + '</style:master-page>';
  const hf = (tag, ...paras) => '<style:' + tag + (tag === 'footer-left' ? ' style:display="false"' : '') + '>' + paras.join('') + '</style:' + tag + '>';
  assert.equal(await odt('<text:p text:style-name="P1">Body text.</text:p>', '<style:style style:name="P1" style:family="paragraph" style:master-page-name="Landscape"/>',
    page('Default', hf('header', tp('Society · DRAFT')), hf('header-left', tp('Society · DRAFT')), hf('footer', tp('Page <text:page-number text:select-page="current">3</text:page-number> of <text:page-count>12</text:page-count>')), hf('footer-left', tp('Switched off'))) +
    page('Leftover', hf('footer', tp('[Document Identifier]'))) + page('Landscape', hf('header', tp()), hf('footer', tp('Zebra Ltd')))),
  'Society · DRAFT\n\nBody text.\n\nPage # of #\n\nZebra Ltd\n');
});

test('LibreOffice: the same document from Word and from LibreOffice reads the same', async () => {
  // so a Word file and the LibreOffice file it was saved as compare as the same text
  const fromWord = await word(p(r('Rent: '), r('€900', '<w:strike/>'), r(' €950 a month.'), '<w:r><w:footnoteReference w:id="2"/></w:r>') + table([[p(r('Tenant')), p(r('Anna Schmidt'))]]) + p(r('See '), '<w:hyperlink r:id="rId7">' + r('the terms') + '</w:hyperlink>', r('.')), {
    'word/footnotes.xml': part('footnotes', '<w:footnote w:id="2">' + p(r(' Due on the first day.')) + '</w:footnote>'), 'word/footer1.xml': part('ftr', p(r('Page '), field(' PAGE ', '1'))) },
  [['rId6', 'footnotes', 'footnotes.xml'], ['rId7', 'hyperlink', 'https://example.org/terms', true], ['rId8', 'footer', 'footer1.xml']]);
  const fromLibreOffice = await odt(tp('Rent: ', span('S', '€900'), ' €950 a month.', note('footnote', tp('Due on the first day.'))) + '<table:table>' + cells([tp('Tenant'), tp('Anna Schmidt')]) + '</table:table>' + tp('See <text:a xlink:href="https://example.org/terms">the terms</text:a>.'),
    look('S', 'style:text-line-through-style="solid"'), '<style:master-page style:name="Standard"><style:footer>' + tp('Page <text:page-number>1</text:page-number>') + '</style:footer></style:master-page>');
  assert.equal(fromLibreOffice, fromWord);
  assert.equal(fromWord, 'Rent: ~~€900~~ €950 a month.[1]\n\nTenant | Anna Schmidt\n\nSee [the terms](https://example.org/terms).\n\n[1] Due on the first day.\n\nPage #\n');
});

test('LibreOffice: files that are no text document, or damaged', async () => {
  // A spreadsheet is a LibreOffice file too (and the file's name may say .odt). A file that says it is a text document
  // and has no text, or text that can't be read, is damaged.
  await assert.rejects(odt(tp('A sheet.'), '', null, 'application/vnd.oasis.opendocument.spreadsheet'), /“test.odt” isn’t plain text, a PDF, or a Word or LibreOffice Writer document/);
  await assert.rejects(readFile('broken.odt', zip({ mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml': '<office:document-content ' + ODF + '><office:body>' })), /This LibreOffice file looks damaged/);
  await assert.rejects(readFile('empty.odt', zip({ mimetype: 'application/vnd.oasis.opendocument.text' })), /This LibreOffice file looks damaged/);
  // a file locked with a password has its text scrambled, and its list of parts says so
  await assert.rejects(readFile('locked.odt', zip({ mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml': '\u0007ÿ scrambled',
    'META-INF/manifest.xml': '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"><manifest:encryption-data manifest:checksum-type="SHA1/1K"/></manifest:file-entry></manifest:manifest>' })), /This LibreOffice file is protected with a password/);
  // what the file is, not its name, decides how it is read
  assert.equal(await readFile('renamed.docx', odf(tp('Read all the same.'))), 'Read all the same.\n');
});

test('a changed link destination stays visible even when the label is the old URL', async () => {
  const label = 'https://example.org/terms', http = 'http://example.org/terms';
  const readers = [
    (s, target) => readFile('terms.pdf', drawn({ c: words(s), more: '/Annots[<</Subtype/Link/Rect[70 695 300 712]/A<</S/URI/URI(' + target + ')>>>>]' })),
    (s, target) => word(p('<w:hyperlink r:id="rId7">' + r(s) + '</w:hyperlink>'), null, [['rId7', 'hyperlink', target, true]]),
    (s, target) => odt(tp('<text:a xlink:href="' + target + '">' + s + '</text:a>')),
  ];
  for (const open of readers) {
    const a = await open(label, label);
    assert.equal(a, label + '\n');
    for (const target of [http, label + '/']) {
      const b = await open(label, target), M = E.compare(a, b, { markdown: true });
      assert.equal(b, '[' + label + '](' + target + ')\n');
      assert.ok(M.order.some(id => M.hunks[id].flags.includes('link')));
      assert.equal(acceptAll(M), b); assert.equal(rejectAll(M), a);
    }
    const bare = 'example.org/terms';
    assert.notEqual(await open(bare, http), await open(bare, label));
  }
});

/* ---------- PDF files: what makes one, and how it is read in turns (the reader's own tests are in the pdf-… files) ---------- */
test('PDF: a file is one by its first bytes, or by its name if they come a little later; a text that mentions them stays a text', async () => {
  const file = drawn([words('The fee is 100 euros.')]), bytes = s => new TextEncoder().encode(s), late = n => new Uint8Array(Buffer.concat([Buffer.alloc(n, 32), file]));
  assert.deepEqual(await openFile('contract.pdf', file), { text: 'The fee is 100 euros.\n', warnings: [], enc: 'utf-8' });
  assert.equal(await readFile('renamed.docx', file), 'The fee is 100 euros.\n'); // what the file is, not its name, decides how it is read
  assert.equal(await readFile('late.PDF', late(1000)), 'The fee is 100 euros.\n');
  for (const s of ['A file that starts with %PDF-1.7 is a PDF.\n', '%PDF is what it starts with.\n']) assert.equal(await readFile('notes.txt', bytes(s)), s);
  await assert.rejects(readFile('notes.txt', bytes('%PDF-1.7 and nothing else')), /^Error: This PDF looks damaged/);
  assert.match(html, /<input type="file" id="fileIn"[^>]* accept="[^"]*\.pdf,/);
});

test('PDF: the page gets a turn between two pages, and a file nobody waits for any more is not read to its end', async () => {
  const file = drawn(Array.from({ length: 6 }, (_, i) => words('Clause ' + (i + 1) + ' of the agreement.')));
  let asked = 0; await assert.rejects(openFile('long.pdf', file, () => ++asked < 3)); assert.equal(asked, 3);
  let turns = 0, on = true; const other = () => { if (on) { turns++; setImmediate(other); } }; setImmediate(other);
  assert.match((await openFile('long.pdf', file, () => true)).text, /^Clause 1 [^]*Clause 6 /); on = false; assert.ok(turns >= 5, turns + ' turns in 6 pages');
});

/* ---------- text that changed places ---------- */
test('of two pieces of text that changed places, the lighter one is what moved', () => {
  // two list items changed places and a third was edited on the spot: the edit is read where it stands. (Which of
  // the two came out as "moved" used to be chance, and the bigger block could travel with the edit inside it.)
  const M = E.compare('- Bring your passport\n- Arrive two hours early\n- Check in online\n- Pack light\n', '- Check in online\n- Bring your passport\n- Arrive three hours early\n- Pack light\n', {});
  assert.deepEqual(labels(M), ['Paragraph moved', 'Reworded [number]']);
  assert.equal(E.textOf(M.B, M.hunks[M.order[0]].b, 0), '- Check in online');
  // a short paragraph and a long one changed places: the short one moved, whichever of them came first
  const long = 'The Supplier shall deliver the Goods to the Delivery Address within thirty days of the order.', short = 'Risk passes on delivery.';
  for (const [x, y] of [[long, short], [short, long]]) {
    const R = E.compare('Intro stays.\n\n' + x + '\n\n' + y + '\n\nEnd stays.\n', 'Intro stays.\n\n' + y + '\n\n' + x + '\n\nEnd stays.\n', {});
    assert.deepEqual(R.order.map(id => label(R.hunks[id]) + ': ' + E.textOf(R.B, R.hunks[id].b, 0)), ['Paragraph moved: ' + short]);
  }
});

/* ---------- smaller things ---------- */
test('a figure changed next to a table cell that was added is a change of its own', () => {
  assert.deepEqual(read('Cat | 10.3% | Stable', 'Cat | 56.8% | New owner | Stable'), ['Reworded [number]', 'Added']);
});

test('one kind of formatting put for another is named', () => {
  assert.deepEqual(read('This is **very** important.', 'This is *very* important.'), ['Bold → italics']);
  assert.deepEqual(read('This is **very** important.', 'This is very important.'), ['Bold removed']);
});

test('the preview of a change in word order runs from its first mark to its last', () => {
  // the words that moved say nothing alone: this one read “not” → “not”
  const M = E.compare('The tenant may not sublet, and the landlord must repair the roof.\n', 'The tenant may sublet, and the landlord must not repair the roof.\n', {});
  const [a, b] = E.spanOf(M, M.hunks[M.order[0]]);
  assert.deepEqual([E.textOf(M.A, a, 0), E.textOf(M.B, b, 0)], ['not sublet, and the landlord must', 'sublet, and the landlord must not']);
});

test('a section that moved takes its heading along, also when the heading was renamed', () => {
  // a heading is a word or two: alone it is no move, next to moved text at both of its places it went along
  const P = list => list.join('\n\n') + '\n';
  const pay = 'We pay monthly, on the last working day of the month.', notice = 'Either party may end this agreement by giving thirty days of notice in writing.';
  const M = E.compare(P(['Scope', 'This covers all staff.', 'Payment', pay, 'Notice', notice]), P(['Scope', 'This covers all staff.', 'Notice period', notice, 'Payment', pay]), {});
  assert.deepEqual(M.order.map(id => label(M.hunks[id]) + ': ' + E.textOf(M.B, M.hunks[id].b, 0)), ['Paragraph moved: Payment ¶ ' + pay, 'Added: period']);
  // the heading of the moved section itself renamed: an edit made on the way, decided apart from the move
  assert.deepEqual(read('# Scope\n\nThis covers all staff.\n\n# Payment\n\nWe pay monthly.\n\n# Notice\n\nGive 30 days.', '# Scope\n\nThis covers all staff.\n\n# Notice period\n\nGive 30 days.\n\n# Payment\n\nWe pay monthly.'), ['Paragraph moved & edited', 'Added']);
  // a short answer that is found again elsewhere, with nothing moved beside it, is still no move
  assert.deepEqual(read('Yes.\n\nThe first paragraph stays here.\n\nThe second paragraph stays too.', 'The first paragraph stays here.\n\nThe second paragraph stays too.\n\nYes.'), ['Paragraph removed', 'Paragraph added']);
});

test('inline: a paragraph taken out and another put in its place are two paragraphs', () => {
  // two changes since 1.0.5, and drawn in one paragraph they ran together: "…admit women.Extend the misting…"
  const M = E.compare('Intro stays the same.\n\nThe charter was amended in 1923 to admit women.\n\nClosing stays the same.\n', 'Intro stays the same.\n\nExtend the misting array to Chambers 6 and 7.\n\nClosing stays the same.\n', {});
  assert.match(E.renderUnified(M, {}), /women\.<\/del><\/span><\/p><p [^>]*blk-ins[^>]*><span [^>]*><ins class="i">Extend/);
  // one change stays one paragraph: a first word put for another, a sentence rewritten
  const paras = (a, b) => (E.renderUnified(E.compare(a + '\n', b + '\n', {}), {}).match(/<p /g) || []).length;
  assert.equal(paras('Customers may cancel at any time.', 'Clients may cancel at any time.'), 1);
  assert.equal(paras('Our team worked hard to finish the project before the deadline despite many setbacks.', 'Despite numerous obstacles, the project was completed on schedule thanks to the team\'s dedication.'), 1);
});

test('paragraphs taken out and unrelated ones put in come as two blocks, not one by one in turn', () => {
  // the breaks between them used to be paired off by position: removed, added, removed, added, removed, added
  const P = list => list.join('\n\n') + '\n', ends = ['The intro stays the same in both drafts.', 'The closing stays the same in both drafts.'];
  const out = ['The charter was amended in 1923 to admit women.', 'Members pay their dues before the spring meeting.', 'The cellar is inspected by the warden each month.'];
  const put = ['Extend the misting array to Chambers 6 and 7.', 'Order two hundred oak shelves from the joiner.', 'A new hygrometer goes into every ripening room.'];
  const a = P([ends[0], ...out, ends[1]]), b = P([ends[0], ...put, ends[1]]), M = E.compare(a, b, {});
  assert.deepEqual(labels(M), ['Paragraph removed [number]', 'Paragraph removed', 'Paragraph removed [scope]', 'Paragraph added [number, name]', 'Paragraph added [number]', 'Paragraph added [scope]']);
  assert.equal(acceptAll(M), b); assert.equal(rejectAll(M), a);
  // each is still decided by itself: the second paragraph kept, the second new one taken
  assert.equal(E.merge(M, h => h === M.hunks[M.order[4]]), P([ends[0], ...out, put[1], ends[1]]));
  // paragraphs rewritten where they stood are still read one against the other
  assert.deepEqual(read('Intro stays.\n\nThe committee meets on the first Monday of each month in the hall.\n\nMembers of the committee serve for two years.\n\nEnd stays.',
    'Intro stays.\n\nMeetings of the committee take place monthly, usually in the old hall.\n\nA member serves on the committee for a term of three years.\n\nEnd stays.').length, 2);
  // and the heading of a section that moved goes with it, also beside a paragraph that was replaced
  const pay = 'We pay monthly, on the last working day of the month.', notice = 'Either party may end this agreement by giving thirty days of notice.';
  const R = E.compare(P(['Scope', 'Payment', pay, 'Notice', notice, out[0], ends[1]]), P(['Scope', 'Notice', notice, 'Payment', pay, put[0], ends[1]]), {});
  assert.deepEqual(R.order.map(id => label(R.hunks[id]) + ': ' + (E.textOf(R.B, R.hunks[id].b, 0) || E.textOf(R.A, R.hunks[id].a, 0))), ['Paragraph moved: Payment ¶ ' + pay, 'Paragraph removed [number]: ' + out[0], 'Paragraph added [number, name]: ' + put[0]]);
});

/* ---------- found by a stress test of 1.0.6 ---------- */
test('a name respelled by one letter is still a changed name', () => {
  // a doubled letter or an ie/ei swap is how names differ, so for a name it is no proof of a typo
  for (const [a, b] of [['Philip', 'Phillip'], ['Neil', 'Niel'], ['Matthew', 'Mathew']])
    assert.deepEqual(read('The lease is signed by ' + a + ' Carter today.', 'The lease is signed by ' + b + ' Carter today.'), ['Look-alike word [name, lookalike]'], a + ' → ' + b);
  // a well-known misspelling put right is a spelling fix, in a name or not
  assert.deepEqual(read('The Comittee met today.', 'The Committee met today.'), ['Spelling']);
  assert.deepEqual(read('The comittee recieved it.', 'The committee received it.'), ['Spelling', 'Spelling']);
  // a term a contract defines has one spelling: a letter put right in it is a spelling fix
  for (const [a, b] of [['The Tennant shall pay.', 'The Tenant shall pay.'], ['This Agreemment ends.', 'This Agreement ends.'], ['Each Partyy signs.', 'Each Party signs.'], ['Notice to the “Landlordd” today.', 'Notice to the “Landlord” today.']])
    assert.deepEqual(read(a, b), ['Spelling'], a);
});

test('the unit or the currency of a figure is no name', () => {
  assert.deepEqual(flagsOf('The call is at 9 AM on the day.', 'The call is at 9 PM on the day.'), ['number: “9 AM” → “9 PM”']);
  assert.deepEqual(flagsOf('The plan gives you 5 GB of storage.', 'The plan gives you 5 TB of storage.'), ['number: “5 GB” → “5 TB”']);
  assert.deepEqual(flagsOf('The fee is USD 500 per year.', 'The fee is EUR 500 per year.'), ['number: “USD 500 per year” → “EUR 500 per year”']);
  assert.deepEqual(flagsOf('The signal is 5 Hz today.', 'The signal is 5 kHz today.'), ['number: “5 Hz” → “5 kHz”']);
});

test('an emoji changes as a whole: its joiners and colour marks are no hidden characters', () => {
  const ZWJ = chr(0x200D), family = last => chr(0x1F468) + ZWJ + chr(0x1F469) + ZWJ + chr(last);
  const M = E.compare('Our ' + family(0x1F467) + ' went home.\n', 'Our ' + family(0x1F466) + ' went home.\n', {});
  assert.deepEqual(labels(M), ['Emoji changed [tone]']);
  assert.ok(!/class="ctl"/.test(E.renderUnified(M, {})), 'no badge inside the emoji');
  assert.deepEqual(read('I ' + chr(0x2764, 0xFE0F) + ' it.', 'I ' + chr(0x1F44D) + ' it.'), ['Emoji changed [tone]']);
  // a hidden character between two emoji is still one
  assert.deepEqual(read('Our ' + chr(0x1F468, 0x1F469) + ' went.', 'Our ' + chr(0x1F468, 0x200B, 0x1F469) + ' went.'), ['Hidden character added [lookalike]']);
});

test('"one" and "first" are figures where the other side has a figure', () => {
  assert.deepEqual(flagsOf('He came first in the race.', 'He came second in the race.'), ['number: “first” → “second”']);
  assert.deepEqual(flagsOf('We need one copy of it.', 'We need two copies of it.'), ['number: “one” → “two”']);
  // and still no figure where the other side has none
  assert.deepEqual(read('We suggest you think about it.', 'We suggest you first think about it.'), ['Added']);
  assert.deepEqual(read('He came first.', 'He came 1st.'), ['Number format']);
});

test('a text file in an old encoding is read in the right alphabet', async () => {
  // (These use Node's decoders. A browser's can differ for bytes no real text holds, so a change to how encodings are
  // told apart is worth a check in a browser too.)
  // Windows-1252 is the Western one and Windows-1251 the Cyrillic one: the same bytes stand for other letters
  const W = { '€': 0x80, '’': 0x92, '“': 0x93, '”': 0x94, '—': 0x97 };
  const western = s => Uint8Array.from(Array.from(s, c => c.codePointAt(0) < 0x100 ? c.codePointAt(0) : W[c]));
  const cyrillic = s => Uint8Array.from(Array.from(s, c => { const n = c.codePointAt(0); return n < 0x80 ? n : n >= 0x410 && n <= 0x44F ? 0xC0 + n - 0x410 : W[c]; }));
  for (const s of ['Café naïve résumé — “smart” costs €5.', 'It costs €5 today.', 'He said “hello” — that’s fine.', 'Le café est à côté de la gare, près du marché.', 'Größe: 5 × 3 m, Übergabe am Montag.',
    // an apostrophe and the letter after it are also one Chinese or Korean character: "It’s" is not "It抯"
    'It’s fine, don’t worry.', 'We’re sure it’s done.', 'I’m here and you’ll see.'])
    assert.equal(await readFile('western.txt', western(s)), s);
  for (const s of ['Привет, мир. Это проверка текста.', 'Договор вступает в силу — “сегодня”.'])
    assert.equal(await readFile('cyrillic.txt', cyrillic(s)), s);
  // short Japanese read as Western can look like words ("ƒJƒ^"): Japanese is tried first
  assert.equal(await readFile('japanese.txt', Uint8Array.from([0x83, 0x4A, 0x83, 0x5E, 0x83, 0x4A, 0x83, 0x69])), 'カタカナ');
  // Japanese, Chinese and Korean share their bytes, and a Latin word may stand right beside their characters
  for (const [s, hex] of [
    ['このファイルはDiffyで開きます。', '82b182cc837483408343838b82cd446966667982c58a4a82ab82dc82b78142'], // Shift_JIS
    ['日本語の文章です。', 'c6fccbdcb8eca4cecab8becfa4c7a4b9a1a3'], // EUC-JP
    ['这是一个测试。', 'd5e2cac7d2bbb8f6b2e2cad4a1a3'], // GB2312
    ['這是一個測試。', 'b36fac4fa440add3b4fab8d5a143'], // Big5
    ['我用iPhone拍照。', 'ced2d3c36950686f6e65c5c4d5d5a1a3'], // GB2312
    ['안녕하세요. 반갑습니다.', 'bec8b3e7c7cfbcbcbfe42e20b9ddb0a9bdc0b4cfb4d92e'], // EUC-KR
    ['Diffy는 무료입니다.', '4469666679b4c220b9abb7e1c0d4b4cfb4d92e'], // EUC-KR
  ]) assert.equal(await readFile('cjk.txt', Uint8Array.from(Buffer.from(hex, 'hex'))), s);
});

test('Turkish, Central European, Greek, Hebrew, Arabic and both Russian encodings are told apart', async () => {
  // an encoder for a one-byte encoding, made from Node's decoder
  const encoder = enc => { const m = new Map(); for (let b = 0; b < 256; b++) try { m.set(new TextDecoder(enc, { fatal: true }).decode(Uint8Array.of(b)), b); } catch (e) { /* no character */ } return s => Uint8Array.from(Array.from(s, c => m.get(c))); };
  for (const [enc, s] of [
    ['windows-1254', 'Şişli’de oturan Ayşe, İstanbul’daki sözleşmeyi imzaladı. Ödeme ağustosta yapılacak.'],
    ['windows-1254', 'Kiracı, kira bedelini her ayın beşinde öder.'],
    ['windows-1250', 'Wynajmujący zobowiązuje się płacić czynsz w złotych. Łódź, środa.'],
    ['windows-1253', 'Καλημέρα σας. Η σύμβαση υπογράφεται σήμερα στην Αθήνα.'],
    ['windows-1255', 'שלום עולם. החוזה נחתם היום בתל אביב.'],
    ['windows-1256', 'مرحبا بالعالم. تم توقيع العقد اليوم في القاهرة.'],
    ['windows-1251', 'Ще не вмерла України і слава, і воля.'],
    ['koi8-r', 'Привет, мир. Договор вступает в силу сегодня.'],
    ['koi8-r', 'съешь же ещё этих мягких французских булок'],
    // a few Russian words in small letters, which also make Greek, Hebrew or Arabic letters in those encodings
    ['windows-1251', 'привет мир'], ['windows-1251', 'договор аренды квартиры подписан сегодня'], ['koi8-r', 'привет мир, как дела'],
    // and Western stays Western, Icelandic too
    ['windows-1252', 'Það er gott að vera hér, sæll og blessaður.'],
    ['windows-1252', 'Größe: 5 m², Übergabe am Montag. Die Straße ist schön.'],
  ]) assert.equal(await readFile('old.txt', encoder(enc)(s)), s, enc);
  // UTF-8 with one stray byte from an old Windows program is still UTF-8, with that byte lost
  const u = new TextEncoder().encode('Sözleşme taraflarının imzası ile yürürlüğe girer. ');
  assert.equal(await readFile('mixed.txt', Uint8Array.from([...u, 0x92, ...u])), 'Sözleşme taraflarının imzası ile yürürlüğe girer. �Sözleşme taraflarının imzası ile yürürlüğe girer. ');
});

test('a file read has plain line endings, as text in a box has', async () => {
  // (the comparison is only ever given the boxes' text, which a browser always gives with plain line endings)
  for (const s of ['First line.\r\nSecond line.\r\n', 'First line.\rSecond line.\r', '\uFEFFFirst line.\r\nSecond line.\n'])
    assert.equal(await readFile('lines.txt', new TextEncoder().encode(s)), 'First line.\nSecond line.\n', JSON.stringify(s));
});

test('a change the filters hide is drawn as plain text', () => {
  const M = E.compare('He said "wait" twice.\n', 'He said “wait” twice.\n', {});
  const html = E.renderUnified(M, { hidden: () => true });
  assert.ok(!/<(ins|del)\b/.test(html) && /class="h [^"]*\boff\b/.test(html), html);
  assert.match(E.renderUnified(M, {}), /<ins\b/);
});

test('a hidden character in front of a clause number does not hide it', () => {
  const nums = opt => E._t.parseDoc(chr(0xFEFF) + '1. Alpha clause here.\n\n2. Beta clause here.\n', opt).toks.filter(t => t.lbl).map(t => t.t);
  assert.deepEqual(nums({ markdown: true }), ['1.', '2.']); // a Markdown list number
  assert.deepEqual(nums({ markdown: false }), ['1', '2']);
});

/* ---------- found by a stress test of 1.0.7, in the browser ---------- */
test('a weekday, a German noun or a line separator is no name', () => {
  // (a plural weekday is a day, as a singular one is: see the test of plural weekdays below)
  assert.deepEqual(flagsOf('The shop in Leeds opens at 9 on Saturdays.', 'On Saturdays, the shop in York opens at 9.').filter(f => f.startsWith('name')), ['name: “Leeds” → “York”']);
  // German writes its nouns with a capital: a noun is no name there, a name beside a title or a first name still is
  assert.deepEqual(read('Die Wohnung hat einen Balkon und die Heizung ist neu.', 'Die Wohnung hat eine Terrasse und die Heitzung ist neu.').filter(l => /name/.test(l)), []);
  assert.deepEqual(read('Die Wohnung liegt in der Straße am Park.', 'Die Wohnung liegt in der Strasse am Park.'), ['ß or ss']);
  assert.deepEqual(flagsOf('Der Vertrag wird von Herr Müller unterschrieben.', 'Der Vertrag wird von Herr Möller unterschrieben.').filter(f => f.startsWith('name')), ['name: “Müller” → “Möller”']);
  // a line separator (U+2028) ends a line as a line break does
  assert.deepEqual(read('Dear Anna,' + chr(0x2028) + 'Thanks for the note.', 'Dear Anna,\nThanks for the note.'), ['Line breaks & blank lines']);
});

test('a name after "by", "said" or "that" is still a name', () => {
  for (const [a, b] of [['Signed by Philip.', 'Signed by Phillip.'], ['Signed by Philip', 'Signed by Phillip'], ['Witnessed by Catherine.', 'Witnessed by Katherine.'], ['“Yes,” said Philip Carter.', '“Yes,” said Phillip Carter.'], ['He knew that Philip Carter left.', 'He knew that Phillip Carter left.'], ['The Philip Carter Trust pays.', 'The Phillip Carter Trust pays.']])
    assert.deepEqual(read(a, b), ['Look-alike word [name, lookalike]'], a);
});

test('two parties that change places are flagged in small letters too', () => {
  assert.deepEqual(flagsOf('The employer pays the employee monthly.', 'The employee pays the employer monthly.'), ['name: Changed places: “employer”, “employee” → “employee”, “employer”']);
  assert.deepEqual(read('The quick brown fox jumps.', 'The brown quick fox jumps.'), ['Word order']);
});

test('one role replaced by another is flagged, even in small letters', () => {
  for (const [a, b] of [
    ['The landlord pays.', 'The tenant pays.'],
    ['The buyer’s copy.', 'The seller’s copy.'],
    ['GitHub employees may only access the content.', 'GitHub personnel may only access the content.'],
    ['The service providers handle requests.', 'The clients handle requests.'],
  ]) {
    for (const [x, y] of [[a, b], [b, a]]) assert.ok(flagsOf(x, y).some(f => f.startsWith('name:')), x);
  }
  // A plural, another term for the same side of a sale, or a role on just one side isn't a switch of roles.
  for (const [a, b] of [['buyer', 'buyers'], ['party', 'parties'], ['witness', 'witnesses'], ['child', 'children'],
    ['third party vendors', 'service providers'], ['customer', 'client'], ['tennant', 'tenant'], ['member', 'buyer']]) {
    assert.deepEqual(flagsOf('Ask the ' + a + ' first.', 'Ask the ' + b + ' first.'), [], a);
  }
  assert.deepEqual(flagsOf('The Buyer pays.', 'The Seller pays.'), ['name: “Buyer” → “Seller”']);
});

test('a role change quotes the words that actually changed, even when a similar role stays', () => {
  const a = 'Notify the customer and the buyer.', b = 'Notify the seller and the customer.';
  assert.deepEqual(flagsOf(a, b), ['name: Role changed: “buyer” → “seller”']);
  assert.deepEqual(flagsOf(b, a), ['name: Role changed: “seller” → “buyer”']);
});

test('a role that becomes singular or plural is still the same role before matching synonyms', () => {
  const a = 'Notify the customers and the buyer.', b = 'Notify the seller and the customer.';
  assert.deepEqual(flagsOf(a, b), ['name: Role changed: “buyer” → “seller”']);
  assert.deepEqual(flagsOf(b, a), ['name: Role changed: “seller” → “buyer”']);
});

test('switching who pays is flagged when both sides use different words for their roles', () => {
  const a = 'The customer pays the supplier.', b = 'The provider pays the client.';
  assert.deepEqual(flagsOf(a, b), ['name: Changed places: “customer”, “supplier” → “provider”, “client”']);
  assert.deepEqual(flagsOf(b, a), ['name: Changed places: “provider”, “client” → “customer”, “supplier”']);
  assert.deepEqual(flagsOf(a, 'The client pays the provider.'), []);
  assert.deepEqual(flagsOf('The providers pay the clients.', 'The customers pay the vendors.'),
    ['name: Changed places: “providers”, “clients” → “customers”, “vendors”']);
});

test('the role check reads the words still in force and skips struck roles', () => {
  assert.deepEqual(flagsOf('The ~~buyer~~ pays.', 'The ~~seller~~ pays.'), []);
  for (const b of ['The ~~buyer~~ seller pays.', 'The seller ~~buyer~~ pays.']) {
    const a = 'The buyer pays.', M = E.compare(a, b, {});
    assert.deepEqual(flagsOf(a, b), ['name: Role changed: “buyer” → “seller”']);
    assert.deepEqual(flagsOf(b, a), ['name: Role changed: “seller” → “buyer”']);
    assert.equal(acceptAll(M), b); assert.equal(rejectAll(M), a);
  }
});

test('adding or removing “certain” or “knowingly” changes the scope of a statement', () => {
  for (const [s, w] of [
    ['We may collect certain information about your device.', 'certain'],
    ['We don’t knowingly collect information from children under 13.', 'knowingly'],
  ]) {
    const plain = s.replace(w + ' ', '');
    assert.deepEqual(flagsOf(s, plain), ['scope: Removed “' + w + '”']);
    assert.deepEqual(flagsOf(plain, s), ['scope: Added “' + w + '”']);
    assert.deepEqual(flagsOf(s, s.replace('information', 'data')), []);
  }
});

test('a switch between “and” and “or” stays visible beside another change of scope', () => {
  const a = 'We cover travel and services.', b = 'We cover travel or certain services.';
  assert.deepEqual(flagsOf(a, b), ['scope: “and” → “or” · Added “certain”']);
  assert.deepEqual(flagsOf(b, a), ['scope: “or” → “and” · Removed “certain”']);
});

test('a clause number replaced by another reads as one figure for another', () => {
  const M = E.compare('Clause 7. Rent is due.\n\nClause 8. The tenant pays.\n', 'Clause 7. Rent is due.\n\nClause 9. The tenant pays.\n', {});
  assert.deepEqual(M.order.flatMap(id => M.hunks[id].finfo.map(f => f[1])), ['“8” → “9”']);
});

/* ---------- found by a code review of 1.0.7 ---------- */
test('German is told by its own words, and its small words, units and currencies name no one', () => {
  // "des", "das", "den", "der" and "die" are words of French, Portuguese, Danish and Dutch too: a name there is still a name
  for (const [a, x, y] of [
    ['Le contrat des deux parties est signé par Marie. Les frais des avocats et des notaires sont partagés.', 'Marie', 'Sophie'],
    ['O contrato das partes foi assinado por Maria. As taxas das partes e das custas são divididas.', 'Maria', 'Ana'],
    ['Aftalen blev underskrevet af Anna den første dag. Der er tre parter, og den sidste er glad for mit forslag.', 'Anna', 'Karen'],
    ['Die overeenkomst werd door Anna getekend. Die partijen werden het eens over den prijs.', 'Anna', 'Eva'],
    // (a contract may give its defined terms a capital after the article)
    ['O contrato das Partes foi assinado por Maria. Os direitos das Partes e as custas das Partes são claros.', 'Maria', 'Ana'],
    ['Le contrat des Parties est signé par Marie. Les droits des Parties et les frais des Parties sont partagés.', 'Marie', 'Sophie'],
  ]) assert.deepEqual(read(a, a.replace(x, y)), ['Reworded [name]'], a);
  // German: a noun after "Diese", "Ihre", "Sie" or "zur" is no name, nor in one short sentence with its articles alone
  for (const [a, x, y] of [
    ['Diese Wohnung ist neu und warm. Der Mieter ist zufrieden und zahlt pünktlich.', 'Wohnung', 'Heizung'],
    ['Wir danken für Ihre Zahlung und die Kaution. Sie ist eingegangen.', 'Zahlung', 'Überweisung'],
    ['Haben Sie Fragen zur Kündigung? Wir helfen gern.', 'Kündigung', 'Miete'],
    ['Der Mieter zahlt die Miete.', 'Miete', 'Kaution'],
  ]) assert.deepEqual(read(a, a.replace(x, y)), ['Reworded'], a);
  assert.deepEqual(flagsOf('Der Mieter zahlt 500 Euro Kaution und die Miete pünktlich.', 'Der Mieter zahlt 500 Dollar Kaution und die Miete pünktlich.'), ['number: “500 Euro” → “500 Dollar”']);
  assert.deepEqual(flagsOf('Der Tarif hat 5 GB Speicher und ist auch günstig.', 'Der Tarif hat 5 TB Speicher und ist auch günstig.'), ['number: “5 GB” → “5 TB”']);
});

test('a plural weekday is a day, "Mars" is no month, and a line that opens "Owned by" names someone', () => {
  assert.deepEqual(flagsOf('The shop is open on Fridays.', 'The shop is open on Thursdays.'), ['number: “Fridays” → “Thursdays”']);
  assert.deepEqual(flagsOf('The probe landed on Mars last year.', 'The probe landed on the moon last year.'), ['name: Removed “Mars”']);
  assert.deepEqual(flagsOf('The boat is ours.\n\nOwned by Jon', 'The boat is ours.\n\nOwned by John'), ['name: “Jon” → “John”']);
  // a heading may hold a "by" too
  assert.deepEqual(read('Termination by Notice\n\nEither party may end this agreement.', 'Termination by Agreement\n\nEither party may end this agreement.'), ['Reworded']);
});

/* ---------- found by a code review and a stress test of round 4 of 1.0.7 ---------- */
test('Polish, Slovak, Afrikaans and Dutch are no German: a name there keeps its flag', () => {
  // "ich" is Polish and Slovak too; Afrikaans has "die" alone, with capitals for its defined terms; a Dutch name holds a "der"
  for (const [a, x, y] of [
    ['Umowa dla ich rodziny została podpisana przez Annę. Ich dzieci mieszkają tutaj.', 'Annę', 'Martę'],
    ['Zmluvu pre ich rodinu podpísal Peter. Ich deti tu bývajú.', 'Peter', 'Martin'],
    ['Die Huurder betaal die Huur aan die Verhuurder. Die Huurder is Johan.', 'Johan', 'Pieter'],
    ['Het contract is getekend door Van der Berg en Van der Meer. Die afspraak geldt voor Anna.', 'Anna', 'Eva'],
  ]) assert.deepEqual(read(a, a.replace(x, y)), ['Reworded [name]'], a);
});

test('German: a unit keeps its capital, and words in capitals or in a Title Case label are no names', () => {
  assert.deepEqual(flagsOf('Der Garten hat 5 Meter Zaun und ist schön.', 'Der Garten hat 5 Kilometer Zaun und ist schön.'), ['number: “5 Meter” → “5 Kilometer”']);
  assert.deepEqual(flagsOf('Der Tank fasst 50 Liter Wasser und ist neu.', 'Der Tank fasst 60 Liter Wasser und ist neu.'), ['number: “50 Liter” → “60 Liter”']);
  assert.deepEqual(read('Der Vertrag WIRD gekündigt, wenn die Miete nicht gezahlt wird.', 'Der Vertrag WURDE gekündigt, wenn die Miete nicht gezahlt wird.'), ['Reworded']);
  assert.deepEqual(read('MIETVERTRAG FÜR WOHNRAUM\n\nDer Mieter zahlt die Miete und ist zufrieden.', 'MIETVERTRAG FÜR GEWERBERAUM\n\nDer Mieter zahlt die Miete und ist zufrieden.'), ['Reworded']);
  assert.deepEqual(read('Monatliche Miete: 500 Euro. Der Mieter zahlt pünktlich und ist zufrieden.', 'Jährliche Miete: 500 Euro. Der Mieter zahlt pünktlich und ist zufrieden.'), ['Reworded']);
  // what a label introduces still names someone
  assert.deepEqual(flagsOf('Vermieter: Anna Schmidt. Der Mieter zahlt die Miete und ist zufrieden.', 'Vermieter: Anna Meier. Der Mieter zahlt die Miete und ist zufrieden.'), ['name: “Schmidt” → “Meier”']);
});

test('a contraction written out is one change, not a form of a word and a word added', () => {
  // deciding "It's → It" and "Added is" apart gave "It's is" or "It done"
  const M = E.compare('It\'s done and the work is over.\n', 'It is done and the work is over.\n', {});
  assert.deepEqual(labels(M), ['Contraction']);
  assert.deepEqual(read('We know he\'s here today.', 'We know he is here today.'), ['Contraction']);
  // a possessive is still a form of its word
  assert.deepEqual(read('The Buyer signs it today.', 'The Buyer\'s agent signs it today.'), ['Word form', 'Added']);
});

/* ---------- found by a code review of 1.0.7, after round 5 ---------- */
test('a pronoun with "\'s" added or taken away is a form of it; "is" written into it is a contraction', () => {
  assert.deepEqual(read('It is everyone\'s duty.', 'It is everyone duty.'), ['Word form']);
  assert.deepEqual(read('We know he left.', 'We know he\'s left.'), ['Word form']);
  assert.deepEqual(read('I know there is time.', 'I know there\'s time.'), ['Contraction']);
});

test('a unit with a capital is still the unit of its figure', () => {
  assert.deepEqual(flagsOf('The supply is 50 Hz AC here.', 'The supply is 60 Hz AC here.'), ['number: “50 Hz” → “60 Hz”']);
  assert.deepEqual(flagsOf('The supply is 50 Hz AC here.', 'The supply is 50 kHz AC here.'), ['number: “50 Hz” → “50 kHz”']);
  assert.deepEqual(flagsOf('You must give 5 Days Notice to us.', 'You must give 10 Days Notice to us.'), ['number: “5 Days” → “10 Days”']);
});

test('a unit or a currency with a capital after a figure such as 1500 is its unit too, so changing it keeps its flag', () => {
  // (a figure that could be a year once lost its unit: "Dollars" → "Euros" had no flag at all, and so was hidden by "Meaning only")
  assert.deepEqual(flagsOf('The Fee Is 1500 Dollars Per Month.', 'The Fee Is 1500 Euros Per Month.'), ['number: “1500 Dollars Per Month” → “1500 Euros Per Month”']);
  assert.deepEqual(flagsOf('The link runs at 1000 Mbps today.', 'The link runs at 1000 Gbps today.'), ['number: “1000 Mbps” → “1000 Gbps”']);
});

test('the flags of England, Scotland and Wales and a picture asked for in plain text are emoji, not hidden characters', () => {
  const tags = s => Array.from(s, c => chr(0xE0000 + c.charCodeAt(0))).join(''), flag = s => chr(0x1F3F4) + tags(s) + chr(0xE007F);
  assert.deepEqual(read('Go team!', 'Go team ' + flag('gbeng') + '!'), ['Emoji added [tone]']);
  assert.deepEqual(read('Go ' + flag('gbeng') + ' now.', 'Go ' + flag('gbsct') + ' now.'), ['Emoji changed [tone]']);
  assert.deepEqual(read('Thanks', 'Thanks ' + chr(0x263A, 0xFE0E)), ['Emoji added [tone]']);
  // other tag letters after a black flag can spell words nobody sees: they stay hidden characters
  assert.deepEqual(read('Go team!', 'Go team ' + flag('ignore') + '!'), ['Hidden character added [lookalike, tone]']);
});

test('a run of invisible marks after an emoji is reported as hidden characters', () => {
  // one mark asking for the picture in colour or in plain text belongs to the emoji; more of them are invisible and can carry hidden data
  const thumb = chr(0x1F44D), tone = chr(0x1F3FD), FE0E = chr(0xFE0E), FE0F = chr(0xFE0F);
  const hidden = (a, b) => flagsOf('Thanks ' + a + ' a lot.', 'Thanks ' + b + ' a lot.').filter(f => f.startsWith('lookalike: Hidden character added: U+FE0')).length;
  assert.equal(hidden(thumb, thumb + FE0F + FE0F + FE0F), 1);
  assert.equal(hidden(thumb + FE0F, thumb + FE0F + FE0E + FE0F + FE0E), 1);
  assert.equal(hidden(thumb + tone, thumb + tone + FE0F + FE0F), 1);
  assert.equal(hidden(thumb, thumb + FE0F), 0);
});

test('a second skin tone after an emoji is part of it, so changing it is a flagged emoji change', () => {
  // (1.0.7 to 1.0.9 read a second skin tone as punctuation, with no flag, which "Meaning only" hid. A skin tone is seen,
  // so taking any number of them into the emoji hides nothing; the marks nobody sees stay at one, as above.)
  const thumb = chr(0x1F44D), medium = chr(0x1F3FD), dark = chr(0x1F3FF), pair = (...tones) => chr(0x1F468, 0x1F3FD, 0x200D, 0x1F469, ...tones);
  assert.deepEqual(read('Thanks ' + thumb + medium + ' a lot.', 'Thanks ' + thumb + medium + medium + ' a lot.'), ['Emoji changed [tone]']);
  assert.deepEqual(read('Thanks ' + thumb + medium + medium + ' a lot.', 'Thanks ' + thumb + medium + dark + ' a lot.'), ['Emoji changed [tone]']);
  assert.deepEqual(read('Our ' + pair() + ' went.', 'Our ' + pair(0x1F3FF, 0x1F3FF) + ' went.'), ['Emoji changed [tone]']);
  // a skin tone standing alone is no emoji, as before
  assert.deepEqual(read('Thanks a lot.', 'Thanks ' + medium + ' a lot.'), ['Punctuation added']);
});

/* ---------- decisions, from one comparison to the next ---------- */
// (the interface's own functions, cut out of diffy.html: see decisions() in tests/diffy.mjs)
const MOVED = ['The tenant shall pay the rent on the first day of each month.\n\nThe landlord shall keep the building in good repair at all times.\n\nPets are not allowed in the flat without written consent.\n',
  'Pets are not allowed in the flat without prior written consent.\n\nThe tenant shall pay the rent on the first day of each month.\n\nThe landlord shall keep the building in good repair at all times.\n'];
const finalOf = d => E.merge(d.st.M, h => d.st.dec.has(h.id) ? d.st.dec.get(h.id) === 'acc' : true);
const decided = d => [...d.st.dec].map(([id, v]) => label(d.st.M.hunks[id]) + ': ' + v);
// a comparison setting switched in Settings
const switchTo = (d, key, value) => { d.S[key] = value; d.onSetting(key); return d.ensureModel(); };
// what Undo puts back after a fresh start: the texts, the settings, the decisions and the steps Ctrl+Z can undo
const hist = list => list.map(u => u.state ? 'a fresh start' : u);
const stateOf = d => JSON.stringify([d.ta.value, d.tb.value, d.S, [...d.st.dec], hist(d.st.undo)]);
const yours = (n, what) => ' Your ' + n + (n === 1 ? ' decision is ' : ' decisions are ') + what + '.';

test('identical replacements match both drafts exactly, including capitals, category and flags', () => {
  const M = E.compare('I write to Smith daily. I meet Smith in town. They call Smith again. I visit Smith every week. I write to SMITH eventually. We call Smith next.',
    'I write to Jones daily. I meet Jones in town. They call Jones again. I visit Brown every week. I write to JONES eventually. We call jones next.');
  const matches = m => m.order.map(id => E.twins(m, m.hunks[id]));
  assert.deepEqual(matches(M), [[1, 2], [0, 2], [0, 1], [], [], []]);
  const names = E.compare('We saw Will again. I saw Will today. Will you come?', 'We saw May again. I saw May today. May you come?');
  assert.deepEqual(matches(names), [[1], [0], []], 'the same words in a question have different flags');
  const spelling = E.compare('They chose the colour again. I chose the colour too.', 'They chose the color again. I chose the color too.');
  assert.deepEqual(matches(spelling), [[1], [0]]);
  const different = E.compare(spelling.A.text, spelling.B.text);
  different.hunks[1].cat = 'reword';
  assert.deepEqual(matches(different), [[], []]);
  const phrase = E.compare('Call my old friend today. Call my old friend tomorrow.', 'Call my new colleague today. Call my new colleague tomorrow.');
  assert.deepEqual(matches(phrase), [[1], [0]]);
  const hidden = E.compare('It looks good. We are good.', 'It looks go' + String.fromCharCode(0x200B) + 'od. We are go' + String.fromCharCode(0x200B) + 'od.');
  assert.deepEqual(matches(hidden), [[1], [0]]);
  assert.match(E.twinLabel(hidden, hidden.hunks[0]), /go\[ZWSP\]od/);
});

test('identical additions, removals, marks, spaces, moves and changes of word order stay separate', () => {
  const a = 'We can visit now. He can visit too. I can visit later.', x = 'The corn is yellow today. ',
    p = 'This is a long document for review. The town is quite a quiet place. ', q = 'My father likes the food here. We like to drive by the sea. ',
    r = 'We can see the lake from here. The kitchen opens into the garden. ', s = 'A rabbit ran in front of the train. Everything stopped for a moment. ';
  for (const [old, revised, cat] of [
    [a, a.replaceAll('can', 'can not'), 'added'], [a.replaceAll('can', 'can not'), a, 'removed'],
    [a.replaceAll('can', 'can,'), a.replaceAll('can', 'can:'), 'punct'], [a, a.replaceAll('can ', 'can  '), 'space'],
    [x + p + q + x + r + s, p + x + q + r + x + s, 'moved'],
    ['He will not leave now. She will not leave tomorrow.', 'He will leave now not. She will leave tomorrow not.', 'order'],
  ]) {
    const M = E.compare(old, revised);
    assert.ok(M.order.length >= 2 && M.order.every(id => M.hunks[id].cat === cat), cat);
    for (const id of M.order) assert.deepEqual(E.twins(M, M.hunks[id]), [], cat);
  }
});

function rename(n) {
  const d = decisions(), a = Array.from({ length: n }, (_, i) => 'We called Smith on day ' + (i + 1) + '.').join(' ');
  d.set(a, a.replaceAll('Smith', 'Jones')); d.ensureModel(); d.computeVis();
  assert.equal(d.st.vis.length, n);
  return d;
}
const offer = d => d.onScreen.find(t => t.key === 'twins');

test('decisions: a group of prices leaves a deadline, another currency and a percentage alone', () => {
  const a = 'The fee is $10. We need 10 days. We charge $10. Refund $10 today. Pay 10% later. It costs £10.';
  const b = a.replaceAll('10', '12'), d = decisions();
  d.set(a, b); d.ensureModel(); d.computeVis();
  assert.deepEqual(d.pendingTwins(d.st.M.hunks[0]), [2, 3]);
  d.decide([0], 'rej');
  assert.equal(offer(d).m, '“$10” → “$12” · 2 still undecided');
  offer(d).run();
  assert.equal(finalOf(d), b.replaceAll('$12', '$10'));
  assert.equal(d.st.dec.size, 3);
  d.pressUndo(); assert.equal(finalOf(d), b.replace('$12', '$10'));
});

test('identical replacements keep the spacing of each phrase and skip changes in separate pieces', () => {
  const a = 'Call my old friend today. Call my old friend tomorrow. Visit my old friend again.';
  const b = a.replaceAll('old friend', 'new colleague');
  for (const v of ['new\tcolleague', 'new  colleague', 'new' + chr(0xA0) + 'colleague', ' new colleague', 'new colleague ']) {
    const revised = b.replace('new colleague', v);
    for (const [x, y] of [[a, revised], [revised, a]]) {
      const M = E.compare(x, y);
      assert.deepEqual(M.order.map(id => E.twins(M, M.hunks[id])), [[], [2], [1]], JSON.stringify(v));
    }
  }
  // The changed quotes straddle different words. A preview of the changed tokens alone would read “old” → [new].
  const quoted = E.compare('We saw “old friend” today. We met “old colleague” earlier.', 'We saw [new friend] today. We met [new colleague] earlier.');
  assert.deepEqual(quoted.order.map(id => E.twins(quoted, quoted.hunks[id])), [[], []]);
  const plain = 'I mean ~~go~~ now. I mean go now. I mean go later.', struck = E.compare(plain, plain.replaceAll('go', 'run'));
  assert.deepEqual(struck.order.map(id => E.twins(struck, struck.hunks[id])), [[], [2], [1]]);
  const names = E.compare('I saw Smith today. She said “Smith” again.', 'I saw Jones today. She said “Jones” again.');
  assert.deepEqual(E.twins(names, names.hunks[0]), [1], 'unchanged space outside a name is just context');
});

test('an offer names a hidden no-break space inside a word', () => {
  const a = 'We leave today. They arrive today. You come today.', M = E.compare(a, a.replaceAll('today', 'to' + chr(0xFEFF) + 'day'));
  assert.deepEqual(E.twins(M, M.hunks[0]), [1, 2]);
  assert.equal(E.twinLabel(M, M.hunks[0]), '“today” → “to[BOM]day”');
});

test('an offer shows the part of a long link that changed and only the part of a date being decided', () => {
  const address = 'https://example.org/billing/annual-accounts/spending/quarterly-statements/report-2020.pdf';
  const a = 'See ' + address + ' today. Visit ' + address + ' for details.';
  const M = E.compare(a, a.replaceAll('2020', '2024'));
  assert.deepEqual(E.twins(M, M.hunks[0]), [1]);
  assert.match(E.twinLabel(M, M.hunks[0]), /report-2020\.pdf.*→.*report-2024\.pdf/);
  const due = 'Due 10/11/2020. Pay by 10/11/2020.', dates = E.compare(due, due.replaceAll('10/11/2020', '12/11/2021'));
  assert.equal(E.twinLabel(dates, dates.hunks[0]), '“10” → “12”');
  assert.equal(E.twinLabel(dates, dates.hunks[1]), '“2020” → “2021”');
});

test('decisions: inspect other matches in reading order without deciding them, even below the offer minimum', () => {
  const d = rename(4), [a, b, c, last] = d.st.M.hunks;
  const before = stateOf(d);
  assert.deepEqual(d.pendingTwins(a), [b.id, c.id, last.id]);
  assert.equal(d.nextTwin(b), c.id);
  assert.equal(d.nextTwin(last), a.id);
  assert.equal(stateOf(d), before);
  assert.equal(d.toasts.length, 0);
  d.decide([b.id], 'rej'); d.decide([last.id], 'acc');
  assert.deepEqual(d.pendingTwins(a), [c.id]);
  assert.equal(d.nextTwin(c), a.id);
  d.decide([c.id], 'rej');
  assert.equal(d.nextTwin(a), undefined);
  assert.ok(!offer(d));
  d.undo(); assert.equal(d.nextTwin(a), c.id);
  d.S.hidden = { name: true }; d.computeVis();
  assert.equal(d.nextTwin(a), undefined);
  d.S.hidden = {}; d.computeVis();
  d.S.twinMin = '0'; d.onSetting('twinMin');
  assert.deepEqual(d.pendingTwins(a), []);
  d.S.twinMin = '10'; d.onSetting('twinMin');
  assert.equal(d.nextTwin(a), c.id);
});

test('decisions: the minimum counts the replacement just decided and the ones still open', () => {
  for (const min of [0, 2, 3, 5, 10]) {
    for (const n of min ? [min - 1, min] : [12]) {
      const d = rename(n);
      if (min !== 3) { d.S.twinMin = String(min); d.onSetting('twinMin'); }
      d.decide([d.st.vis[0]], 'acc');
      assert.equal(!!offer(d), n === min, n + ' with minimum ' + min);
      assert.equal(d.st.dec.size, 1);
      if (n === 2 && min === 2) {
        assert.match(offer(d).m, /1 still undecided/);
        offer(d).run(); assert.equal(d.st.dec.size, 2); assert.ok(!offer(d));
        d.pressUndo(); assert.equal(d.st.dec.size, 1);
      }
    }
  }
  const d = rename(3);
  d.decide([0], 'acc'); assert.ok(offer(d));
  d.decide([1], 'rej'); assert.ok(!offer(d));
});

test('decisions: one Undo reverses just the extra decisions, keeping the first and any earlier exceptions', () => {
  for (const val of ['acc', 'rej']) {
    const d = rename(31), other = val === 'acc' ? 'rej' : 'acc';
    d.decide([0], other);
    const stale = offer(d);
    d.decide([1], val);
    const before = stateOf(d), t = offer(d);
    assert.equal(t.m, '“Smith” → “Jones” · 29 still undecided');
    assert.equal(t.action, val === 'acc' ? 'Accept all 29' : 'Reject all 29');
    stale.run(); assert.equal(stateOf(d), before);
    t.run();
    assert.ok(!offer(d)); assert.equal(d.st.undo.length, 3);
    assert.equal(d.st.dec.get(0), other);
    assert.ok(d.st.vis.slice(1).every(id => d.st.dec.get(id) === val));
    assert.equal(finalOf(d), val === 'acc' ? d.tb.value.replace('Jones', 'Smith') : d.ta.value.replace('Smith', 'Jones'));
    const after = stateOf(d);
    d.pressUndo(); assert.equal(stateOf(d), before); assert.ok(!offer(d));
    d.redo(); assert.equal(stateOf(d), after); assert.ok(!offer(d));
    d.undo(); d.undo(); assert.deepEqual([...d.st.dec], [[0, other]]);
  }
});

test('decisions: an identical-change offer expires with its decision, comparison, filters or setting', () => {
  for (const change of [
    d => d.decide([0], null), d => d.clearDecisions(), d => d.undo(), d => d.bulk('rej'), d => d.swapTexts(),
    d => { d.S.hidden = { name: true }; d.computeVis(); },
    d => { d.S.twinMin = '0'; d.onSetting('twinMin'); },
    d => { d.set(d.ta.value, d.tb.value.replace('Jones', 'Brown')); d.ensureModel(); },
  ]) {
    const d = rename(4);
    d.decide([0], 'acc');
    const t = offer(d);
    change(d);
    assert.ok(!offer(d), String(change));
    const before = stateOf(d); t.run(); assert.equal(stateOf(d), before, String(change));
  }
  const d = rename(4);
  d.bulk('acc'); d.undo(); d.redo();
  assert.ok(!d.toasts.some(m => m.includes('still undecided')));
});

test('decisions: typing over one member keeps the other decisions and their group Undo in place', () => {
  const d = rename(4), a = d.ta.value, b = d.tb.value;
  d.decide([0], 'rej'); offer(d).run();
  const edited = b.replace('Jones on day 2', 'Brown on day 2');
  d.set(a, edited); d.ensureModel();
  const final = a.replace('Smith on day 2', 'Brown on day 2');
  assert.equal(finalOf(d), final);
  assert.match(d.toasts.at(-1), /1 decision no longer applies/);
  assert.ok(!d.onScreen.some(t => t.undo));
  d.undo(); assert.equal(finalOf(d), edited.replace('Jones', 'Smith'));
  d.redo(); assert.equal(finalOf(d), final);
  assert.ok(!offer(d));
});

test('decisions: keyboard review skips the matches just decided and follows Undo unless the reader moved on', () => {
  for (const more of [false, true]) {
    const d = rename(3);
    if (more) {
      d.set(d.ta.value + ' We pay 10 now.', d.tb.value + ' We pay 12 now.');
      d.ensureModel(); d.computeVis();
    }
    d.st.screen = 'results'; d.st.cur = 0;
    d.act('rej', true); assert.equal(d.st.cur, 1);
    offer(d).run();
    assert.equal(d.st.cur, more ? 3 : -1);
    d.pressUndo(); assert.equal(d.st.cur, 1);
    d.redo(); assert.equal(d.st.cur, more ? 3 : -1);
    d.st.cur = 0; d.undo(); assert.equal(d.st.cur, 0);
  }
});

test('decisions: taking an offer or redoing it in Final leaves the next open change selected for review', () => {
  const d = rename(3);
  d.set(d.ta.value + ' We pay 10 now.', d.tb.value + ' We pay 12 now.');
  d.ensureModel(); d.computeVis();
  d.st.screen = 'results'; d.st.cur = 0;
  d.act('rej', true); assert.equal(d.st.cur, 1);
  d.S.view = 'final'; offer(d).run();
  assert.equal(d.st.cur, 3);
  d.undo(); assert.equal(d.st.cur, 1);
  d.redo(); assert.equal(d.st.cur, 3);
  d.S.view = 'inline'; d.act('acc', true);
  assert.equal(finalOf(d), d.ta.value.replace('10', '12'));
  assert.equal(d.st.dec.size, 4);
});

// Two changes. The filters can hide the first (who pays) and leave just the amount.
function payment() {
  const d = decisions();
  d.set('The team pays $10.', 'The club pays $12.');
  d.ensureModel(); d.computeVis();
  assert.equal(d.st.vis.length, 2);
  return d;
}
function amountOnly(d) {
  d.S.hidden = { reword: true }; d.computeVis();
  assert.deepEqual(d.st.vis, [d.st.M.order[1]]);
}

test('decisions: Meaning only shows the change of payer and the amount, and each can be decided apart', () => {
  const d = decisions();
  d.set('The buyer pays $10.', 'The seller pays $12.');
  const M = d.ensureModel();
  assert.deepEqual(labels(M), ['Reworded [name]', 'Reworded [number]']);
  assert.match(M.hunks[M.order[0]].finfo[0][1], /“buyer” → “seller”/);
  d.S.hidden = d.presetHidden('meaning'); d.computeVis();
  assert.deepEqual(d.st.vis, M.order);
  d.decide([d.st.vis[0]], 'rej');
  assert.equal(finalOf(d), 'The buyer pays $12.');
  d.bulk('rej');
  assert.equal(finalOf(d), 'The buyer pays $10.');
  d.pressUndo();
  assert.equal(finalOf(d), 'The buyer pays $12.');
});

test('decisions: changing filters retires an “already rejected” notice, but keeps a working Undo', () => {
  for (const val of ['acc', 'rej']) {
    const d = payment();
    amountOnly(d); d.bulk(val);
    d.S.hidden = d.presetHidden('all'); d.computeVis();
    d.pressUndo();
    assert.equal(d.st.dec.size, 0);
    amountOnly(d); d.bulk(val); d.bulk(val);
    assert.ok(d.onScreen.some(t => t.m.includes('already')));
    d.S.hidden = d.presetHidden('all'); d.computeVis();
    assert.ok(!d.onScreen.some(t => t.m.includes('already')));
    assert.equal(d.st.dec.size, 1);
    d.undo(); assert.equal(d.st.dec.size, 0);
  }
});

test('decisions: switching filters keeps the Undo and Redo confirmations', () => {
  const d = payment();
  amountOnly(d); d.bulk('rej');
  d.undo(); d.S.hidden = d.presetHidden('all'); d.computeVis();
  assert.ok(d.onScreen.some(t => t.m === 'Undone.'));
  d.redo(); amountOnly(d);
  assert.ok(d.onScreen.some(t => t.m === 'Redone.'));
  assert.equal(finalOf(d), 'The club pays $10.');
});

test('decisions: the message with Undo describes what was hidden when the group was decided', () => {
  for (const val of ['acc', 'rej']) {
    const d = payment();
    amountOnly(d); d.bulk(val);
    d.S.hidden = d.presetHidden('all'); d.computeVis();
    assert.equal(d.st.vis.length, 2);
    assert.match(d.onScreen.find(t => t.undo).m, /1 change was hidden by filters and left undecided/);
    d.pressUndo(); assert.equal(d.st.dec.size, 0);
  }
});

test('decisions: a completed keyboard review stops saying so when All reveals an undecided change', () => {
  const d = payment();
  amountOnly(d); d.st.cur = d.st.vis[0]; d.act('rej', true);
  assert.ok(d.onScreen.some(t => t.key === 'done'));
  d.S.hidden = d.presetHidden('all'); d.computeVis();
  assert.ok(!d.onScreen.some(t => t.key === 'done'));
  assert.equal(d.st.dec.size, 1);
});

test('decisions: Accept shown and Reject shown offer no Undo when nothing changed, even with a hidden decision last', () => {
  for (const val of ['acc', 'rej']) {
    const d = payment(), [who, amount] = d.st.vis;
    d.decide([amount], val); d.decide([who], 'rej');
    amountOnly(d);
    const before = stateOf(d), final = finalOf(d);
    d.bulk(val);
    assert.ok(!d.onScreen.some(t => t.undo));
    assert.match(d.toasts.at(-1), val === 'acc' ? /already accepted/ : /already rejected/);
    assert.deepEqual([stateOf(d), finalOf(d)], [before, final]);
    d.undo(); // Ctrl+Z still undoes the last real decision
    assert.deepEqual([...d.st.dec], [[amount, val]]);
    d.bulk(val);
    assert.match(d.toasts.at(-1), /1 change was hidden by filters and left undecided/);
    d.redo(); assert.equal(stateOf(d), before);
  }
});

test('decisions: Accept shown counts and undoes just the decisions it changed, and Clear restores the mix', () => {
  const d = payment(), [who, amount] = d.st.vis;
  d.decide([who], 'acc'); d.decide([amount], 'rej');
  const before = stateOf(d);
  d.bulk('acc');
  assert.equal(d.toasts.at(-1), 'Accepted 1 shown change.');
  assert.equal(finalOf(d), 'The club pays $12.');
  d.pressUndo(); assert.equal(stateOf(d), before);
  d.clearDecisions(); assert.equal(d.st.dec.size, 0);
  d.pressUndo(); assert.equal(stateOf(d), before);
  d.redo(); assert.equal(d.st.dec.size, 0);
  d.bulk('rej'); d.bulk('rej');
  assert.ok(!d.onScreen.some(t => t.undo), 'the second press replaces the first message');
  d.undo(); assert.equal(d.st.dec.size, 0);
});

test('decisions: the Undo for a group or Clear disappears and cannot undo a later decision', () => {
  for (const clear of [false, true]) {
    const d = payment(), [who] = d.st.vis;
    amountOnly(d); d.bulk('acc');
    if (clear) d.clearDecisions();
    const oldUndo = d.onScreen.at(-1).undo;
    d.S.hidden = {}; d.computeVis();
    d.decide([who], 'rej');
    assert.ok(!d.onScreen.some(t => t.undo));
    oldUndo();
    assert.equal(finalOf(d), 'The team pays $12.');
    assert.equal(d.st.dec.get(who), 'rej');
  }
});

test('decisions: when typing removes a group, its Undo cannot reach the decision underneath', () => {
  const d = payment();
  d.decide([d.st.vis[0]], 'rej');
  amountOnly(d); d.bulk('acc');
  const oldUndo = d.onScreen.at(-1).undo;
  d.set(d.ta.value, 'The club pays $10.'); d.ensureModel();
  assert.ok(!d.onScreen.some(t => t.undo));
  oldUndo();
  assert.equal(finalOf(d), 'The team pays $10.');
  d.undo(); assert.equal(finalOf(d), 'The club pays $10.');
});

test('decisions: one word rejected in a moved paragraph, then "Detect moved text" switched off, leaves the paragraph in', () => {
  // the paragraph used to be rejected as a whole at its new place, and vanished from the Final text
  const d = decisions(); d.set(...MOVED); const M = d.ensureModel();
  d.decide([M.order.find(id => M.hunks[id].kind !== 'move')], 'rej');
  const before = stateOf(d), final = finalOf(d);
  switchTo(d, 'moves', false);
  assert.deepEqual(decided(d), []);
  assert.match(finalOf(d), /Pets are not allowed in the flat/);
  assert.equal(d.toasts.at(-1), 'Compared again with the new setting.' + yours(1, 'cleared'));
  // the message's Undo puts the setting and the decision back
  d.pressUndo(); d.ensureModel();
  assert.deepEqual([stateOf(d), finalOf(d), decided(d)], [before, final, ['Added: rej']]);
});

test('decisions: another text in a box, a comparison setting or Swap starts over, and Undo or Ctrl+Z puts it all back', () => {
  const a = 'The rent is **10** euros a day.\n\nThe deposit is *one* month.\n', b = 'The rent is **12** euros a day.\n\nThe deposit is *two* months.\n';
  for (const [what, act, msg] of [
    ['Read Markdown & HTML', d => switchTo(d, 'markdown', false), 'Compared again with the new setting.'],
    ['Paragraphs', d => switchTo(d, 'paraMode', 'line'), 'Compared again with the new setting.'],
    ['Swap', d => { d.swapTexts(); d.ensureModel(); }, 'Swapped.'],
    ['a file', d => { d.setTexts({ b: 'Another text altogether.\n' }, { b: 'other.txt' }, 'Loaded other.txt'); d.ensureModel(); }, 'Loaded other.txt.'],
    ['the example', d => { d.setTexts({ a: EX_A, b: EX_B }, {}, 'Loaded the example.'); d.ensureModel(); }, 'Loaded the example.'],
    ['a box typed over', d => { d.typedOver('a', d.ta.value, 'Replaced'); d.set('Typed anew.\n', d.tb.value); d.ensureModel(); }, 'Replaced the original.'],
  ]) {
    const d = decisions(); d.set(a, b); const M = d.ensureModel();
    for (const id of M.order) d.decide([id], 'rej');
    d.undo(); // (one step undone)
    const before = stateOf(d), final = finalOf(d), n = d.st.dec.size;
    act(d);
    const after = stateOf(d);
    assert.deepEqual([d.st.dec.size, hist(d.st.undo), d.st.redo.length], [0, ['a fresh start'], 0], what);
    assert.equal(d.toasts.at(-1), msg + yours(n, 'cleared'), what);
    // the message's Undo and Ctrl+Z do the same: everything comes back; and Ctrl+Y starts over again
    d.pressUndo(); d.ensureModel();
    assert.equal(d.toasts.at(-1), 'Undone.' + yours(n, 'back'), what);
    assert.deepEqual([stateOf(d), finalOf(d)], [before, final], what + ': Undo');
    d.redo(); d.ensureModel(); assert.equal(stateOf(d), after, what + ': Ctrl+Y');
    d.undo(); d.ensureModel(); assert.deepEqual([stateOf(d), finalOf(d)], [before, final], what + ': Ctrl+Z');
  }
});

test('decisions: with nothing decided, Ctrl+Z brings back the text that the example, a file or Clear put in its place', () => {
  // (the message's Undo did, but Ctrl+Z said "Nothing to undo.": the fresh start went into the undo history only when
  // something had been decided)
  for (const [what, act, msg] of [
    ['the example', d => d.setTexts({ a: EX_A, b: EX_B }, { a: 'Lighthouse · draft 1', b: 'Lighthouse · draft 2' }, 'Loaded the example.'), 'Loaded the example.'],
    ['a file', d => d.setTexts({ b: 'Another text altogether.\n' }, { b: 'other.txt' }, 'Loaded other.txt'), 'Loaded other.txt'],
    ['Clear', d => d.setTexts({ a: '' }, {}, 'Cleared the original.'), 'Cleared the original.'],
  ]) for (const how of ['Ctrl+Z', 'the message\'s Undo']) {
    const d = decisions(); d.set('My first draft.\n', 'My second draft.\n'); d.ensureModel();
    const before = stateOf(d), names = JSON.stringify(d.st.names);
    act(d);
    const after = stateOf(d), namesAfter = JSON.stringify(d.st.names);
    assert.equal(d.toasts.at(-1), msg, what);
    if (how === 'Ctrl+Z') d.undo(); else d.pressUndo();
    assert.deepEqual([stateOf(d), JSON.stringify(d.st.names), d.toasts.at(-1)], [before, names, 'Undone.'], what + ', ' + how);
    d.redo(); assert.deepEqual([stateOf(d), JSON.stringify(d.st.names)], [after, namesAfter], what + ', ' + how + ', then Ctrl+Y');
  }
  // into empty boxes nothing is lost, and the start is no step, so that Ctrl+Z after typing there can't take it all out
  const d = decisions(); d.setTexts({ a: EX_A, b: EX_B }, {}, 'Loaded the example.'); d.undo();
  assert.deepEqual([d.ta.value === EX_A, d.toasts.at(-1)], [true, 'Nothing to undo.']);
});

test('decisions: the same text put in again, with nothing decided, is no step of its own for Ctrl+Z', () => {
  // ("Try an example" pressed twice, or Clear on a box already empty: the first Ctrl+Z said "Undone." and changed nothing)
  for (const [what, again] of [
    ['the same texts again', d => d.setTexts({ a: EX_A, b: '' }, {}, 'Loaded again.')],
    ['Clear on an empty box', d => d.setTexts({ b: '' }, {}, 'Cleared the revised text.')],
  ]) {
    const d = decisions(); d.set('My first draft.\n', 'My second draft.\n'); d.ensureModel();
    const before = stateOf(d);
    d.setTexts({ a: EX_A, b: '' }, {}, 'Loaded.');
    again(d); d.undo();
    assert.deepEqual([stateOf(d), d.toasts.at(-1)], [before, 'Undone.'], what);
  }
});

test('decisions: Ctrl+Z puts back no setting that was switched while nothing was compared', () => {
  // (one box empty, a file opened into the other, then Paragraphs switched to "Each line": Ctrl+Z brought the text back
  // and quietly put Paragraphs back to Auto too)
  for (const how of ['Ctrl+Z', 'the message\'s Undo']) {
    const d = decisions(); d.set('My own draft.\n', '');
    d.setTexts({ a: 'A file.\n' }, { a: 'file.txt' }, 'Loaded file.txt');
    d.S.paraMode = 'line'; d.onSetting('paraMode');
    if (how === 'Ctrl+Z') d.undo(); else d.pressUndo();
    assert.deepEqual([d.ta.value, d.S.paraMode], ['My own draft.\n', 'line'], how);
    d.redo(); assert.deepEqual([d.ta.value, d.S.paraMode], ['A file.\n', 'line'], how + ', then Ctrl+Y');
  }
});

test('decisions: a setting switched with a step to undo before it is a step too, also with nothing decided', () => {
  const d = decisions(); d.set('My first draft.\n', 'My second draft.\n'); d.ensureModel();
  d.setTexts({ a: 'Another draft.\n' }, {}, 'Pasted.'); d.ensureModel();
  switchTo(d, 'paraMode', 'line');
  d.undo(); assert.deepEqual([d.ta.value, d.S.paraMode], ['Another draft.\n', 'auto'], 'Ctrl+Z: the setting');
  d.redo(); assert.deepEqual([d.ta.value, d.S.paraMode], ['Another draft.\n', 'line'], 'then Ctrl+Y');
  d.undo(); d.undo(); assert.deepEqual([d.ta.value, d.S.paraMode], ['My first draft.\n', 'auto'], 'Ctrl+Z twice: the text');
  // and after Ctrl+Z has put back texts not compared since (a box empty), with a decision under them or none: Ctrl+Z
  // first puts the setting back, and then the decision comes back with the settings it was made with (from the review of
  // 1.1.2: the switch was no step, and that Ctrl+Z put Paragraphs back to Auto along with the decision)
  for (const n of [0, 1]) {
    const e = decisions(); e.set('The rent is 10 euros a day.\n', 'The rent is 12 euros a day.\n'); const M = e.ensureModel();
    if (n) e.decide([M.order[0]], 'rej');
    e.setTexts({ b: '' }, {}, 'Cleared the revised text.');
    e.setTexts({ a: 'A file.\n' }, { a: 'file.txt' }, 'Loaded file.txt');
    e.undo(); e.S.paraMode = 'line'; e.onSetting('paraMode');
    e.undo(); assert.deepEqual([e.tb.value, e.S.paraMode, e.st.dec.size], ['', 'auto', 0], n + ' decided: Ctrl+Z puts the setting back');
    e.redo(); assert.equal(e.S.paraMode, 'line', n + ' decided: Ctrl+Y switches it again');
    e.undo(); e.undo(); e.ensureModel();
    assert.deepEqual([e.tb.value, e.S.paraMode, e.st.dec.size], ['The rent is 12 euros a day.\n', 'auto', n], n + ' decided: then the text comes back');
  }
});

test('decisions: a fresh start keeps the comparison before it only where decisions need it, and Ctrl+Z brings each text back', () => {
  // (every text loaded kept the whole comparison before it, with nothing decided too: a tab that opened one file after
  // another kept growing)
  const d = decisions(); d.set('My first draft.\n', 'My second draft.\n'); d.ensureModel();
  for (const t of ['A third draft.\n', 'A fourth draft.\n', 'A fifth draft.\n']) { d.setTexts({ a: t }, {}, 'Pasted.'); d.ensureModel(); }
  const kept = []; for (let u = d.st.undo[0]; u; u = u.state.undo[0]) kept.push(!!u.state.M);
  assert.deepEqual(kept, [false, false, false]);
  for (const t of ['A fourth draft.\n', 'A third draft.\n', 'My first draft.\n']) { d.undo(); assert.equal(d.ensureModel().A.text, t); }
  // A decision cleared, in the steps Ctrl+Z can undo, names a change of the comparison it was made on, which an edit
  // typed since hasn't reached yet: that comparison stays, so once the start is undone, Ctrl+Z puts the decision back on
  // the same change. (Compared afresh, the new paragraph took its number.)
  const e = decisions(); e.set(...MOVED); const M = e.ensureModel(), id = M.order.find(i => M.hunks[i].kind !== 'move');
  e.decide([id], 'rej'); e.decide([id], null);
  e.set(MOVED[0], 'A new first line.\n\n' + MOVED[1]);
  e.setTexts({ a: 'Something else.\n' }, {}, 'Pasted.'); e.ensureModel();
  e.undo(); e.ensureModel(); e.undo();
  assert.deepEqual([...e.st.dec].map(([i, v]) => E.textOf(e.st.M.B, e.st.M.hunks[i].b) + ': ' + v), ['prior: rej']);
});

test('decisions: the example\'s note to press Compare goes with Compare, and one with Undo says only what happened', () => {
  // (it stayed on the results screen for its last seconds, Undo or not. Compare takes the "compare" ones away: see
  // showResults)
  const d = decisions(); d.loadExample(false);
  assert.deepEqual(d.onScreen, [{ m: 'Loaded the example. Press Compare to see what changed.', key: 'compare', undo: null }], 'into empty boxes');
  const e = decisions(); e.set('My own draft.\n', ''); e.loadExample(false);
  assert.deepEqual(e.onScreen.map(t => [t.m, t.key, typeof t.undo]), [['Loaded the example.', 'text', 'function']], 'over a text of your own');
});

test('the line beside Compare shows what the example holds after a long, slow comparison, and leaves long texts to Compare', () => {
  // (it went by the time the last comparison took, whatever the texts, and read "Large texts: press Compare" beside the
  // example)
  const d = decisions(), long = [EX_A.repeat(20), EX_B.repeat(20)];
  d.set(...long); d.ensureModel(); d.st.M.stats.ms = 1000; // (as if it had taken a second)
  d.set(long[0] + 'More.\n', long[1]); d.liveLine();
  assert.match(d.live.innerHTML, /Large texts: press Compare/, 'typing in the long texts');
  d.loadExample(false); d.liveLine();
  assert.match(d.live.innerHTML, /<b>\d+<\/b> changes/, 'the example');
});

test('decisions: Ctrl+Z in a box is Diffy\'s only while the box holds, untyped, a text Diffy changed it to', () => {
  // (see the keys: Ctrl+Z in an untouched box is Diffy's. A box set to the text it holds keeps its own undo, as in 1.1.0)
  const d = decisions(); d.set('one\n', 'two\n'); d.untouched.a = d.untouched.b = false; // (typed: the boxes' input marks them so)
  d.setTexts({ a: '' }, {}, 'Cleared the original.');
  assert.deepEqual([d.untouched.a, d.untouched.b], [true, false], 'Clear');
  d.pressUndo();
  assert.deepEqual([d.ta.value, d.tb.value, d.untouched.a, d.untouched.b], ['one\n', 'two\n', true, false], 'its Undo');
  d.swapTexts();
  assert.deepEqual([d.untouched.a, d.untouched.b], [true, true], 'Swap');
});

test('decisions: Ctrl+Z steps back through the decisions made after a fresh start, then past it, and Ctrl+Y forward again', () => {
  const d = decisions(); d.set(...MOVED); const M = d.ensureModel();
  d.decide([M.order[0]], 'acc');
  const before = stateOf(d), N = switchTo(d, 'moves', false);
  assert.ok(N.order.length >= 2);
  d.decide([N.order[0]], 'rej'); d.decide([N.order[1]], 'acc');
  const later = stateOf(d), final = finalOf(d);
  for (let k = 0; k < 3; k++) d.undo();
  d.ensureModel(); assert.equal(stateOf(d), before);
  for (let k = 0; k < 3; k++) d.redo();
  d.ensureModel(); assert.deepEqual([stateOf(d), finalOf(d)], [later, final]);
});

test('decisions: a change keeps its decision when a word beside it is edited, and not when its text is replaced', () => {
  const d = decisions(), a = 'The tenant pays 10 euros each month. The deposit is held by the agent.\n';
  d.set(a, 'The tenant pays 12 euros each month. The deposit is held by the landlord.\n'); const M = d.ensureModel();
  for (const id of M.order) d.decide([id], 'rej');
  d.set(a, 'The tenant pays 12 euro each month. The deposit is held by the landlord.\n'); d.ensureModel();
  assert.deepEqual(decided(d).filter(x => /: rej$/.test(x)).length, 2);
  // another text in a box is another document: it starts with no decisions, however much of it reads like the last one
  d.setTexts({ b: 'The tenant pays 12 euros each week.\n' }, {}, 'Pasted 6 words.'); d.ensureModel();
  assert.deepEqual(decided(d), []);
});

test('decisions: a typed edit does not hand a decision to an identical change elsewhere', () => {
  // known by its words alone, the change left open took the decision of the one that was typed away
  const d = decisions(), a = 'Pay 10 now.\n\nLater pay 10 again.\n';
  d.set(a, 'Pay 12 now.\n\nLater pay 12 again.\n'); const M = d.ensureModel();
  d.decide([M.order[0]], 'rej');
  d.set(a, 'Pay 10 now.\n\nLater pay 12 again.\n'); d.ensureModel();
  assert.deepEqual(decided(d), []);
  assert.equal(d.toasts.at(-1), '1 decision no longer applies: that change is gone or regrouped.');
});

test('decisions: a decision follows its change through typed edits, also where the same edit is made more than once', () => {
  // A change was known by its words and the two words around it, and changes known the same way were taken in reading
  // order: a decision could pass to another of them, silently, and the change it was made on was undecided again.
  const A = 'Pay 10 now. Pay 10 now. Pay 10 now.\n';
  const where = d => [...d.st.dec].map(([id, v]) => v + ' on sentence ' + (1 + d.st.M.B.units.slice(0, d.st.M.B.toks[d.st.M.hunks[id].b[0]].u).filter(u => u.kind === 's').length));
  const type = (d, ...steps) => { for (const b of steps) { d.set(d.ta.value, b); d.ensureModel(); } }; // (a pause after each: a comparison)
  const lost = d => d.toasts.filter(t => /no longer appl/.test(t)).length;
  // the same edit typed in front of the one rejected: the rejection stays where it was made
  let d = decisions(); d.set(A, 'Pay 10 now. Pay 10 now. Pay 12 now.\n'); d.decide([d.ensureModel().order[0]], 'rej');
  type(d, 'Pay 10 now. Pay 1 now. Pay 12 now.\n', 'Pay 10 now. Pay 12 now. Pay 12 now.\n');
  assert.deepEqual([where(d), finalOf(d), lost(d)], [['rej on sentence 3'], 'Pay 10 now. Pay 12 now. Pay 10 now.\n', 0], 'a twin typed in front');
  // the change rejected typed away: its decision goes, and the message says so (its twin stays undecided)
  d = decisions(); d.set(A, 'Pay 10 now. Pay 12 now. Pay 12 now.\n'); d.decide([d.ensureModel().order[0]], 'rej');
  type(d, 'Pay 10 now. Pay 1 now. Pay 12 now.\n', 'Pay 10 now. Pay 10 now. Pay 12 now.\n');
  assert.deepEqual([where(d), lost(d)], [[], 1], 'the change decided typed away');
  // an undecided twin in front of it typed away: the decision stays
  d = decisions(); d.set(A, 'Pay 10 now. Pay 12 now. Pay 12 now.\n'); d.decide([d.ensureModel().order[1]], 'rej');
  type(d, 'Pay 10 now. Pay 1 now. Pay 12 now.\n', 'Pay 10 now. Pay 10 now. Pay 12 now.\n');
  assert.deepEqual([where(d), lost(d)], [['rej on sentence 3'], 0], 'an undecided twin typed away');
  // one edit over two places (a paste): the decision goes, with the message
  d = decisions(); d.set('We pay 10 now. We pay 10 later.\n', 'We pay 12 now. We pay 10 later.\n'); d.decide([d.ensureModel().order[0]], 'rej');
  type(d, 'We pay 10 now. We pay 12 later.\n');
  assert.deepEqual([where(d), lost(d)], [[], 1], 'one edit over two places');
  // a copy of the sentence typed in front of it: no telling which one is new, so the decision goes, with the message
  d = decisions(); d.set('Pay 10 now. Then stop.\n', 'Pay 12 now. Then stop.\n'); d.decide([d.ensureModel().order[0]], 'rej');
  type(d, 'Pay 12 now. Pay 12 now. Then stop.\n');
  assert.deepEqual([where(d), lost(d)], [[], 1], 'a copy typed in front');
});

test('decisions: a fresh start undone before the texts were compared again keeps the note of what was typed', () => {
  // Undoing a fresh start puts back a comparison, and texts typed since it. With no note of how they were typed, the
  // difference taken as one edit let a copy typed in front of a sentence take the sentence's decision, silently (1.1.3
  // did that even with no fresh start). With the note, each decision fares as it does with no fresh start: a copy typed
  // in front regroups its change, and the message says so; a word typed far from it leaves it decided. So it does where
  // the texts of the fresh start were compared before the Undo, as a pause in typing does: the note started afresh then,
  // and unless the state put back brings its own, it no longer leads from the comparison put back (from the review of
  // 1.1.4: with a copy in front alone, the test passed without that note too).
  const A = 'Pay 10 now. Pay 10 now. Pay 10 now. Then stop.\n', B = 'Pay 12 now. Pay 12 now. Pay 12 now. Then stop.\n';
  for (const [what, typed, final] of [['a copy in front, then "stop" made "go"', ['Pay 12 now. ' + B, 'Pay 12 now. ' + B.replace('stop', 'go')], null],
    ['"stop" made "go"', [B.replace('stop', 'go')], 'Pay 10 now. Pay 12 now. Pay 12 now. Then go.\n']]) {
    for (const start of ['Swap', 'a setting', 'a file']) for (const pause of [false, true]) {
      const d = decisions(); d.set(A, B); d.decide([d.ensureModel().order[0]], 'rej');
      for (const b of typed) d.set(A, b); // (typed with no comparison in between: long texts)
      if (start === 'Swap') d.swapTexts(); else if (start === 'a setting') switchTo(d, 'moves', false); else d.setTexts({ a: 'Other.\n' }, { a: 'other.txt' }, 'Opened other.txt');
      if (pause) d.ensureModel();
      d.undo(); d.ensureModel();
      const lost = d.toasts.filter(t => /no longer appl/.test(t)).length;
      assert.deepEqual([d.st.dec.size, lost, final && finalOf(d)], final ? [1, 0, final] : [0, 1, null], what + ', ' + start + (pause ? ', the new texts compared' : ''));
    }
  }
});

test('decisions: a box set to the text it already holds keeps the note of what was typed there', () => {
  // (a file opened, or the box's Paste, holding just what was typed since the last comparison. The note started over, so
  // it no longer led from that comparison: a decision that Ctrl+Z or Ctrl+Y brought back on it went, with the message,
  // where the texts were just as typed. From the review of 1.1.4.)
  const A = 'Pay 10 now. Then stop.\n', B = 'Pay 12 now. Then stop.\n', typed = B.replace('stop', 'go');
  for (const how of ['Clear decisions, then Ctrl+Z', 'Ctrl+Z, then Ctrl+Y']) {
    const d = decisions(); d.set(A, B); d.decide([d.ensureModel().order[0]], 'rej');
    if (how === 'Clear decisions, then Ctrl+Z') d.clearDecisions(); else d.undo();
    d.set(A, typed); // (typed with no comparison in between: long texts)
    d.setTexts({ b: typed }, { b: 'typed.txt' }, 'Loaded typed.txt');
    if (how === 'Clear decisions, then Ctrl+Z') d.undo(); else d.redo();
    const t0 = d.toasts.length; d.ensureModel();
    assert.deepEqual([finalOf(d), d.toasts.slice(t0)], ['Pay 10 now. Then go.\n', []], how);
  }
});

test('decisions: a text that changed with no edit noted hands no decision to another change, and the message says so', () => {
  // The page notes every edit made in a box. Where the edits noted don't lead from the last comparison's text to the
  // one in the box, no word of that box can be followed. (Its difference taken as one edit, a copy typed in front of a
  // sentence took the sentence's decision, silently. From the review of 1.1.4.)
  const A = 'Pay 10 now. Pay 10 now. Pay 10 now. Then stop.\n', B = 'Pay 12 now. Pay 12 now. Pay 12 now. Then stop.\n';
  const d = decisions(); d.set(A, B); d.decide([d.ensureModel().order[0]], 'rej');
  d.tb.value = 'Pay 12 now. ' + B.replace('stop', 'go'); d.st.version++; // (with no edit noted)
  d.ensureModel();
  assert.deepEqual([d.st.dec.size, d.toasts.at(-1)], [0, '1 decision no longer applies: that change is gone or regrouped.']);
});

test('decisions follow the column on both sides of a tab-separated row, independently of other rows', () => {
  const a = 'Item\tDebit\tCredit\nRent\t\t$500\nRent\t\t$500', b = a.replaceAll('500', '600');
  for (const side of ['a', 'b']) for (const mode of ['line', 'blank', 'auto']) {
    const d = decisions(); d.S.paraMode = mode;
    d.set(a, b);
    const [first, second] = d.ensureModel().order;
    d.decide([first], 'rej'); d.decide([second], 'acc');
    const edit = t => t.replace('Rent\t\t', 'Rent\t');
    d.set(side === 'a' ? edit(a) : a, side === 'b' ? edit(b) : b);
    const m = d.ensureModel();
    assert.deepEqual([...d.st.dec], [[m.order.at(-1), 'acc']]);
    assert.match(d.toasts.at(-1), /1 decision no longer applies/);
    d.undo(); d.undo(); d.redo(); d.redo();
    assert.deepEqual([...d.st.dec], [[m.order.at(-1), 'acc']]);
  }
});

test('decisions: changing a space to a tab retires the old decision and its history', () => {
  for (const undo of [false, true]) {
    const d = decisions(), a = 'Rent is due.', b = 'Rent\tis due.';
    d.set(a, 'Rent  is due.'); d.decide(d.ensureModel().order, 'rej');
    if (undo) d.undo();
    d.set(a, b); d.ensureModel();
    assert.equal(d.st.dec.size, 0);
    if (undo) d.redo(); else assert.match(d.toasts.at(-1), /1 decision no longer applies/);
    assert.equal(finalOf(d), b);
    assert.equal(d.st.undo.length + d.st.redo.length, 0);
  }
});

test('decisions: a layout decision applies only to the same breaks and indentation', () => {
  const a = 'Alpha\n\nBeta\n\nGamma', b = 'Alpha\n\n\nBeta\n\nGamma';
  for (const [before, after] of [
    [b, 'Alpha\n\nBeta\n\n\nGamma'], [b, b + '\n'], [b, 'Alpha\n\n\n\nBeta\n\nGamma'],
    [b + '\n', 'Alpha\n\nBeta\n\n\nGamma\n'], [b + '\n', b + '\n\n'],
    [a + '\n', '\n' + a], ['\n' + a, '\n\n' + a], ['  ' + a, '\t' + a],
  ]) for (const reversed of [false, true]) {
    const d = decisions(), set = text => d.set(...(reversed ? [text, a] : [a, text]));
    set(before); d.decide(d.ensureModel().order, 'rej');
    set(after); d.ensureModel();
    assert.deepEqual([...d.st.dec], [], JSON.stringify([before, after]));
    assert.match(d.toasts.at(-1), /1 decision no longer applies/);
    assert.equal(finalOf(d), d.tb.value);
  }
});

test('decisions: a word typed elsewhere keeps the same spaces and layout decided', () => {
  const d = decisions(), a = 'Rent is due.\n\nPay now.', b = '\nRent  is due.\n\n\nPay now.';
  d.set(a, b); d.decide(d.ensureModel().order, 'rej');
  assert.equal(d.st.dec.size, 2);
  d.set(a, b.replace('now', 'today')); d.ensureModel();
  assert.equal(finalOf(d), a.replace('now', 'today'));
  assert.equal(d.st.dec.size, 2);
  d.undo(); assert.equal(finalOf(d), d.tb.value);
  d.redo(); assert.equal(finalOf(d), a.replace('now', 'today'));
});

test('decisions: a blank line added or taken out beside a paragraph keeps the decisions on its changes', () => {
  // (a paragraph break was known by the characters between the paragraphs: a decision on a paragraph added, split or
  // moved went, with the message, when a blank line beside it was added or taken out)
  for (const [what, a, b, b2] of [
    ['a paragraph added', 'Intro text here.\n\nThe end.\n', 'Intro text here.\n\nA new paragraph.\n\nThe end.\n', 'Intro text here.\n\nA new paragraph.\n\n\nThe end.\n'],
    ['a paragraph added, a blank line taken out', 'Intro text here.\n\n\nThe end.\n', 'Intro text here.\n\n\nA new paragraph.\n\n\nThe end.\n', 'Intro text here.\n\n\nA new paragraph.\n\nThe end.\n'],
    ['a paragraph split', 'One two three. Four five six.\n', 'One two three.\n\nFour five six.\n', 'One two three.\n\n\nFour five six.\n'],
    ['a paragraph moved', 'Alpha beta gamma.\n\nDelta epsilon zeta.\n\nEta theta iota.\n', 'Delta epsilon zeta.\n\nEta theta iota.\n\nAlpha beta gamma.\n', 'Delta epsilon zeta.\n\nEta theta iota.\n\n\nAlpha beta gamma.\n'],
  ]) {
    const d = decisions(); d.set(a, b); const M = d.ensureModel(), id = M.order.find(i => M.hunks[i].kind !== 'space');
    d.decide([id], 'acc');
    d.set(a, b2); const M2 = d.ensureModel();
    assert.deepEqual([...d.st.dec].map(([i, v]) => label(M2.hunks[i]) + ': ' + v), [label(M.hunks[id]) + ': acc'], what);
  }
});

test('decisions: a decision kept across typed edits is on the change it was made on, on random edits of texts full of twins', () => {
  // The oracle knows where each edit was made and follows each word by the place of its own characters: a word is the
  // same where no edit touched it and the edited text has that word at the place it moved to. Diffy may drop a decision
  // it can't be sure of (and say so), but never keep one on another change.
  const K = E.K, rnd = random(20261208);
  const own = D => { let o = D.lead.length; return D.toks.map(t => { const c = o + t.pre.length, brk = t.kind === K.PB || t.kind === K.EOF; o = c + (brk ? t.sep : t.t).length; return [c, t.kind === K.EOF ? c : o]; }); };
  const follow = (D0, D1, edits) => {
    const at = new Map(); own(D1).forEach(([s, e], j) => at.set(s + ',' + e, j));
    const out = own(D0).map(([s, e], i) => {
      for (const [es, ee, n] of edits) {
        if (e <= es && s < ee) { if (s === e && s === es && ee > es) return -1; continue; }
        if (s >= ee) { s += n - (ee - es); e += n - (ee - es); } else return -1;
      }
      const j = at.get(s + ',' + e);
      return j != null && D1.toks[j].kind === D0.toks[i].kind && D1.toks[j].t === D0.toks[i].t ? j : -1;
    });
    // a paragraph break whose blank lines an edit touched is the same break where the words on its two sides are, still
    // on the two sides of one break
    D0.toks.forEach((t, i) => { if (t.kind === K.PB && out[i] < 0 && out[i - 1] >= 0 && out[i + 1] === out[i - 1] + 2 && D1.toks[out[i - 1] + 1].kind === K.PB) out[i] = out[i - 1] + 1; });
    return out;
  };
  const place = (a, b) => a.slice().sort((p, q) => p - q).join(',') + '|' + b.slice().sort((p, q) => p - q).join(',');
  const SENT = ['Pay N now.', 'Pay N now.', 'We pay N later.', 'Pay N now and N later.', 'The fee is N euros.'];
  const INS = ['', '1', '0', '2', '12', '10', ' ', 'Pay 12 now. ', 'Pay 10 now. ', '\n\n', 'x', 'now. Pay 12'];
  let kept = 0;
  for (let run = 0; run < 400; run++) {
    const num = () => rnd() < 0.5 ? '10' : '12', a = Array.from({ length: 3 + Math.floor(rnd() * 5) }, () => rnd.pick(SENT).replace(/N/g, num));
    const b = a.map(s => s.replace(/1[02]/g, x => rnd() < 0.4 ? (x === '10' ? '12' : '10') : x));
    const seps = a.map(() => rnd() < 0.3 ? '\n\n' : ' '), text = l => l.map((s, i) => (i ? seps[i] : '') + s).join('') + '\n';
    const d = decisions(); d.set(text(a), text(b));
    const M0 = d.ensureModel();
    for (const id of M0.order) if (rnd() < 0.5) d.decide([id], rnd() < 0.5 ? 'acc' : 'rej');
    const before = new Map(d.st.dec); if (!before.size) continue;
    // one to three edits, of one box or both, typed with no comparison between them
    const edits = { a: [], b: [] }, t0 = d.toasts.length;
    for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) {
      const side = rnd() < 0.75 ? 'b' : 'a', s0 = (side === 'a' ? d.ta : d.tb).value;
      const s = Math.floor(rnd() * (s0.length + 1)), e = Math.min(s0.length, s + Math.floor(rnd() * 6)), ins = rnd.pick(INS), s1 = s0.slice(0, s) + ins + s0.slice(e);
      if (!s1.trim()) continue;
      // (what an edit put back as it was is no edit)
      const del = s0.slice(s, e); let p = 0, q = 0;
      while (p < del.length && p < ins.length && del[p] === ins[p]) p++;
      while (q < del.length - p && q < ins.length - p && del[del.length - 1 - q] === ins[ins.length - 1 - q]) q++;
      if (e - q > s + p || ins.length > p + q) edits[side].push([s + p, e - q, ins.length - p - q]);
      // (half the insertions typed key by key, as a person types: each key an edit the page notes, and merges)
      if (e === s && ins.length > 1 && rnd() < 0.5) for (let k = 1; k < ins.length; k++) { const part = s0.slice(0, s) + ins.slice(0, k) + s0.slice(s); if (side === 'a') d.set(part, d.tb.value); else d.set(d.ta.value, part); }
      if (side === 'a') d.set(s1, d.tb.value); else d.set(d.ta.value, s1);
    }
    const M1 = d.ensureModel(), mA = follow(M0.A, M1.A, edits.a), mB = follow(M0.B, M1.B, edits.b), at = new Map();
    for (const id of M1.order) at.set(place(M1.hunks[id].a, M1.hunks[id].b), id);
    const expect = new Map();
    for (const [id, v] of before) { const h = M0.hunks[id], x = h.a.map(t => mA[t]), y = h.b.map(t => mB[t]); if (!x.includes(-1) && !y.includes(-1) && at.has(place(x, y))) expect.set(at.get(place(x, y)), v); }
    const msg = d.toasts.slice(t0).find(t => /no longer appl/.test(t)), lost = msg ? +msg.split(' ')[0] : 0;
    for (const [id, v] of d.st.dec) assert.equal(expect.get(id), v, 'run ' + run + ': a decision on a change it was not made on');
    assert.equal(before.size - d.st.dec.size, lost, 'run ' + run + ': every decision dropped is counted in the message');
    kept += d.st.dec.size;
  }
  assert.ok(kept > 100, 'decisions are kept at all: ' + kept);
});

test('decisions: the whole text of a box deleted or cut starts over once, and the message that says so stays', () => {
  // Select all and press Delete started over twice, before the edit and after it, and the second start took away the
  // message of the first: the decisions were cleared with nothing on screen to say so, and its Undo was gone with it.
  const a = 'The rent is 10 euros a day.\n', b = 'The rent is 12 euros a day.\n';
  // the box, with all of its text selected (or all but its last line break), told of an edit before it is made and after
  // (and the edit noted then, as the page does)
  const edit = (d, kind, after, end) => {
    Object.assign(d.ta, { selectionStart: 0, selectionEnd: end });
    d.boxEdit('a', d.ta, { inputType: kind }); d.ta.value = after; d.boxEdit('a', d.ta, null); if (d.noteEdit) d.noteEdit('a', after);
  };
  for (const [kind, after, what, end] of [['deleteContentBackward', '', 'Cleared', a.length], ['deleteContentForward', '', 'Cleared', a.length], ['deleteByCut', '', 'Cleared', a.length],
    ['deleteContentBackward', '\n', 'Cleared', a.length - 1], ['insertText', 'x', 'Replaced', a.length], ['insertFromPaste', 'Another text.\n', 'Replaced', a.length]]) {
    const d = decisions(); d.set(a, b); d.decide([d.ensureModel().order[0]], 'rej');
    const before = stateOf(d), final = finalOf(d), where = kind + (end < a.length ? ', the last line break left out' : '');
    edit(d, kind, after, end);
    assert.deepEqual(d.onScreen.map(t => t.m), [what + ' the original.' + yours(1, 'cleared')], where);
    // one fresh start, which holds the decision (a second start on top of it would hold none)
    assert.deepEqual([d.st.dec.size, hist(d.st.undo), d.st.undo[0].state.dec.size], [0, ['a fresh start'], 1], where);
    // one press of the message's Undo brings the text and the decision back
    d.pressUndo(); d.ensureModel();
    assert.deepEqual([stateOf(d), finalOf(d)], [before, final], where);
  }
});

// The box's own undo and redo (Ctrl+Z and Ctrl+Y with the cursor in a box) are the browser's. Box a as the browser edits
// it, as Chromium does: Diffy is told of an edit before it is made, with what is selected then, and after it (and then
// notes the edit, as the page does). An undo puts back the text before an edit and selects what was selected then (all
// of it, for a text typed over); a redo puts back the text after it.
const inBox = (d, inputType, sel, value) => {
  Object.assign(d.ta, { selectionStart: sel[0], selectionEnd: sel[1] });
  d.boxEdit('a', d.ta, { inputType }); d.ta.value = value; d.boxEdit('a', d.ta, null); if (d.noteEdit) d.noteEdit('a', value);
};
const RENT = ['The rent is 10 euros a day.\n', 'The rent is 12 euros a day.\n'];
const rejected = () => { const d = decisions(); d.set(...RENT); d.decide([d.ensureModel().order[0]], 'rej'); return d; };
const messages = d => d.onScreen.map(t => t.m);

test('decisions: Ctrl+Z in a box typed over brings back the text and the decisions, and Ctrl+Y there clears them again', () => {
  // The box's own undo brought back the text only: the decisions stayed cleared, and only the message's Undo, or
  // Ctrl+Z outside the boxes, brought them back.
  const [a] = RENT, all = [0, a.length], d = rejected(), M = d.st.M, before = stateOf(d), final = finalOf(d);
  inBox(d, 'insertText', all, 'x'); d.ensureModel(); // select all, type x
  const after = stateOf(d);
  assert.deepEqual([d.st.dec.size, messages(d)], [0, ['Replaced the original.' + yours(1, 'cleared')]]);
  // Ctrl+Z: the browser puts the text back; the decision comes back, on the comparison it was made on
  inBox(d, 'historyUndo', [1, 1], a);
  assert.deepEqual([stateOf(d), finalOf(d), d.st.M === M, messages(d)], [before, final, true, ['Undone.' + yours(1, 'back')]]);
  // Ctrl+Y: the text is typed over again, with the message and its Undo
  inBox(d, 'historyRedo', all, 'x'); d.ensureModel();
  assert.deepEqual([stateOf(d), messages(d)], [after, ['Replaced the original.' + yours(1, 'cleared')]]);
  // and again; after a Ctrl+Y, the message's Undo works as before
  inBox(d, 'historyUndo', [1, 1], a); d.ensureModel();
  assert.deepEqual([stateOf(d), finalOf(d)], [before, final]);
  inBox(d, 'historyRedo', all, 'x'); d.ensureModel(); d.pressUndo(); d.ensureModel();
  assert.deepEqual([stateOf(d), finalOf(d)], [before, final]);
});

test('decisions: Ctrl+Z in a box brings back x, then the text and the decisions, after select all, x and Backspace', () => {
  // two fresh starts, the second with nothing left to clear; Ctrl+Y twice and Ctrl+Z twice again end in the same places
  const [a] = RENT, all = [0, a.length], d = rejected(), before = stateOf(d), final = finalOf(d);
  inBox(d, 'insertText', all, 'x'); d.ensureModel(); inBox(d, 'deleteContentBackward', [1, 1], '');
  assert.equal(d.st.dec.size, 0);
  inBox(d, 'historyUndo', [0, 0], 'x'); d.ensureModel();
  assert.deepEqual([d.ta.value, d.st.dec.size, messages(d)], ['x', 0, []]);
  inBox(d, 'historyUndo', [1, 1], a);
  assert.deepEqual([stateOf(d), finalOf(d), messages(d)], [before, final, ['Undone.' + yours(1, 'back')]]);
  inBox(d, 'historyRedo', all, 'x'); d.ensureModel(); inBox(d, 'historyRedo', [1, 1], '');
  assert.deepEqual([d.ta.value, d.st.dec.size], ['', 0]);
  inBox(d, 'historyUndo', [0, 0], 'x'); d.ensureModel(); inBox(d, 'historyUndo', [1, 1], a);
  assert.deepEqual([stateOf(d), finalOf(d)], [before, final]);
});

test('decisions: Ctrl+Z in a box whose whole text was deleted or cut brings back the text and the decisions', () => {
  const [a] = RENT;
  for (const [kind, sel, left] of [['deleteContentBackward', [0, a.length], ''], ['deleteContentForward', [0, a.length], ''], ['deleteByCut', [0, a.length], ''], ['deleteContentBackward', [0, a.length - 1], '\n']]) {
    const d = rejected(), before = stateOf(d), final = finalOf(d), where = kind + (left ? ', the last line break left out' : '');
    inBox(d, kind, sel, left);
    assert.deepEqual([d.st.dec.size, messages(d)], [0, ['Cleared the original.' + yours(1, 'cleared')]], where);
    inBox(d, 'historyUndo', [0, 0], a);
    assert.deepEqual([stateOf(d), finalOf(d), messages(d)], [before, final, ['Undone.' + yours(1, 'back')]], where);
  }
});

test('decisions: Ctrl+Z in a box is never taken for its text typed over, also with all of the text selected', () => {
  // A word typed in the box keeps the decision, and so does Ctrl+Z, which takes the word out again, also with all of the
  // text selected: by hand, or by the undo before it (an undo selects the text it brings back). Diffy took that for the
  // whole text typed over and cleared the decision.
  const [a] = RENT, end = a.length - 1, more = a.slice(0, end) + ' Indeed.' + a.slice(end), final = finalOf(rejected());
  for (const how of ['selected by hand', 'selected by an undo']) {
    const d = rejected();
    inBox(d, 'insertText', [end, end], more); d.ensureModel();
    const typed = stateOf(d);
    assert.equal(d.st.dec.size, 1, how);
    if (how === 'selected by an undo') { inBox(d, 'insertText', [0, more.length], 'x'); d.ensureModel(); inBox(d, 'historyUndo', [1, 1], more); assert.deepEqual(stateOf(d), typed, how); }
    inBox(d, 'historyUndo', [0, more.length], a); d.ensureModel();
    assert.deepEqual([d.ta.value, d.st.dec.size, hist(d.st.undo).includes('a fresh start'), finalOf(d)], [a, 1, false, final], how);
    assert.deepEqual(messages(d).filter(m => / cleared\.$/.test(m)), [], how);
  }
});

test('decisions: Ctrl+Z in a box brings back no decisions that a comparison setting switched has cleared', () => {
  // A setting switched starts over with the texts as they are. A word typed and taken out again with the box's own undo
  // puts back those texts, but not the setting, so nothing comes back; nor when the setting is switched back, which is a
  // second fresh start on top of the first. Diffy's own Ctrl+Z, outside the boxes, still brings everything back.
  const [a] = RENT, end = a.length - 1, more = a.slice(0, end) + ' Indeed.' + a.slice(end), d = rejected(), before = stateOf(d), final = finalOf(d);
  switchTo(d, 'moves', false);
  for (const how of ['switched', 'switched back']) {
    if (how === 'switched back') switchTo(d, 'moves', true);
    inBox(d, 'insertText', [end, end], more); d.ensureModel(); inBox(d, 'historyUndo', [more.length - 1, more.length - 1], a); d.ensureModel();
    assert.deepEqual([d.ta.value, d.st.dec.size, hist(d.st.undo), messages(d).filter(m => / back\.$/.test(m))], [a, 0, ['a fresh start'], []], how);
  }
  d.undo(); d.undo(); d.ensureModel();
  assert.deepEqual([stateOf(d), finalOf(d)], [before, final]);
});

test('decisions: Undo puts back the box that was replaced and leaves the typing in the other, unless decisions are involved', () => {
  // (Undo put back both boxes: typing done in the other box since went into Ctrl+Y, and a Swap then lost it for good)
  const typed = RENT[1] + 'Pets are welcome.\n', a2 = 'The rent is 10 euros a week.\n';
  for (const how of ['a file', 'Clear']) {
    const d = decisions(); d.set(...RENT); d.ensureModel();
    if (how === 'a file') d.setTexts({ a: a2 }, { a: 'week.txt' }, 'Loaded week.txt'); else d.setTexts({ a: '' }, {}, 'Cleared the original.');
    d.ensureModel(); d.set(d.ta.value, typed); d.ensureModel();
    d.pressUndo(); d.ensureModel();
    assert.deepEqual([d.ta.value, d.tb.value, d.st.names.a, messages(d).at(-1)], [RENT[0], typed, '', 'Undone.'], how + ', its Undo');
    d.redo(); d.ensureModel();
    assert.deepEqual([d.ta.value, d.tb.value, d.st.names.a], [how === 'a file' ? a2 : '', typed, how === 'a file' ? 'week.txt' : ''], how + ', Ctrl+Y');
    d.undo(); d.swapTexts();
    assert.deepEqual([d.ta.value, d.tb.value], [typed, RENT[0]], how + ', Ctrl+Z, then Swap');
  }
  // With decisions, both texts go back as they were, so that each decision is on the very change it was made on, and
  // Ctrl+Y brings back what was typed. (Kept typing would be compared as an edit, and a change only like the decided one,
  // elsewhere, could take its decision: the review of 1.1.3.)
  const e = rejected(), was = decided(e), final = finalOf(e);
  e.setTexts({ a: a2 }, { a: 'week.txt' }, 'Loaded week.txt'); e.ensureModel(); e.set(e.ta.value, typed); e.ensureModel();
  e.pressUndo(); e.ensureModel();
  assert.deepEqual([e.ta.value, e.tb.value, decided(e), finalOf(e), messages(e).at(-1)], [RENT[0], RENT[1], was, final, 'Undone. Your 1 decision is back.'], 'decided, its Undo');
  e.redo(); e.ensureModel();
  assert.deepEqual([e.ta.value, e.tb.value, e.st.dec.size], [a2, typed, 0], 'decided, Ctrl+Y');
  const T = ['We pay 10 now.\n\nWe pay 10 later.\n', 'We pay 12 now.\n\nWe pay 10 later.\n'], t = decisions(); t.set(...T);
  t.decide([t.ensureModel().order[0]], 'rej');
  t.setTexts({ a: 'Something else.\n' }, {}, 'Pasted.'); t.ensureModel(); t.set(t.ta.value, 'We pay 10 now.\n\nWe pay 12 later.\n'); t.ensureModel();
  t.undo(); t.ensureModel();
  const where = d => [...d.st.dec].map(([id, v]) => 'paragraph ' + (d.st.M.B.toks[d.st.M.hunks[id].b[0]].p + 1) + ': ' + v);
  assert.deepEqual([t.tb.value, where(t)], [T[1], ['paragraph 1: rej']], 'a change like the decided one, elsewhere');
  // a setting switched replaced no box: with nothing decided, Ctrl+Z puts the setting back and leaves both boxes as they
  // are; with a decision, both texts go back too
  const s = decisions(); s.set(...RENT); s.ensureModel();
  s.setTexts({ a: a2 }, {}, 'Pasted.'); s.ensureModel(); // (a start, so that the setting switched next is a step too)
  switchTo(s, 'moves', false); s.set(s.ta.value, typed); s.ensureModel();
  s.undo(); s.ensureModel();
  assert.deepEqual([s.S.moves, s.ta.value, s.tb.value], [true, a2, typed], 'a setting switched, nothing decided');
  const r = rejected();
  switchTo(r, 'moves', false); r.set(r.ta.value, typed); r.ensureModel();
  r.undo(); r.ensureModel();
  assert.deepEqual([r.S.moves, r.tb.value, decided(r)], [true, RENT[1], was], 'a setting switched, decided');
});

test('decisions: the whole text of a box pasted over itself starts over once, and Ctrl+Z and Ctrl+Y outside the box keep it', () => {
  // The boxes then hold the texts of the fresh start just made: it stays made (it is undone by Ctrl+Z, in the box or
  // outside it), and the state it left, which Ctrl+Y outside the box puts back, holds the text, not an empty box.
  const [a] = RENT, d = rejected(), before = stateOf(d);
  inBox(d, 'insertFromPaste', [0, a.length], a); d.ensureModel();
  const after = stateOf(d);
  assert.deepEqual([d.st.dec.size, hist(d.st.undo), messages(d)], [0, ['a fresh start'], ['Replaced the original.' + yours(1, 'cleared')]]);
  d.undo(); d.ensureModel(); assert.equal(stateOf(d), before);
  d.redo(); d.ensureModel(); assert.equal(stateOf(d), after);
});

test('decisions: the page notes an edit after the fresh start it makes, so Undo puts back what was typed before it with its note', () => {
  // A word typed in the original, then all of it deleted but its last line break, which starts over once the edit is
  // made (see boxEdit). Noted first, that edit went into the state the fresh start keeps, whose text is from before it:
  // Undo found a note that didn't fit the text, started it afresh, and the decision went, with the message. Run through
  // the page's own listener (boxInput), as the browser calls it. (From the review of 1.1.4.)
  const A = 'The rent is 10 euros a day.\n\nPets are welcome.\n', B = 'The rent is 12 euros a day.\n\nPets are welcome.\n';
  const typed = A.replace('welcome', 'very welcome'), at = A.indexOf('welcome');
  const edit = (d, inputType, sel, value) => { Object.assign(d.ta, { selectionStart: sel[0], selectionEnd: sel[1] }); d.boxEdit('a', d.ta, { inputType }); d.ta.value = value; d.boxInput('a', d.ta); };
  const d = decisions(); d.set(A, B); d.decide([d.ensureModel().order[0]], 'rej');
  edit(d, 'insertText', [at, at], typed); // (with no comparison after it: long texts)
  edit(d, 'deleteContentBackward', [0, typed.length - 1], '\n');
  assert.deepEqual([d.ta.value, d.st.dec.size, messages(d)], ['\n', 0, ['Cleared the original.' + yours(1, 'cleared')]]);
  d.pressUndo(); d.ensureModel();
  assert.deepEqual([d.ta.value, finalOf(d), d.toasts.filter(t => /no longer appl/.test(t))], [typed, 'The rent is 10 euros a day.\n\nPets are welcome.\n', []]);
});

test('decisions: after a fresh start, Undo or Ctrl+Z puts everything back and Ctrl+Y starts over again, on random edits', () => {
  const rnd = random(4711), OPTS = [['moves', [true, false]], ['markdown', [true, false]], ['paraMode', ['auto', 'blank', 'line']]];
  let checked = 0;
  for (let run = 0; run < 300; run++) {
    const { a, b } = randomPair(rnd), d = decisions();
    for (const [k, vs] of OPTS) d.S[k] = rnd.pick(vs);
    d.set(a, b); const M = d.ensureModel();
    if (!M.order.length) continue;
    for (let k = 1 + Math.floor(rnd() * 5); k > 0; k--) d.decide([rnd.pick(M.order)], rnd() < 0.5 ? 'acc' : 'rej');
    if (rnd() < 0.3) d.undo();
    if (!d.st.dec.size) continue;
    const before = stateOf(d), final = finalOf(d), how = rnd.pick(['setting', 'swap', 'text', 'typed']);
    const where = 'run ' + run + ' (' + how + ')\noriginal: ' + JSON.stringify(a) + '\nrevised:  ' + JSON.stringify(b);
    if (how === 'setting') { const [key, vals] = rnd.pick(OPTS); switchTo(d, key, rnd.pick(vals.filter(v => v !== d.S[key]))); }
    else if (how === 'swap') { d.swapTexts(); d.ensureModel(); }
    else if (how === 'text') { d.setTexts({ [rnd() < 0.5 ? 'a' : 'b']: rnd.pick(BASES) }, {}, 'Pasted.'); d.ensureModel(); }
    else { d.typedOver('b', d.tb.value, 'Replaced'); d.set(d.ta.value, mutate(d.tb.value, rnd)); d.ensureModel(); }
    const after = stateOf(d);
    assert.deepEqual([d.st.dec.size, hist(d.st.undo), d.st.redo.length], [0, ['a fresh start'], 0], where);
    assert.match(d.toasts.at(-1), / cleared\.$/, where);
    if (rnd() < 0.5) d.pressUndo(); else d.undo();
    d.ensureModel();
    assert.deepEqual([stateOf(d), finalOf(d)], [before, final], where);
    d.redo(); d.ensureModel(); assert.equal(stateOf(d), after, where);
    d.undo(); d.ensureModel(); assert.equal(stateOf(d), before, where);
    checked++;
  }
  assert.ok(checked > 150, 'enough runs with decisions (' + checked + ')');
});

/* ---------- line breaks inside a paragraph ---------- */
// The text a rendered comparison shows, as the browser draws it. Inline, a decided change shows one side (the style
// rules .uni .h.acc .d and .uni .h.rej .i, and the paragraphs of a move's other place, are hidden), and so does one the
// filters hide (.uni .h.off:not(.rej) .d); side by side, each column shows its own draft (a, b). A line break is an
// empty block (.nl). Marks that are no text (a move's tag, a spacing mark) are left out.
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
function shown(html) {
  const out = { u: '', a: '', b: '' }, stack = [], has = (c, ...names) => names.every(n => c.includes(n));
  const hidden = () => stack.some((c, i) => has(c, 'mvtag') || has(c, 'wsm') || has(c, 'acc', 'blk-mvs') || has(c, 'rej', 'blk-mvd') ||
    (has(c, 'off', 'blk-del') && !has(c, 'rej')) || has(c, 'off', 'blk-ins', 'rej') || (has(c, 'off', 'blk-mvs') && !has(c, 'rej')) ||
    (has(c, 'd') && stack.slice(0, i).some(p => has(p, 'h', 'acc') || (has(p, 'h', 'off') && !has(p, 'rej')))) || (has(c, 'i') && stack.slice(0, i).some(p => has(p, 'h', 'rej'))));
  for (const [, close, tag, attrs, text] of html.matchAll(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/g)) {
    const cell = stack.find(c => c.includes('cell')), where = cell ? (cell.includes('a') ? 'a' : 'b') : 'u';
    if (text !== undefined) { if (!hidden()) out[where] += text.replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ENTITY[e]); }
    else if (close) { stack.pop(); if (tag === 'p') out[where] += '\n\n'; }
    else { const c = (/class="([^"]*)"/.exec(attrs) || [, ''])[1].split(' '); stack.push(c); if (c.includes('nl') && !hidden()) out[where] += '\n'; }
  }
  return out;
}
// its lines, with the spacing inside a line and the blank lines between paragraphs left aside (an empty block makes
// no empty line inside a paragraph either)
const linesOf = s => s.replace(/¶/g, '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
const allDecided = (M, d) => linesOf(shown(E.renderUnified(M, { markup: true, dec: () => d, cls: () => ' ' + d })).u);
// a flagged change whose first mark opens with a line break: its flag dot would stand at the end of the line above
const dotAbove = html => /<span class="(?=[^"]*\bfl\b)(?=[^"]*\bh0\b)h [^"]*"[^>]*>(?:<(?:del|ins) class="[^"]*">)?<span class="nl">/.test(html);

test('a line break its writer put inside a paragraph is drawn as one, inline and side by side; a hard-wrapped text is joined', () => {
  const letter = c => 'Please send the signed copy to:\nJohn Smith\n12 High Street\n' + c + '\n\nThe tide is full, the moon lies fair\nUpon the straits.\n';
  const M = E.compare(letter('London'), letter('Leeds'), {});
  assert.deepEqual(allDecided(M, 'acc'), ['Please send the signed copy to:', 'John Smith', '12 High Street', 'Leeds', 'The tide is full, the moon lies fair', 'Upon the straits.']);
  const side = shown(E.renderSplit(M, {}));
  assert.deepEqual(linesOf(side.a), linesOf(letter('London')));
  assert.deepEqual(linesOf(side.b), linesOf(letter('Leeds')));
  // a line put in, or taken out, shows on a line of its own, and is gone once decided its way
  const flat = letter('London').replace('12 High Street\n', '12 High Street\nFlat 4\n');
  for (const [x, y] of [[letter('London'), flat], [flat, letter('London')]]) {
    const F = E.compare(x, y, {});
    assert.deepEqual(linesOf(shown(E.renderUnified(F, {})).u).slice(1, 5), ['John Smith', '12 High Street', 'Flat 4', 'London']);
    assert.deepEqual(allDecided(F, 'acc'), linesOf(y));
    assert.deepEqual(allDecided(F, 'rej'), linesOf(x));
  }
  // an email wrapped at a fixed width: its lines are joined into paragraphs, as before
  const email = w => 'Hi Sam,\n\nThanks for sending the draft over. I read it on the train and\nthink the second section needs more ' + w + ' before we send it\nto the board next week.\n\nBest,\nKim\n';
  assert.deepEqual(allDecided(E.compare(email('work'), email('detail'), {}), 'acc'),
    ['Hi Sam,', 'Thanks for sending the draft over. I read it on the train and think the second section needs more detail before we send it to the board next week.', 'Best, Kim']);
});

test('a line in small letters after a short one is no hard wrapping: "test123" typed under the title of the example', () => {
  const B = EX_A.replace('The Lighthouse Proposal\n\n', 'The Lighthouse Proposal\ntest123\n'), M = E.compare(EX_A, B, {});
  // (read as wrapped, the title was "removed" and "The Lighthouse Proposal test123" added, flagged as names and a number)
  // (a line added whole is flagged for its words, as "test123" is anywhere: it holds a figure)
  assert.deepEqual(M.order.map(id => label(M.hunks[id])), ['Paragraphs merged', 'Sentence added [number]']);
  const acc = allDecided(M, 'acc');
  assert.deepEqual(acc.slice(0, 2), ['The Lighthouse Proposal', 'test123']);
  assert.match(acc[2], /^In 2019, /);
});

test('inline and side by side show the lines of the text, however the changes are decided, and a flag dot stays on its line, on random edits', () => {
  const rnd = random(2811);
  const base = 'Dear Ms Jones,\n\nThank you for your letter of 3 May. Please send the signed copy to:\nJohn Smith\n12 High Street\nLondon\n\n' +
    'The tide is full, the moon lies fair\nUpon the straits.\nCome to the window, sweet is the night air!\n\n' + EX_A.split('\n\n').slice(1, 3).join('\n\n') +
    '\n\nOur terms:\n- payment within 30 days\n- delivery by courier\nSigned,\nThe Board\n';
  const WORDS = ['Leeds', 'river', 'Flat 9', 'must', 'not', '45', 'the', '**bold**'];
  // lines put in, taken out, joined, split and moved, and words replaced
  const edit = s => {
    for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) {
      const ls = s.split('\n'), r = rnd(), at = Math.floor(rnd() * ls.length);
      if (r < 0.17) ls.splice(at, 0, rnd.pick(WORDS));
      else if (r < 0.34 && ls[at]) ls.splice(at, 1);
      else if (r < 0.5 && at + 1 < ls.length && ls[at].trim() && ls[at + 1].trim()) ls.splice(at, 2, ls[at] + ' ' + ls[at + 1]);
      else if (r < 0.66) { const w = ls[at].split(' '); if (w.length > 2) { const c = 1 + Math.floor(rnd() * (w.length - 1)); ls[at] = w.slice(0, c).join(' ') + '\n' + w.slice(c).join(' '); } }
      else if (r < 0.83) { if (ls[at].trim()) { const [l] = ls.splice(at, 1); ls.splice(Math.floor(rnd() * (ls.length + 1)), 0, l); } }
      else { const w = ls[at].split(' '); w[Math.floor(rnd() * w.length)] = rnd.pick(WORDS); ls[at] = w.join(' '); }
      s = ls.join('\n');
    }
    return s;
  };
  let runs = 0, moved = 0, touching = 0;
  for (let run = 0; run < 300; run++) {
    // ("Paragraphs: Each line" has no line breaks inside a paragraph: every line is one. The inline view draws the
    // paragraphs of the texts whatever was decided, a known limit of its own.)
    const a = rnd() < 0.3 ? edit(base) : base, b = edit(a), opt = { markdown: rnd() < 0.7, moves: rnd() < 0.8, paraMode: rnd.pick(['auto', 'blank']) };
    const M = E.compare(a, b, opt);
    // (a text read as hard-wrapped joins its lines into paragraphs, as the first of these tests says)
    if (a === b || [M.A, M.B].some(D => D.mode === 'wrap' || (D.mode === 'blank' && !D.lineEnds))) continue;
    runs++; if (M.order.some(id => M.hunks[id].kind === 'move')) moved++;
    const where = ' (run ' + run + ', ' + JSON.stringify(opt) + ')\noriginal: ' + JSON.stringify(a) + '\nrevised:  ' + JSON.stringify(b);
    assert.deepEqual(allDecided(M, 'acc'), linesOf(acceptAll(M)), 'inline, every change accepted' + where);
    assert.deepEqual(allDecided(M, 'rej'), linesOf(rejectAll(M)), 'inline, every change rejected' + where);
    // Each change decided one way or the other, at random (moved text and the edits made to it apart). Two words kept
    // from two different changes can touch, as in 1.0.7 (a known limit of its own): "-" put in and the "-" of "- delivery"
    // kept, with nothing between them, reads "-- delivery" where Final has two lines. That is allowed here, and only that.
    const mix = new Map(M.order.map(id => [id, rnd() < 0.5 ? 'acc' : 'rej'])), d = h => mix.get(h.id) || 'acc';
    const got = linesOf(shown(E.renderUnified(M, { markup: true, dec: d, cls: h => ' ' + d(h) })).u), want = linesOf(E.merge(M, h => d(h) === 'acc'));
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      const g = got.map(x => x.replace(/ /g, '')), w = want.map(x => x.replace(/ /g, ''));
      let i = 0, j = 0;
      while (i < g.length && j < w.length) if (g[i] === w[j]) { i++; j++; } else if (g[i] === w[j] + w[j + 1]) { i++; j += 2; } else break;
      assert.ok(i === g.length && j === w.length, 'inline, a mix of decisions ' + JSON.stringify([...mix]) + where + '\nshown: ' + JSON.stringify(got) + '\nFinal: ' + JSON.stringify(want));
      touching++;
    }
    // every change undecided and hidden by the filters reads as the revised text
    assert.deepEqual(linesOf(shown(E.renderUnified(M, { markup: true, hidden: () => true })).u), linesOf(b), 'inline, every change hidden by the filters' + where);
    const inline = E.renderUnified(M, { markup: true }), split = E.renderSplit(M, { markup: true }), side = shown(split);
    assert.deepEqual(linesOf(side.a), linesOf(a), 'side by side, the original' + where);
    assert.deepEqual(linesOf(side.b), linesOf(b), 'side by side, the revised text' + where);
    assert.ok(!dotAbove(inline) && !dotAbove(split), 'a flag dot at the end of the line above its change' + where);
    // (a line break is an empty block, never a line feed: two line feeds would make an empty line wherever a decision
    // hides what stood between them)
    assert.ok(!/\n/.test(inline) && !/\n/.test(split), 'a line feed in the drawn text' + where);
  }
  assert.ok(runs > 150 && moved > 30, 'enough runs whose line breaks are their writer\'s own (' + runs + '), with moved lines (' + moved + ')');
  assert.ok(touching < runs / 20, 'words that touch stay rare (' + touching + ' of ' + runs + ')');
});

/* ---------- found by reading the code of 1.0.10 ---------- */
test('a hidden or direction character stays in the text drawn on screen, and its badge only shows its name', () => {
  // The Final view drew a direction mark as its name: selecting the text there and copying it gave the letters "RLM"
  // in place of the mark. The badge now holds the character, and the style shows the name, which a copy leaves out.
  const plain = h => h.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);
  for (const n of [0x061C, 0x200E, 0x200F, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0x2066, 0x2067, 0x2068, 0x2069, 0x00AD, 0x200B, 0x200D, 0x2060, 0xFEFF, 0xFE0F, 0xE0041]) {
    const s = 'Pay <10> & "go" ' + chr(n) + 'now.';
    for (const changed of [false, true]) assert.equal(plain(E.vis(s, changed)), s, 'U+' + n.toString(16).toUpperCase() + (changed ? ', inside a change' : ''));
  }
  const RLM = chr(0x200F);
  assert.equal(E.vis('a' + RLM + 'b'), 'a<span class="ctl" title="right-to-left mark" data-l="RLM">' + RLM + '</span>b');
  // the name is shown by a rule that the exported redline page carries too; the badge is a box of its own, in which a
  // direction character reorders nothing outside it
  const marksCss = html.slice(html.indexOf('/* @redline-start'), html.indexOf('/* @redline-end */'));
  assert.match(marksCss, /\.ctl\{display:inline-block;[^}]*\}\s*\.ctl::before\{content:attr\(data-l\)\}/);
  // drawn in a comparison: a direction mark in unchanged text, and a hidden character added inside a word
  const LRO = chr(0x202D), ZWSP = chr(0x200B), M = E.compare('Pay ' + LRO + 'now today.\n', 'Pay ' + LRO + 'now to' + ZWSP + 'day.\n', {});
  assert.ok(plain(E.renderSplit(M, {})).includes('Pay ' + LRO + 'now to' + ZWSP + 'day.'), 'side by side');
  assert.ok(plain(E.renderUnified(M, { dec: () => 'acc', cls: () => ' acc' })).includes(LRO + 'now'), 'inline');
});

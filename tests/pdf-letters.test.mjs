// Tests of the PDF reader's second layer: codes to letters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPdf, makeFont, pageReader, glyphText, codesOf, readCMap, quick } from './pdf.mjs';
import { drawn, words, copyTable as table, ttf } from './pdf-make.mjs';
const LETTERS = Array.from({ length: 95 }, (_, i) => 32 + i), chr = c => String.fromCharCode(c);
const same = Object.fromEntries(LETTERS.map(c => [c, chr(c)])), arial = Object.fromEntries(LETTERS.map(c => [c, c - 29])); // Arial's shapes follow the letters, 29 lower
// The font of a one-line file, and how many faults reading it gave. objects: from number 50.
const fontOf = async (dict, objects = {}) => { const P = await openPdf(drawn('', { fonts: { F2: '49 0 R' }, objects: { 49: dict, ...objects } })), before = P.faults, f = makeFont(P, P.get(P.get(P.pages[0].res, 'Font'), 'F2')); return { f, t: (...codes) => codes.map(c => f.letter(c).t), get faults() { return P.faults - before; } }; };
const file = (tables, more = '') => ({ dict: more, data: ttf(tables) }), about = (n, k = 'FontFile2', flags = 32) => '<</Type/FontDescriptor/Flags ' + flags + '/' + k + ' ' + n + ' 0 R>>';
const plain = (more, o = {}) => '<</Type/Font/Subtype/' + (o.kind || 'TrueType') + '/BaseFont/' + (o.name || 'ABCDEF+Arial') + more + '>>';
const wide = (more, inner = '', kind = 'CIDFontType2') => '<</Type/Font/Subtype/Type0/BaseFont/ABCDEF+Arial' + (/\/Encoding/.test(more) ? '' : '/Encoding/Identity-H') + more + '/DescendantFonts[<</Type/Font/Subtype/' + kind + '/DW 500' + inner + '>>]>>';
const said = async (b, page = 0) => { const P = await openPdf(b), { lines, info } = pageReader(P)(P.pages[page]); return { t: lines.map(L => L.parts.map(p => p.t).join('')).join('\n'), info }; };

test('pdf letters: the usual code tables', () => {
  const pick = (name, ...codes) => codes.map(c => codesOf(name)[c]).join('');
  assert.equal(pick('WinAnsiEncoding', 65, 128, 146, 173, 233, 127, 129), 'A€’-é••'); assert.equal(pick('MacRomanEncoding', 65, 142, 208, 222), 'Aé–ﬁ'); assert.equal(pick('StandardEncoding', 39, 96, 174, 177, 208, 225, 232, 251), '’‘ﬁ–—ÆŁß');
  assert.equal(pick('Symbol', 97, 34, 163, 242, 230, 246, 225), 'α∀≤∫()⟨'); assert.equal(pick('ZapfDingbats', 33, 37, 42, 52, 72, 110, 172, 182, 213, 254), '✁☎☛✔★■①❶→➾');
  for (const name of ['WinAnsiEncoding', 'MacRomanEncoding', 'StandardEncoding']) { assert.equal(LETTERS.filter(c => c !== 39 && c !== 96).map(c => codesOf(name)[c]).join(''), LETTERS.filter(c => c !== 39 && c !== 96).map(chr).join('')); for (const c of [0, 9, 31]) assert.equal(codesOf(name)[c], '', 'code ' + c + ' draws nothing'); }
});

test('pdf letters: names of shapes', () => {
  const names = { A: 'A', nine: '9', eacute: 'é', Ccedilla: 'Ç', dotlessi: 'ı', Gbreve: 'Ğ', Idotaccent: 'İ', scedilla: 'ş', Zcaron: 'Ž', Delta: 'Δ', omega: 'ω', AE: 'Æ', lslash: 'ł', Lslash: 'Ł', Euro: '€', fi: 'ﬁ', f_f_i: 'ffi', 'a.sc': 'a', 'zero.oldstyle': '0', uni00E9: 'é', uni00660069: 'fi', space: ' ', '.notdef': '', caron: 'ˇ', breve: '˘', foursuperior: '⁴', H17075: '►', circlecopyrt: '©', epsilon1: 'ϵ' };
  for (const [n, t] of Object.entries(names)) assert.equal(glyphText(n), t, n);
  // TeX has its big signs in several sizes, and the biggest brackets in pieces: read as other letters before ("∫" as "R", "√" as "p")
  for (const [n, t] of Object.entries({ integraldisplay: '∫', summationtext: '∑', radicalbigg: '√', parenleftBig: '(', bracketrightbigg: ']', bracelefttp: '{', braceleftmid: '', braceex: '', parenrightbt: '' })) assert.equal(glyphText(n), t, n);
  for (const n of ['g24', 'i255', '_d_28', 'SP010000', 'bigbig', 'constructor', 'toString', '__proto__', 'x_unknown', '', 'glyph']) assert.equal(glyphText(n), undefined, n);
});

test('pdf letters: the file\'s table for copying', async () => {
  const map = s => { let bad = 0; const m = readCMap({ fault: () => bad++ }, new Uint8Array(Buffer.from(s, 'latin1'))); return { ...m, bad, got: Object.fromEntries(m.text.one) }; };
  assert.deepEqual(map('2 beginbfchar <01> <0041> <02> <00660066> endbfchar 1 beginbfrange <10> <12> <0061> <20> <22> [<0031> <0032> <0033>] <30><31><D835DC00> endbfrange').got, { 1: 'A', 2: 'ff', 16: 'a', 17: 'b', 18: 'c', 32: '1', 33: '2', 34: '3', 48: '𝐀', 49: '𝐁' });
  const c = map('1 begincodespacerange <00> <80> <8140> <FEFE> endcodespacerange 1 begincidrange <8140> <8150> 700 endcidrange 1 begincidchar <41> 5 endcidchar'); assert.deepEqual([c.spaces, c.cids.get(0x8142), c.cids.get(0x41), c.cids.get(0x42)], [[[1, 0, 128], [2, 0x8140, 0xFEFE]], 702, 5, undefined]);
  await quick(9000, () => { const m = map('beginbfchar <01> <0041> endbfchar beginbfrange ' + '<00000000> <FFFFFFFF> <0041> '.repeat(6000) + 'endbfrange'); assert.deepEqual([m.text.get(1), m.text.get(2), m.bad], ['A', 'C', 1]); }); // any count can be a lie
  // a scan with recognized text: every page has a font of its own that names all codes, in one range or, as Acrobat does it, in 256
  const hex = n => n.toString(16).padStart(4, '0'), scans = ['<0000> <FFFF> <0000>', Array.from({ length: 256 }, (_, i) => '<' + hex(i * 256) + '> <' + hex(i * 256 + 255) + '> <' + hex(i * 256) + '>').join('\n')]; for (const s of scans) await quick(5000, async () => { const scan = '1 beginbfrange ' + s + ' endbfrange'; const n = 300, P = await openPdf(drawn(words([0x41, 0x11F], 72, 700, 12, 'F2'), { fonts: Object.fromEntries(Array.from({ length: n }, (_, i) => ['F' + (2 + i), wide('/ToUnicode 50 0 R', '/W[0 65535 500]')])), objects: { 50: { data: scan } } })), F = P.get(P.pages[0].res, 'Font'); for (let i = 2; i < n; i++) { const f = makeFont(P, P.get(F, 'F' + i)); assert.deepEqual([f.letter(0x41).t, f.letter(0x11F).t, f.letter(0x11F).w], ['A', 'ğ', 0.5]); } assert.equal(P.faults, 0); });
  await quick(1000, () => fontOf(wide('', '/W[9007199254740992 9007199254740992 500]'))); // one more is the same number
  const { t } = await fontOf(wide('/ToUnicode/Identity-H')); assert.deepEqual(t(0x41, 0x11F), ['A', 'ğ']); // only the name of a table: the codes are the characters
  const r = await fontOf(wide('/ToUnicode 50 0 R'), { 50: { data: '1 begincidrange <0000> <FFFF> 0 endcidrange' } }); assert.deepEqual(r.t(0x41), ['A']);
});

test('pdf letters: where the table and the font disagree, the font wins', async () => {
  // Word calls the letter f "é" in the French UN resolution, and leaves Arabic letters out as spaces
  const own = file([[3, 1, { ...arial, 0x62B: 200 }]]), copy = { ...Object.fromEntries(LETTERS.map(c => [c - 29, chr(c)])), 73: 'é', 200: ' ' };
  const word = { 50: about(51), 51: file([[3, 1, { ...arial, 0x62B: 200, 0xFBFE: 201, 0xFEF3: 201 }]]), 52: table({ ...copy, 201: 'ا' }, 2) }, w = await fontOf(wide('/ToUnicode 52 0 R', '/FontDescriptor 50 0 R'), word); assert.deepEqual(w.t(38, 73, 200, 36, 201), ['C', 'f', 'ث', 'A', 'ي']); // one shape for two letters: the Arabic one, not the Persian
  // $90 stored as $10, one byte a letter
  const lie = { 50: about(51), 51: own, 52: table({ ...same, 57: '1' }) }, one = await fontOf(plain('/Encoding/WinAnsiEncoding/ToUnicode 52 0 R/FontDescriptor 50 0 R'), lie); assert.deepEqual(one.t(36, 57, 48), ['$', '9', '0']);
  const few = await fontOf(plain('/Encoding/WinAnsiEncoding/ToUnicode 53 0 R/FontDescriptor 50 0 R'), { ...lie, 53: table({ 36: '$', 57: '1' }) }); assert.deepEqual(few.t(36, 57), ['$', '9']); // one letter that agrees is enough where there are only two
  const type1 = await fontOf(plain('/Encoding<</BaseEncoding/WinAnsiEncoding/Differences[1/nine/f_i]>>/ToUnicode 52 0 R', { kind: 'Type1' }), { 52: table({ ...same, 1: '1', 2: 'fi' }) }); assert.deepEqual(type1.t(1, 2, 65), ['9', 'fi', 'A']);
  // no font inside to ask: nobody can catch that one, copying gives the same
  const none = await fontOf(wide('/ToUnicode 52 0 R'), { 52: table({ 28: '1' }, 2) }); assert.deepEqual(none.t(28), ['1']);
  const fee = n => drawn(words('The fee is $' + n + '.', 72, 700, 12, 'F2'), { fonts: { F2: plain('/FirstChar 32/Widths[' + LETTERS.map(() => 500).join(' ') + ']/Encoding/WinAnsiEncoding/ToUnicode 52 0 R/FontDescriptor 50 0 R') }, objects: lie }); assert.equal((await said(fee(10))).t, 'The fee is $10.'); assert.equal((await said(fee(90))).t, 'The fee is $90.');
});

test('pdf letters: a font that makes its letters up is not believed', async () => {
  // Macs number the shapes of a font from 33 on and call them by those codes: 33 is not "!"
  const s = 'Some text', copy = Object.fromEntries(Array.from(s, (c, i) => [33 + i, c])), codes = Array.from(s, (_, i) => 33 + i);
  for (const kind of [[3, 1], [1, 0]]) { const { t } = await fontOf(plain('/Encoding/MacRomanEncoding/ToUnicode 52 0 R/FontDescriptor 50 0 R'), { 50: about(51), 51: file([[...kind, Object.fromEntries(codes.map((c, i) => [c, i + 1])), kind[0] === 1 ? 0 : 4]]), 52: table(copy) }); assert.equal(t(...codes).join(''), s); }
  // a font without a stated encoding is not evidence against the table either
  const { t } = await fontOf(plain('/ToUnicode 52 0 R', { kind: 'Type1', name: 'Odd' }), { 52: table({ ...same, 67: 'ó' }) }); assert.deepEqual(t(67, 65), ['ó', 'A']);
});

test('pdf letters: a letter the table calls a space does not vanish', async () => {
  // In the Arabic UN resolution eleven shapes that the font has no name for are "spaces". Its real space is another one.
  const copy = { ...Object.fromEntries(LETTERS.map(c => [c - 29, chr(c)])), 300: ' ', 301: 'ب' }, objects = { 50: about(51), 51: file([[3, 1, arial]]), 52: table(copy, 2) };
  const { t } = await fontOf(wide('/ToUnicode 52 0 R', '/FontDescriptor 50 0 R'), objects); assert.deepEqual(t(3, 300, 301, 36), [' ', undefined, 'ب', 'A']);
  const r = await said(drawn(words([36, 300, 37], 72, 700, 12, 'F2'), { fonts: { F2: wide('/ToUnicode 52 0 R', '/FontDescriptor 50 0 R') }, objects })); assert.equal(r.info.lost, 1); assert.notEqual(r.t, 'A B');
  // a font that makes its table up says nothing about spaces
  const odd = await fontOf(plain('/ToUnicode 52 0 R/FontDescriptor 50 0 R'), { 50: about(51, 'FontFile2', 4), 51: file([[1, 0, { 32: 9, 33: 1, 34: 2 }, 0]]), 52: table({ 33: 'S', 34: 'o', 35: ' ' }) }); assert.deepEqual(odd.t(33, 34, 35), ['S', 'o', ' ']);
});

test('pdf letters: a bracket, a hyphen that may vanish and a capital keep what the table says', async () => {
  const own = file([[3, 1, arial]]), copy = { ...Object.fromEntries(LETTERS.map(c => [c - 29, chr(c)])), 11: ')', 12: '(', 16: '\u00AD', 36: 'a' };
  const { t } = await fontOf(wide('/ToUnicode 52 0 R', '/FontDescriptor 50 0 R'), { 50: about(51), 51: own, 52: table(copy, 2) }); assert.deepEqual(t(11, 12, 16, 36), [')', '(', '\u00AD', 'a']);
  const joined = await fontOf(wide('/ToUnicode 52 0 R'), { 52: table({ 1: 'ﬁ', 2: 'ﻳ', 3: '\u00A0', 4: '\u2003', 5: 'é' }, 2) }); assert.deepEqual(joined.t(1, 2, 3, 4, 5), ['fi', 'ي', ' ', ' ', 'é']); // forms that only matter to printers
});

test('pdf letters: the tables inside a font, in all their forms', async () => {
  for (const form of [4, 6, 12]) { const { t } = await fontOf(wide('', '/FontDescriptor 50 0 R'), { 50: about(51), 51: file([[3, form === 12 ? 10 : 1, { 65: 7, 66: 9 }, form]]) }); assert.deepEqual(t(7, 9, 8), ['A', 'B', undefined], 'form ' + form); }
  const map = Buffer.alloc(8); map.writeUInt16BE(7, 2); const { t } = await fontOf(wide('', '/CIDToGIDMap 52 0 R/FontDescriptor 50 0 R'), { 50: about(51), 51: file([[3, 1, { 65: 7 }]]), 52: { data: map.toString('latin1') } }); assert.deepEqual(t(1, 2), ['A', undefined]); // the shapes are renumbered
  const lost = await fontOf(wide('', '/CIDToGIDMap 52 0 R/FontDescriptor 50 0 R'), { 50: about(51), 51: file([[3, 1, { 65: 7 }]]), 52: { dict: '/Filter/LZWDecode', data: 'xyz' } }); assert.deepEqual(lost.t(7), [undefined]); // and nobody can tell how
  // signs that a bare code picks, and a Mac's codes where the file states none
  const mac = await fontOf(plain('/FontDescriptor 50 0 R'), { 50: about(51, 'FontFile2', 4), 51: file([[1, 0, { 65: 1, 142: 2 }, 0], [3, 0, { 0xF041: 1, 0xF08E: 2 }]]) }); assert.deepEqual(mac.t(65, 142), ['A', 'é']);
  const odd = await fontOf(plain('/Encoding<</BaseEncoding/WinAnsiEncoding/Differences[66/g0024]>>/FontDescriptor 50 0 R'), { 50: about(51, 'FontFile2', 4), 51: file([[1, 0, { 65: 1, 66: 2 }, 0]]) }); assert.deepEqual(odd.t(65, 66), ['A', undefined]); // a Mac's code is no evidence for a shape with a name of its own
  await quick(9000, async () => { const b = Buffer.from(ttf([[3, 10, { 65: 7 }, 12]]), 'latin1'); b.writeUInt32BE(0, b.length - 12); b.writeUInt32BE(0xFFFFFFFF, b.length - 8); const r = await fontOf(wide('', '/FontDescriptor 50 0 R'), { 50: about(51), 51: { data: b.toString('latin1') } }); assert.deepEqual(r.t(72), ['A']); });
  await quick(9000, async () => { const many = ttf([[3, 10, Object.fromEntries(Array.from({ length: 200 }, (_, i) => [65 + i, 7])), 12]]), b = Buffer.from(many, 'latin1'); for (let i = b.length - 12; i > 60; i -= 12) { b.writeUInt32BE(0, i); b.writeUInt32BE(0x10FFFF, i + 4); } const r = await fontOf(wide('', '/FontDescriptor 50 0 R'), { 50: about(51), 51: { data: b.toString('latin1') } }); r.t(72); assert.equal(r.faults, 1); });
  const cut = await fontOf(wide('/ToUnicode 52 0 R', '/FontDescriptor 50 0 R'), { 50: about(51), 51: { data: ttf([[3, 1, arial]]).slice(0, 60) }, 52: table({ 1: 'A' }, 2) }); assert.deepEqual(cut.t(1), ['A']); // a damaged font only costs its evidence
});

test('pdf letters: what nobody can read is never made up, and never looks the same', async () => {
  const odd = wide('', '', 'CIDFontType0'), show = async codes => said(drawn(words(codes, 72, 700, 12, 'F2'), { fonts: { F2: odd } })), a = await show([0x41, 0x42]), b = await show([0x43, 0x44]), c = await show([0x1041, 0x1042]);
  assert.equal(new Set([a.t, b.t, c.t]).size, 3); assert.match(a.t, /^[\u{F0000}-\u{FFFFD}]{2}$/u); assert.equal(a.info.lost, 2); assert.equal(a.info.shown, 2);
  const { t, f } = await fontOf(plain('/Encoding<</Differences[8/i255/_d_28/g24]>>', { kind: 'Type3', name: 'X' })); assert.deepEqual(t(8, 9, 10, 57), [undefined, undefined, undefined, '']); assert.equal(f.letter(8).guess, false); // was read as "ÿ". Code 57 has no name and no shape: nothing is drawn.
  assert.deepEqual((await fontOf(wide('/Encoding/UniJIS-UTF32-H'))).t(0x41), [undefined]); // a table Diffy doesn't have
});

test('pdf letters: a guess says that it is one', async () => {
  const guess = async (dict, code, o) => { const { f } = await fontOf(dict, o), l = f.letter(code); return [l.t, l.guess]; };
  assert.deepEqual(await guess(plain('/Encoding<</Differences[65/a65/a66 49/a49]>>', { kind: 'Type3', name: 'X' }), 66), ['B', true]); assert.deepEqual(await guess(plain('/Encoding<</Differences[36/C24 65/C41]>>', { kind: 'Type3', name: 'X' }), 65), ['A', true]); // names that repeat the code
  assert.deepEqual(await guess(plain('/Encoding<</Differences[65/a65/a1]>>', { kind: 'Type3', name: 'X' }), 66), [undefined, false]); // and names that only seem to
  assert.deepEqual(await guess(plain('/FontDescriptor 50 0 R', { kind: 'Type1', name: 'ABCDEF+CMMI10' }), 58, { 50: about(51, 'FontFile3', 4), 51: { dict: '/Subtype/Type1C', data: '\x01\x00\x04\x01' } }), [':', true]); // a compact font with codes of its own
  assert.deepEqual(await guess(plain('/FontDescriptor 50 0 R', { kind: 'Type1', name: 'ABCDEF+Garamond' }), 65, { 50: about(51, 'FontFile3', 32), 51: { dict: '/Subtype/Type1C', data: '\x01\x00\x04\x01' } }), ['A', true]); assert.deepEqual(await guess(plain('/Encoding/MacExpertEncoding', { kind: 'Type1', name: 'Expert' }), 72), ['H', true]); // also where it isn't said to hold signs, and a table that Diffy doesn't have
  assert.deepEqual(await guess(plain('/Encoding/WinAnsiEncoding', { kind: 'Type1' }), 65), ['A', false]); assert.deepEqual(await guess(plain('', { kind: 'Type1', name: 'Helvetica' }), 65), ['A', false]);
});

test('pdf letters: a Type 1 font names its own codes', async () => {
  const own = { data: '%!PS-AdobeFont-1.0\n/Encoding 256 array\ndup 1 /summation put\ndup 65 /alpha put\ndup 999 /beta put\nreadonly def\ncurrentfile eexec dup 66 /gamma put' }, { t } = await fontOf(plain('/FontDescriptor 50 0 R', { kind: 'Type1', name: 'ABCDEF+CMSY10' }), { 50: about(51, 'FontFile', 4), 51: own }); assert.deepEqual(t(1, 65, 66), ['∑', 'α', undefined]);
  const both = await fontOf(plain('/Encoding<</Differences[65/A]>>/FontDescriptor 50 0 R', { kind: 'Type1' }), { 50: about(51, 'FontFile', 4), 51: own }); assert.deepEqual(both.t(1, 65), ['∑', 'A']);
});

test('pdf letters: signs, as the Word reader has them', async () => {
  const sign = async (name, code, more = '', o) => (await fontOf(plain(more, { name }), o)).t(code)[0];
  assert.equal(await sign('Wingdings-Regular', 0xFE), '☑'); assert.equal(await sign('ABCDEF+Wingdings', 0x6F, '/Encoding/WinAnsiEncoding'), '☐'); assert.equal(await sign('Wingdings2', 0x52), '☑'); assert.equal(await sign('Wingdings', 0x41), '\uF041'); assert.equal(await sign('Webdings', 0x61), '\uF061'); assert.equal(await sign('SymbolMT', 0x61), 'α'); assert.equal(await sign('ZapfDingbats', 0x34), '✔');
  assert.equal(await sign('Wingdings', 0xFE, '/ToUnicode 52 0 R', { 52: table({ 0xFE: 'þ' }) }), '☑'); assert.equal(await sign('Wingdings', 0xFE, '/ToUnicode 52 0 R', { 52: table({ 0xFE: '\uF0FE' }) }), '☑'); assert.equal(await sign('Wingdings', 0x76, '/ToUnicode 52 0 R', { 52: table({ 0x76: '❖' }) }), '❖');
});

test('pdf letters: East Asian encodings the browser knows', async () => {
  const read = async (enc, bytes) => { const { f } = await fontOf(wide('/Encoding/' + enc, '/DW 1000')), codes = f.codes(Buffer.from(bytes).toString('latin1')); return [codes.length, codes.map(c => f.letter(c).t).join(''), codes.map(c => f.letter(c).w)]; };
  assert.deepEqual(await read('90ms-RKSJ-H', [0x41, 0x93, 0xFA, 0x96, 0x7B, 0xB1]), [4, 'A日本ｱ', [0.5, 1, 1, 0.5]]); assert.deepEqual((await read('GBK-EUC-H', [0xD6, 0xD0, 0x31, 0xCE, 0xC4])).slice(0, 2), [3, '中1文']); assert.deepEqual((await read('ETen-B5-H', [0xA4, 0xA4])).slice(0, 2), [1, '中']); assert.deepEqual((await read('KSCms-UHC-H', [0xC7, 0xD1])).slice(0, 2), [1, '한']);
  assert.deepEqual((await read('UniGB-UCS2-H', [0x4E, 0x2D, 0, 0x41])).slice(0, 2), [2, '中A']); assert.deepEqual((await read('UniJIS-UTF16-H', [0xD8, 0x42, 0xDF, 0xB7])).slice(0, 2), [2, '𠮷']); // one character in two halves
});

test('pdf letters: widths, stated and unstated', async () => {
  const w = async (dict, ...codes) => { const { f } = await fontOf(dict); return codes.map(c => f.letter(c).w); };
  assert.deepEqual(await w(wide('', '/W[3[250 300]10 12 700 20 99999999999 640]'), 3, 4, 5, 10, 12, 13, 21), [0.25, 0.3, 0.5, 0.7, 0.7, 0.5, 0.64]); assert.deepEqual(await w(plain('/FirstChar 65/Widths[600 0 720]'), 65, 66, 67, 68), [0.6, 0, 0.72, 0]);
  assert.deepEqual(await w(plain('/Encoding/WinAnsiEncoding', { kind: 'Type1', name: 'Helvetica' }), 32, 105, 87), [0.278, 0.222, 0.944]); assert.deepEqual(await w(plain('/Encoding/WinAnsiEncoding', { kind: 'Type1', name: 'Times-Roman' }), 32, 87), [0.25, 0.944]); assert.deepEqual(await w(plain('', { kind: 'Type1', name: 'Courier' }), 65), [0.6]); assert.deepEqual(await w(plain('/FirstChar 65/Widths[60]/FontMatrix[0.01 0 0 0.01 0 0]', { kind: 'Type3', name: 'X' }), 65), [0.6]);
  await quick(9000, () => w(wide('', '/W[' + '0 99999999999 500 '.repeat(20000) + ']'), 1)); await quick(9000, () => w(plain('/Encoding<</Differences[99999999999/A 4294967290/A 1/B]>>'), 1));
});

test('pdf letters: a font with parts missing costs only its own letters', async () => {
  // a two-byte font stays one, whatever is wrong with the rest of it
  const lzw = { dict: '/Filter/LZWDecode', data: 'xyz' }, copy = table({ 0x4142: 'x' }, 2); for (const inner of ['/W 5', '/W[(a)[5]]', '/CIDToGIDMap 50 0 R', '/FontDescriptor 51 0 R']) { const r = await fontOf(wide('/ToUnicode 52 0 R', inner), { 50: lzw, 51: about(50), 52: copy }); assert.deepEqual(r.t(...r.f.codes('AB')), ['x'], inner); }
  const packed = await fontOf(plain('/ToUnicode 52 0 R/Encoding/WinAnsiEncoding/FontDescriptor 51 0 R'), { 50: lzw, 51: about(50), 52: table({ 65: 'B' }) }); assert.deepEqual(packed.t(65), ['B']); assert.equal(packed.faults, 1); // the font could not be asked
  const compact = await fontOf(plain('/ToUnicode 52 0 R/Encoding/WinAnsiEncoding/FontDescriptor 51 0 R'), { 50: { dict: '/Subtype/Type1C', data: '\x01\x00\x04\x01\xFF\xFF' }, 51: about(50, 'FontFile3'), 52: table({ 65: 'A', 66: 'C' }) }); assert.deepEqual(compact.t(65, 66), ['A', 'B']); assert.equal(compact.faults, 0);
  for (const dict of ['<<>>', '<</Subtype/Type0>>', '<</Subtype/Type0/DescendantFonts 5>>', '<</Subtype/TrueType/FontDescriptor 77 0 R/Widths 5/Encoding 5>>', '<</Subtype/Type1/Encoding<</Differences 5>>>>', wide('/ToUnicode 50 0 R'), plain('/ToUnicode 50 0 R/Encoding/WinAnsiEncoding')]) { const r = await fontOf(dict, { 50: { dict: '/Filter/LZWDecode', data: 'xyz' } }); assert.equal(typeof r.f.codes('AB').length, 'number'); r.f.letter(65); if (/ToUnicode/.test(dict)) assert.ok(r.faults > 0, 'a table packed in a way Diffy doesn\'t know is said'); }
});

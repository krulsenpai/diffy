// Tests of the PDF reader's first layer, the file: its objects, unpacking, locks and repair. No dependencies and no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createCipheriv, randomBytes } from 'node:crypto';
import { deflateSync, deflateRawSync, constants as Z } from 'node:zlib';
import { source, fileSource, openPdf, Lexer, Ref, Op, inflate, ascii85, unpredict, md5, rc4, aes, quick } from './pdf.mjs';
import { pdf, pagesOf, lock, flate, rc4 as rc4Of } from './pdf-make.mjs';
const bytes = s => new Uint8Array(Buffer.from(s, 'latin1')), string = b => Buffer.from(b).toString('latin1');
const TWO = ['The fee is 10.', 'The end.'];
// What the pages draw, one string per page, and how much could not be read.
const read = async b => { const P = await openPdf(b), said = P.pages.map(p => string(P.contents(p)).trim().replace(/^BT \/F1 12 Tf 72 700 Td \((.*)\) Tj ET$/s, '$1')); return { said, faults: P.faults, rebuilt: P.rebuilt, P }; };
const same = async (b, said, missing = false) => { const r = await read(b); assert.deepEqual(r.said, said); assert.equal(r.faults > 0, missing, r.faults + ' faults'); return r; };
const parse = s => { const lx = new Lexer(bytes(s)), out = []; for (let x; (x = lx.next()) !== undefined;) out.push(x); return out; };

test('pdf: numbers, names, strings, lists and dictionaries', () => {
  assert.deepEqual(parse('12 -7 +3 .5 -.25 4. 1.2.3 --5 5-3 4.8E-4 2e3 0012'), [12, -7, 3, 0.5, -0.25, 4, 1.2, -5, 53, 4.8 * 10 ** -4, 2000, 12]);
  assert.deepEqual(parse('/Name /A#20B/C true false null % a note\n/D'), ['Name', 'A B', 'C', true, false, null, 'D']);
  assert.deepEqual(parse('(a(b)c) (\\(\\)\\\\) (\\101\\7x) (one\\\ntwo) (a\r\nb) (\\n\\q) <48 65 6C6> ()').map(x => x.s), ['a(b)c', '()\\', 'A\x07x', 'onetwo', 'a\nb', '\nq', 'Hel`', '']);
  const [d, l, ref, op] = parse('<</A 1/B[2 0 R(x)]/C<</D/E>>>> [1[2]] 12 0 R BT');
  assert.equal(d.get('A'), 1); assert.ok(d.get('B')[0] instanceof Ref); assert.equal(d.get('B')[1].s, 'x'); assert.equal(d.get('C').get('D'), 'E');
  assert.deepEqual(l, [1, [2]]); assert.equal(ref.n, 12); assert.ok(op instanceof Op && op.t === 'BT');
  const lx = new Lexer(bytes('1 0 R')); lx.refs = false; assert.deepEqual([lx.next(), lx.next()], [1, 0]); // in a page's drawing commands nothing is a reference
  assert.deepEqual(parse('4 5 6 0 Rest 1 0 obj').slice(0, 4), [4, 5, 6, 0]);
  assert.deepEqual(parse('<</A 1 endobj')[0].get('A'), 1); // never closed
  assert.equal(parse('5E99999')[0], 0); // no number that would spoil the sums made with it
});

test('pdf: unpacks what zlib packs, whatever way it was packed', () => {
  const text = 'The parties agree that the fee is 10. '.repeat(900), noise = randomBytes(90000), some = Buffer.from(Array.from({ length: 70000 }, (_, i) => i * i >> 7 & 31));
  for (const data of [Buffer.alloc(0), Buffer.from('a'), Buffer.from(text), noise, some, Buffer.concat([some, noise, Buffer.from(text)]), Buffer.alloc(300000)]) for (const level of [0, 1, 6, 9]) for (const strategy of [Z.Z_DEFAULT_STRATEGY, Z.Z_FIXED, Z.Z_HUFFMAN_ONLY, Z.Z_RLE]) {
    // Without its header and checksum it can still be read, but nobody can tell whether it is whole.
    for (const pack of [deflateSync, deflateRawSync]) { let bad = 0; assert.equal(Buffer.compare(Buffer.from(inflate(new Uint8Array(pack(data, { level, strategy })), () => bad++)), data), 0); assert.equal(bad, pack === deflateSync ? 0 : 1); }
  }
});

test('pdf: a damaged stream gives what comes before the damage, and says so', () => {
  const text = Array.from({ length: 900 }, (_, i) => 'Clause ' + i + ' costs ' + i * 7 + '.').join(' '), whole = new Uint8Array(deflateSync(text));
  for (const level of [0, 9]) for (const part of [0.01, 0.2, 0.5, 0.9, 0.99]) {
    const b = new Uint8Array(deflateSync(text, { level })); let bad = 0; const got = string(inflate(b.subarray(0, b.length * part), () => bad++));
    assert.equal(bad, 1); assert.ok(text.startsWith(got), 'nothing made up at ' + part); assert.ok(got.length > text.length * (part - 0.2) - 200, got.length + ' at ' + part);
  }
  for (let i = 0; i < 400; i++) { const b = whole.slice(); b[2 + i * 7 % (b.length - 2)] ^= 1 << i % 8; let bad = 0; inflate(b, () => bad++); assert.equal(bad, 1, 'one bit changed at ' + i); }
  for (const cut of [1, 4]) { let bad = 0; assert.equal(string(inflate(whole.subarray(0, -cut), () => bad++)), text); assert.equal(bad, 1); } // only the checksum is cut off
  let bad = 0; inflate(new Uint8Array(0), () => bad++); assert.equal(bad, 1);
});

test('pdf: the other ways to pack a stream', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 9, 400]) {
    const b = randomBytes(n); if (n > 8) b.fill(0, 4, 8); let s = '';
    for (let i = 0; i < n; i += 4) { const part = b.subarray(i, i + 4); let v = Buffer.concat([part, Buffer.alloc(4 - part.length)]).readUInt32BE(), five = ''; if (!v && part.length === 4) { s += 'z'; continue; } for (let k = 0; k < 5; k++) { five = String.fromCharCode(33 + v % 85) + five; v = Math.floor(v / 85); } s += five.slice(0, part.length + 1); }
    for (const t of [s, s + '~>', '<~' + s + '~>', s.replace(/(.{7})/g, '$1\n') + '~>']) assert.deepEqual(Buffer.from(ascii85(bytes(t))), b);
  }
  assert.equal(string(ascii85(bytes('<+oue+DGm>'))).slice(0, 4), string(ascii85(bytes('<+oue')))); // "<" can also be data
  // rows stored as differences, each row in another way
  const row = 6, step = 2, rows = Array.from({ length: 11 }, () => randomBytes(row)), diff = (kind, r, i) => { const x = rows[r][i], a = i < step ? 0 : rows[r][i - step], u = r ? rows[r - 1][i] : 0, c = r && i >= step ? rows[r - 1][i - step] : 0, q = a + u - c, d = [a, u, c].map(v => Math.abs(q - v)), near = d[0] <= d[1] && d[0] <= d[2] ? a : d[1] <= d[2] ? u : c; return x - [0, a, u, a + u >> 1, near][kind] & 255; };
  const packed = Buffer.concat(rows.map((_, r) => Buffer.of(r % 5, ...Array.from({ length: row }, (_, i) => diff(r % 5, r, i))))), get = d => k => d[k], P = { Predictor: 15, Colors: 2, Columns: 3 };
  assert.deepEqual(Buffer.from(unpredict(new Uint8Array(packed), get(P))), Buffer.concat(rows)); assert.deepEqual(Buffer.from(unpredict(new Uint8Array(packed.subarray(0, 18)), get(P))), Buffer.concat(rows).subarray(0, 15)); // the last row not whole
  assert.throws(() => unpredict(new Uint8Array(9), get({ Predictor: 2, Columns: 3 }))); assert.equal(unpredict(new Uint8Array(9), get({ Predictor: 12, Columns: 2 ** 40 })).length, 8);
});

test('pdf: md5, rc4 and aes agree with other programs', () => {
  for (const n of [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 1000]) { const b = randomBytes(n), k = randomBytes(1 + n % 16); assert.equal(Buffer.from(md5(b)).toString('hex'), createHash('md5').update(b).digest('hex')); assert.deepEqual(Buffer.from(rc4(k, b)), rc4Of(k, b)); }
  assert.equal(Buffer.from(rc4(bytes('Key'), bytes('Plaintext'))).toString('hex'), 'bbf316e8d940af0ad3'); // the published example
  // the numbers md5 is made of are worked out from sines: none may lie so near a whole number that a browser could round it the other way
  for (let i = 1; i <= 64; i++) { const x = Math.abs(Math.sin(i)) * 2 ** 32 % 1; assert.ok(x > 1e-4 && x < 1 - 1e-4, i + ': ' + x); }
  for (const size of [16, 32]) for (const n of [0, 1, 15, 16, 17, 333]) {
    const key = randomBytes(size), iv = randomBytes(16), b = randomBytes(n), c = createCipheriv('aes-' + size * 8 + '-cbc', key, iv), e = Buffer.concat([iv, c.update(b), c.final()]); assert.deepEqual(Buffer.from(aes(key, new Uint8Array(e))), b);
    const raw = randomBytes(n & ~15), r = createCipheriv('aes-' + size * 8 + '-cbc', key, iv); r.setAutoPadding(false); assert.deepEqual(Buffer.from(aes(key, new Uint8Array(Buffer.concat([r.update(raw), r.final()])), iv)), raw);
  }
  assert.equal(aes(randomBytes(16), new Uint8Array(5)).length, 0);
});

test('pdf: the same pages from every kind of table', async () => {
  const objects = pagesOf(TWO), inside = [1, 2, 3, 4, 6];
  for (const o of [{}, { table: 'new' }, { table: 'new', inside }, { table: 'both', inside }, { before: 'HTTP/1.1 200 OK\r\n\r\n' }, { before: '\xEF\xBB\xBF', table: 'new', inside }]) { const r = await same(pdf(objects, o), TWO); assert.equal(r.rebuilt, false, JSON.stringify(o)); assert.equal(r.P.get(r.P.root, 'Note').s, 'top of the file'); }
});

test('pdf: what was saved last counts, and what was deleted stays deleted', async () => {
  const first = pagesOf(TWO), more = pagesOf(['The fee is 12.', 'The end.']), updates = [{ objects: { 5: more[5], 8: '(new)' } }, { objects: { 9: '(newer)' }, free: [8] }];
  for (const o of [{}, { table: 'new' }]) { const { P } = await same(pdf(first, { ...o, updates }), ['The fee is 12.', 'The end.']); assert.equal(P.R(new Ref(8)), null); assert.equal(P.R(new Ref(9)).s, 'newer'); assert.equal(P.R(new Ref(77)), null); }
  // an object moved into a stream by the last save, and one taken out of it
  await same(pdf(first, { table: 'new', inside: [1, 2, 4], updates: [{ objects: { 2: first[2].replace('6 0 R', '4 0 R'), 1: first[1] }, inside: [2] }] }), ['The fee is 10.', 'The fee is 10.']);
});

test('pdf: finds its objects again when the table is wrong or gone', async () => {
  const objects = pagesOf(TWO), inside = [1, 2, 3, 4, 6], text = o => string(pdf(objects, o)), again = async (s, said = TWO) => { const r = await same(bytes(s), said); assert.equal(r.rebuilt, true); };
  for (const o of [{}, { table: 'new', inside }, { table: 'both', inside }]) { const s = text(o); await again(s.replace(/startxref\n\d+(?![\s\S]*startxref)/, 'startxref\n7')); await again(s.replace(/startxref/g, 'startxxxx')); await again(s.replace('%PDF-1.7\n', '%PDF-1.7\n\n\n')); }
  await again(text({}).replace(/0000000(\d\d\d) 00000 n/, '0000000999 00000 n')); // one wrong line
  await again(text({}).replace('xref\n0 1\n', 'xref\n1 1\n').replace(/\n(\d) 1\n/g, (m, d) => '\n' + (+d + 1) + ' 1\n')); // every number one too high
  await again(text({ table: 'none' })); await again(text({}).replace(/endobj\n/g, '')); await again(text({ table: 'none', updates: [{ objects: { 5: pagesOf(['The fee is 12.'])[5] } }] }), ['The fee is 12.', 'The end.']);
  // no trailer to name the first object, and that object inside a stream
  await again(text({ table: 'none', inside }));
});

test('pdf: a stream is found whole, whatever its stated length', async () => {
  const objects = pagesOf(TWO), of = d => ({ ...objects, 5: { ...objects[5], ...d } });
  for (const dict of ['/Length 5', '/Length 99999', '/Length 77 0 R', '/Length(x)', '/Length -4', '/Length 8 0 R']) await same(pdf({ ...of({ dict: '/Filter/FlateDecode' + dict }), 8: String(objects[5].data.length) }), TWO);
  await same(pdf(of({ dict: '/Filter[/ASCIIHexDecode/FlateDecode]/DecodeParms[null null]', data: Buffer.from(objects[5].data, 'latin1').toString('hex') + '>' })), TWO);
  for (const [a, b] of [['stream\n', 'stream \r\n'], ['stream\n', 'stream\r'], ['\nendstream', 'endstream'], ['\nendstream', '']]) await same(bytes(string(pdf(objects, { table: 'none' })).replaceAll(a, b)), TWO);
});

test('pdf: a search steps over a PDF inside the PDF', async () => {
  const other = string(pdf(pagesOf(['Not this text.', 'Nor this.', 'Nor this.']))), objects = { ...pagesOf(TWO), 9: { dict: '/Type/EmbeddedFile', data: other } };
  const r = await same(bytes(string(pdf(objects, { table: 'none' }))), TWO); assert.equal(r.rebuilt, true);
});

test('pdf: opens every kind of lock that asks for no password', async () => {
  const kinds = [{ V: 1, R: 2 }, { V: 2, R: 3, bits: 128 }, { V: 2, R: 3, bits: 64 }, { V: 1, R: 3 }, { V: 4, R: 4, bits: 128, cfm: 'V2' }, { V: 4, R: 4, bits: 128, cfm: 'AESV2' }, { V: 4, R: 4, bits: 40, cfm: 'V2' }, { V: 4, R: 4, bits: 128, cfm: 'AESV2', meta: false }, { V: 5, R: 5, bits: 256, cfm: 'AESV3' }, { V: 5, R: 6, bits: 256, cfm: 'AESV3' }];
  for (const k of kinds) for (const o of [{}, { table: 'new', inside: [1, 2, 3, 4, 6] }]) {
    const b = pdf(pagesOf(TWO), { ...o, lock: lock(k) }), { P } = await same(b, TWO); assert.equal(P.get(P.root, 'Note').s, 'top of the file', JSON.stringify(k));
    const r = await same(bytes(string(b).replace(/startxref/g, 'startxxxx')), TWO); assert.equal(r.rebuilt, true); // damaged as well
    if (o.table) await same(bytes(string(b).slice(0, string(b).lastIndexOf('/Type/XRef')).replace(/\d+ 0 obj\s*<<$/, '') + 'trailer<</Encrypt 99 0 R/ID[<' + /\/ID\[<(\w+)>/.exec(string(b))[1] + '>]>>'), TWO); // the table cut off
  }
  await same(pdf(pagesOf(TWO), { lock: lock({ V: 2, R: 3, bits: 128, said: 16 }) }), TWO); await same(pdf(pagesOf(TWO), { lock: lock({ V: 2, R: 3, bits: 128, said: null }) }), TWO); // a wrong length stated, or none
  for (const half of [{ words: false }, { streams: false }]) await same(pdf(pagesOf(TWO), { lock: lock({ V: 4, R: 4, bits: 128, cfm: 'AESV2', ...half }) }), TWO);
  // only the attachments are locked, by a password nobody asks for here
  await same(pdf(pagesOf(TWO), { lock: lock({ V: 4, R: 4, bits: 128, cfm: 'AESV2', words: false, streams: false, user: 'secret', more: '/EFF/StdCF' }) }), TWO);
});

test('pdf: says "locked" when a password or a certificate is needed', async () => {
  const kinds = [{ V: 1, R: 2 }, { V: 2, R: 3, bits: 128 }, { V: 4, R: 4, bits: 128, cfm: 'AESV2' }, { V: 5, R: 5, bits: 256, cfm: 'AESV3' }, { V: 5, R: 6, bits: 256, cfm: 'AESV3' }];
  for (const k of kinds) for (const more of [{ user: 'secret' }, { filter: 'Adobe.PubSec' }]) { const b = pdf(pagesOf(TWO), { lock: lock({ ...k, ...more }) }); await assert.rejects(openPdf(b), /^Error: locked$/); await assert.rejects(openPdf(bytes(string(b).replace(/startxref/g, 'startxxxx'))), /^Error: locked$/); }
  await assert.rejects(openPdf(bytes(string(pdf(pagesOf(TWO), { lock: lock({ V: 2, R: 3, bits: 128 }) })).replace(/\/U <\w+>/, '/U 5'))), /^Error: locked$/); // a lock with a part missing
});

test('pdf: a page that cannot be read is never dropped in silence', async () => {
  const objects = pagesOf(['One.', 'Two.', 'Three.']), without = n => { const o = { ...objects }; delete o[n]; return o; };
  await same(pdf(without(6)), ['One.', 'Three.'], true); // a page the tree names but the file doesn't have
  await same(pdf(without(7)), ['One.', '', 'Three.'], true); // the page is there, what it draws isn't
  await same(pdf({ ...objects, 6: '<</Type/Pages/Kids 77 0 R>>' }), ['One.', 'Three.'], true); // a branch of the tree that leads nowhere
  await same(pdf({ ...objects, 7: { dict: '/Filter/LZWDecode', data: 'xyz' } }), ['One.', '', 'Three.'], true);
  await same(pdf({ ...objects, 7: '<</Length 9>>' }), ['One.', '', 'Three.'], true); // a dictionary where the drawing commands should be
  { const s = string(pdf({ ...objects, 7: { data: 'BT /F1 12 Tf 72 700 Td (Cut off he' } }, { table: 'none' })), r = await read(bytes(s.slice(0, s.indexOf('Cut off he') + 10))); assert.match(r.said[1], /Cut off he$/); assert.ok(r.faults > 0); } // not packed, and the file ends in the middle
  { const r = await read(pdf({ ...objects, 7: { dict: '/Filter/FlateDecode', data: objects[7].data.slice(0, 20) } })); assert.equal(r.said.length, 3); assert.ok(r.faults > 0); }
  { const s = string(pdf(objects)), r = await read(bytes(s.slice(0, s.indexOf('\n8 0 obj')))); assert.deepEqual(r.said, ['One.', 'Two.']); assert.ok(r.faults > 0); } // half a download
  { const s = string(pdf(objects)).replace('/Type/Catalog', '/Type/Cat').replace('/Type/Pages', '/Type/Pag').replace(/\/Kids/, '/Kid'), r = await read(bytes(s)); assert.deepEqual(r.said, ['One.', 'Two.', 'Three.']); assert.ok(r.faults > 0); } // no way in from the top
  for (const [a, b] of [['/Contents 7 0 R>>', '/Conte'], ['/Contents 7 0 R>>', '/Contents>>'], ['/Contents 7 0 R>>', '>>'], ['/Type/Page/Parent 2 0 R/Contents 7 0 R', '']]) { const s = string(pdf(objects)); assert.ok(s.includes(a)); const r = await read(bytes(s.replace(a, b))); assert.equal(r.faults > 0, b !== '>>', a + ' -> ' + b); } // an entry damaged or gone; a page may be empty, so only the third is no fault
  await same(pdf({ ...objects, 2: objects[2].replace('6 0 R', '     ') }), ['One.', 'Three.'], true); // a page gone from the tree, which still counts three
  await assert.rejects(openPdf(bytes('%PDF-1.7\nnothing here')), /^Error: damaged$/); await assert.rejects(openPdf(new Uint8Array(0)), /^Error: damaged$/);
});

test('pdf: pages take what they lack from above, in order', async () => {
  const objects = { 1: '<</Type/Catalog/Pages 2 0 R>>', 2: '<</Type/Pages/Kids[3 0 R 8 0 R 5 0 R]/Count 5/MediaBox[0 0 10 10]/CropBox[1 1 9 9]/Resources<</A 1>>>>', 3: '<</Type/Pages/Kids[4 0 R 4 0 R 6 0 R]/Resources<</B 2>>>>', 4: '<</Type/Page/MediaBox[0 0 20 20]>>', 5: '<</Type/Page/Resources<</C 3>>/CropBox[2 2 3 3]>>', 6: '<</Type/Pages/Kids[7 0 R]>>', 7: '<</Contents[]>>', 8: '<</Type/Page/Kids[4 0 R]>>' };
  const P = await openPdf(pdf(objects)); assert.equal(P.faults, 0);
  assert.deepEqual(P.pages.map(p => [[...p.res.keys()].join(), p.box[0]]), [['B', 1], ['B', 1], ['B', 1], ['A', 1], ['C', 2]]); // a page listed twice comes twice
  for (const loop of ['2 0 R', '3 0 R']) { const L = await openPdf(pdf({ ...objects, 6: '<</Type/Pages/Kids[7 0 R ' + loop + ']>>' })); assert.equal(L.pages.length, 5); assert.ok(L.faults > 0); }
});

test('pdf: no number in a file can make it hang', async () => {
  const objects = pagesOf(TWO), s = string(pdf(objects)), end = '\ntrailer<</Root 1 0 R>>';
  await quick(1500, async () => { for (const deep of ['['.repeat(200000), '<</A'.repeat(200000), '(' + '('.repeat(200000)]) await same(bytes(s.replace('%%EOF', '') + '9 0 obj\n' + deep + '\nendobj' + end), TWO).catch(e => { if (!/faults/.test(e.message)) throw e; }); });
  await quick(1500, () => same(bytes(s.replace('xref\n0 1', 'xref\n0 99999999999')), TWO));
  await quick(1500, () => read(pdf({ ...objects, 5: { dict: '/Filter/FlateDecode/DecodeParms<</Predictor 12/Columns 99999999999/Colors 9999>>', data: objects[5].data } })));
  await quick(1500, async () => { const chain = Object.fromEntries(Array.from({ length: 30000 }, (_, i) => [100 + i, '<</Type/Pages/Kids[' + (101 + i) + ' 0 R]>>'])); await assert.rejects(openPdf(pdf({ ...chain, 1: '<</Type/Catalog/Pages 100 0 R>>' })), /^Error: damaged$/); });
  const wide = string(pdf(objects, { table: 'new', inside: [1, 2, 3, 4, 6] }));
  for (const [a, b] of [[/\/N \d+/, '/N 99999999999'], [/\/First \d+/, '/First 99999999999'], [/\/Index\[0 1/, '/Index[0 99999999999'], [/\/W\[1 4 2\]/, '/W[0 0 0]'], [/\/W\[1 4 2\]/, '/W[99999999999 4 2]'], [/\/Size \d+/, '/Size -1']]) await quick(3000, () => read(bytes(wide.replace(a, b))).catch(e => assert.match(e.message, /^damaged$/)));
  await quick(4000, async () => { const r = await read(pdf({ ...objects, 5: { dict: '/Filter/FlateDecode', data: flate(Buffer.alloc(200e6, 32)) } })); assert.ok(r.faults > 0); assert.equal(r.said[1], 'The end.'); }); // a few bytes that unpack to a mountain
});

test('pdf: the code runs in browsers of a few years ago', () => {
  assert.doesNotMatch(source, /\(\?<[=!]/, 'a lookbehind stops the whole script in older Safari'); assert.doesNotMatch(source, /(?:\?\?|\|\||&&)=/); assert.doesNotMatch(source, /\.(?:at|replaceAll|findLast|toSorted|hasOwn)\(/);
  assert.doesNotMatch(fileSource, /[^\x20-\x7E\n]/, 'plain characters only');
  assert.doesNotMatch(source, /[\x00-\x09\x0B-\x1F\x7F-\xA0\xAD\u0300-\u036F\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFE00-\uFE0F\uFEFF\uFFF9-\uFFFB]/, 'no character that cannot be seen');
  assert.doesNotMatch(source, /\b(?:fetch|XMLHttpRequest|WebSocket|Worker|eval|importScripts|innerHTML|document|window)\b/, 'a file is read, and nothing else');
});

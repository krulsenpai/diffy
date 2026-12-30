// Tests of the PDF reader's third layer: what a page draws, as lines of text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPdf, pageReader, pdfText, typedWords, quick } from './pdf.mjs';
import { drawn, words, copyTable, flate, EVEN, picture, pic, IMG } from './pdf-make.mjs';
const read = async (pages, o) => { const P = await openPdf(drawn(pages, o)), of = pageReader(P); return P.pages.map(of); };
// A line as the next layer will read it: a space where pieces stand apart, ~~struck~~, [link](address), one line per line.
const say = r => r.lines.map(L => { let t = '', q = null; for (const p of L.parts) { const far = q ? p.u0 >= q.u1 ? Math.min(p.u0 - q.end, p.u0 - q.u1) : 0 : 0; t += (far > 0.16 * p.h ? ' ' : '') + (p.strike ? '~~' + p.t + '~~' : p.link ? '[' + p.t + '](' + p.link + ')' : p.t); if (/\S/.test(p.t)) q = p; } return t.replace(/ +/g, ' ').trim(); }).join('\n');
const page = async (c, o) => { const [r] = await read(c, o); return { ...r, t: say(r) }; };
const even = { fonts: { F2: EVEN } }, scan = { objects: { 50: picture } };
const note = (dict, objects = {}) => c => [{ c, more: '/Annots[70 0 R]' }, { objects: { 70: '<</Type/Annot' + dict + '>>', ...objects } }], noted = (c, dict, objects, o) => { const [p, q] = note(dict, objects)(c); return page(p, { ...q, ...o }); };
const box = (data, more = '') => ({ dict: '/Type/XObject/Subtype/Form/BBox[0 0 60 18]/Resources<</Font<</F1 3 0 R>>>>' + more, data });

test('pdf fixtures: extending the catalog keeps the original cross-reference table usable', async () => {
  const file = drawn(words('Hello.'), { root: '/StructTreeRoot 60 0 R', objects: { 60: '<</Type/StructTreeRoot/K[]>>' } });
  const P = await openPdf(file);
  assert.equal(P.rebuilt, false);
  assert.equal(P.get(P.get(P.root, 'StructTreeRoot'), 'Type'), 'StructTreeRoot');
});

test('pdf lines: pieces find their line by their place, not their turn', async () => {
  assert.equal((await page(words('The party shall ', 72, 700) + words('The end.', 72, 660) + words('not', 159.4, 700) + words(' pay.', 176, 700))).t, 'The party shall not pay.\nThe end.'); // a bold word drawn after the rest
  assert.equal((await page(words('One', 72, 700) + words('three', 72, 672) + words('two', 72, 686))).t, 'One\ntwo\nthree'); // a line drawn late
  assert.equal((await page(words('Left.', 72, 700) + words('Right.', 330, 700))).lines.length, 1); assert.equal((await page(words('agreement', 72, 700, 10, 'F2') + words('Next column', 330, 700, 10, 'F2') + words('of', 122, 700, 10, 'F2'), even)).t, 'agreement of Next column');
  assert.equal((await page(words('. The client', 130, 700, 10, 'F2') + words('construct it.', 220, 700, 10, 'F2') + words('Section 6', 85, 700, 10, 'F2') + words('MUST', 195, 700, 10, 'F2'), even)).t, 'Section 6. The client MUST construct it.'); // links and bold words drawn after the rest, into the gaps
  for (const [x, t] of [[127, 'given there1\nNext line.'], [69, '1given there\nNext line.']]) assert.equal((await page(words('given there', 72, 700, 10, 'F2') + words('Next line.', 72, 688, 10, 'F2') + words('1', x, 704, 6, 'F2'), even)).t, t); // the mark of a note, drawn late
  // two columns, painted by column and by row: nothing is lost either way
  const c1 = [words('The first party must pay', 60, 700, 10), words('$10 before May.', 60, 672, 10)], c2 = [words('The second party must', 330, 700, 10), words('deliver in 20 days.', 330, 672, 10)];
  assert.equal((await page([...c1, ...c2].join(''))).t, 'The first party must pay\n$10 before May.\nThe second party must\ndeliver in 20 days.'); assert.equal((await page([c1[0], c2[0], c1[1], c2[1]].join(''))).t, 'The first party must pay The second party must\n$10 before May. deliver in 20 days.');
});

test('pdf lines: gaps are measured from the last letter, not from the pen', async () => {
  // a huge letter spacing that every move takes back, but for the number of the clause
  assert.equal((await page('BT /F2 10 Tf 11 Tc 72 700 Td [(1I)1100(n)1100(t)1100(r)1100(o)]TJ ET', even)).t, '1 Intro'); assert.equal((await page('BT /F2 10 Tf 3 Tc 72 700 Td (NOTICE) Tj ET', even)).t, 'NOTICE');
  const [q] = (await page('BT /F2 10 Tf 4 Tc 72 700 Td (abc) Tj ET', even)).lines[0].parts; assert.deepEqual([q.u0, q.end, q.u1].map(Math.round), [72, 95, 99]); assert.deepEqual(q.at.map(Math.round), [72, 81, 90]);
  assert.equal((await page(words('two words', 72, 700, 10, 'F2'), { fonts: { F2: EVEN.replace('/Encoding/WinAnsiEncoding', '/Encoding<</BaseEncoding/WinAnsiEncoding/Differences[32/.notdef]>>') } })).t, 'two words'); // a space without a name
  // some files give a joined "fi" no width
  const L = (await page('BT /F2 10 Tf 72 700 Td <01> Tj 5.4 0 Td (nd) Tj ET', { fonts: { F2: '<</Type/Font/Subtype/Type1/BaseFont/X/Encoding<</BaseEncoding/WinAnsiEncoding/Differences[1/fi]>>/FirstChar 1/Widths[0]/FontDescriptor<</MissingWidth 500>>>>' } })); assert.equal(L.t, 'find'); assert.ok(L.lines[0].parts[0].end > 75);
});

test('pdf lines: a raised figure keeps its own height', async () => {
  for (const [size, y] of [[12, 706], [7, 705]]) { const { lines } = await page(words('The plot is 5', 72, 700) + words('2', 139.5, y, size) + words(' m wide.', 146.5, 700)), p = lines[0].parts.find(p => p.t === '2'); assert.equal(lines.length, 1); assert.deepEqual([p.v, p.h, lines[0].v], [y, size, 700]); } // 5 squared is not 52
});

test('pdf lines: an accent joins the letter under it, and a sign may stand over one', async () => {
  const over = (a, s, x = 1) => 'BT /F2 10 Tf 72 700 Td (Poincar) Tj ' + (35 + x) + ' 0 Td (' + a + ') Tj ' + -x + ' 0 Td (' + s + ') Tj ET\n';
  const { t, lines } = await page(over('\\264', 'e was'), even); assert.equal(t, 'Poincaré was'); assert.equal(lines[0].parts.reduce((n, p) => n + p.t.length, 0), lines[0].parts.reduce((n, p) => n + (p.at || p.t).length, 0));
  assert.equal((await page(over('\\230', 'R'), even)).t.normalize('NFD'), 'PoincarR\u0303'); assert.equal((await page(over('\\264', '2'), even)).lines[0].parts.some(p => p.t.includes('´')), true); // nothing to stand on
  const { t: c } = await page('BT /F2 10 Tf 72 700 Td (Copyright c) Tj 48 0 Td (\\251) Tj 14 0 Td (2009) Tj ET', even); assert.equal(c.split('\n').length, 1); assert.match(c, /2009$/);
});

test('pdf lines: words drawn twice for a bold look come once, and no letter is taken for a copy', async () => {
  assert.equal((await page(words('NOTICE', 72, 700) + words('NOTICE', 72.4, 700) + words('of', 125, 700) + words('of', 125.4, 700.3))).t, 'NOTICE of'); assert.equal((await page(Array.from('fee', (c, i) => words(c, 72 + 5 * i, 700, 10, 'F2') + words(c, 72.3 + 5 * i, 700, 10, 'F2')).join(''), even)).t, 'fee');
  const thin = { fonts: { F2: '<</Type/Font/Subtype/Type1/BaseFont/Thin/Encoding/WinAnsiEncoding/FirstChar 32/Widths[' + Array(224).fill(60).join(' ') + ']>>' } }; assert.equal((await page(Array.from('III', (c, i) => words(c, 72 + 0.55 * i, 700, 10, 'F2')).join(''), thin)).t, 'III');
  assert.equal((await page(words('10', 72, 700) + words('10', 72, 680))).t, '10\n10');
});

test('pdf lines: words struck out are marked, however the line is drawn', async () => {
  const s = words('The buyer may not cancel.', 72, 700, 10, 'F2'), at = (x0, x1, y) => [x0, x1, y], [x0, x1, y] = at(142, 157, 702.5), struck = 'The buyer may ~~not~~ cancel.';
  for (const line of [`${x0} ${y} m ${x1} ${y} l S`, `${x0} ${y - 0.4} ${x1 - x0} 0.8 re f`, `${x0} ${y - 0.4} m ${x1} ${y - 0.4} l ${x1} ${y + 0.4} l ${x0} ${y + 0.4} l h f`, `${x0} ${y - 0.4} m ${x1} ${y - 0.4} l ${x1} ${y + 0.4} l ${x0} ${y + 0.4} l f*`, `q 0.5 0 0 0.5 0 0 cm ${2 * x0} ${2 * y} m ${2 * x1} ${2 * y} l S Q`]) for (const c of [s + line, line + '\n' + s]) assert.equal((await page(c, even)).t, struck, line);
  for (const line of [`${x0} 698 m ${x1} 698 l S`, `${x0} ${y} m ${x1} ${y} l n`, `${x0} 696 15 10 re f`, `${x0} ${y} m ${x1} 720 l S`, `${x0} 709 m ${x1} 709 l S`, `${x0} ${y} m ${x0} ${y + 2} ${x1} ${y + 2} ${x1} ${y} c f`]) assert.equal((await page(line + '\n' + s, even)).t, 'The buyer may not cancel.', line); // underlined, not drawn, shaded, slanted, above, curved
  for (const quad of ['/QuadPoints[142 710 157 710 142 697 157 697]', '']) assert.equal((await noted(s, '/Subtype/StrikeOut/Rect[142 697 157 710]' + quad, {}, even)).t, struck); // a reviewer's stroke
  assert.equal((await noted(words('One and two', 72, 700, 10, 'F2') + words('three.', 72, 688, 10, 'F2'), '/Subtype/StrikeOut/Rect[0 0 200 750]/QuadPoints[112 710 127 710 112 697 127 697 72 698 102 698 72 686 102 686]', {}, even)).t, 'One and ~~two~~\n~~three.~~');
  const root = await page('70 703.5 m 90 703.5 l S\nBT /F3 10 Tf 72 700 Td (\\345) Tj ET', { fonts: { F3: '<</Type/Font/Subtype/Type1/BaseFont/Symbol>>' } }); assert.equal(root.t, '∑'); // the line of a fraction
});

test('pdf lines: words that lead somewhere carry the address', async () => {
  const link = (u, r = '102 695 142 712') => noted(words('See (our terms), for details.', 72, 700, 10, 'F2'), '/Subtype/Link/Rect[' + r + ']/A<</S/URI/URI(' + u + ')>>', {}, even);
  assert.equal((await link('https://example.org/a', '97 695 142 712')).t, 'See ([our terms](https://example.org/a)), for details.'); assert.equal((await link('https://example.org/b', '97 695 142 712')).t, 'See ([our terms](https://example.org/b)), for details.');
  assert.equal((await link('https://example.org/', '92 695 152 712')).t, 'See [(our terms),](https://example.org) for details.'); // the next layer tidies its edges
  assert.equal((await noted(words('Page 3', 72, 700), '/Subtype/Link/Rect[70 690 120 712]/Dest/P3')).t, 'Page 3');
});

test('pdf lines: what was filled in, stamped or typed on top is read', async () => {
  const ap = box('BT /F1 12 Tf 2 5 Td (100) Tj ET'), tx = '/Subtype/Widget/FT/Tx/T(fee)/Rect[120 694 180 712]', fee = words('Fee due'); // typed words keep a line of their own here, even right beside others: the next layer knows where they belong
  assert.equal((await noted(fee, tx + '/V(100)/AP<</N 71 0 R>>', { 71: ap })).t, 'Fee due\n100'); assert.equal((await noted(fee, tx + '/V(100)/AP<</N 71 0 R>>', { 71: box('BT /F1 12 Tf 2 5 Td (10) Tj ET') })).t, 'Fee due\n10'); // what is shown counts
  assert.equal((await noted(fee, tx + '/V(100)')).t, 'Fee due\n100'); assert.equal((await noted(fee, tx + '/V(100)/AP<</N 71 0 R>>', { 71: box('/Tx BMC EMC') })).t, 'Fee due\n100'); // no appearance, or a blank one
  assert.equal((await noted(fee, tx + '/V(200)/AP<</N 71 0 R>>', { 71: ap }, { root: '/AcroForm<</NeedAppearances true>>' })).t, 'Fee due\n200'); // the file asks for the field to be drawn anew
  assert.equal((await noted(fee, tx + '/Parent 72 0 R', { 72: '<</V<FEFF20AC00200035>>>' })).t, 'Fee due\n€ 5'); assert.equal((await noted(fee, '/Subtype/Widget/FT/Tx/Rect[72 600 300 660]/V(two\\rlines)')).t, 'Fee due\ntwo\nlines'); assert.equal((await noted(fee, tx + '/V 5')).t, 'Fee due\n5');
  assert.equal((await noted(fee, tx + '/Ff 8192/V(secret)/AP<</N 71 0 R>>', { 71: box('BT /F1 12 Tf 2 5 Td (***) Tj ET') }, { root: '/AcroForm<</NeedAppearances true>>' })).t, 'Fee due\n***'); // a password
  const { lines } = await noted(words('Name'), '/Subtype/Widget/FT/Tx/Rect[300 500 400 520]/V(Ann)'); assert.deepEqual(lines.map(L => !!L.field), [false, true]);
  assert.equal((await noted(fee, '/Subtype/Widget/FT/Ch/Rect[120 694 180 712]/V(Red)/AP<</N 71 0 R>>', { 71: box('BT /F1 9 Tf 2 9 Td (Blue) Tj 0 -9 Td (Red) Tj ET') })).t, 'Fee due\nRed'); // a list shows every choice, and marks one
  assert.equal((await noted(words('Final offer.'), '/Subtype/Stamp/Rect[300 600 400 618]/AP<</N 71 0 R>>', { 71: box('BT /F1 9 Tf 2 5 Td (NOT APPROVED) Tj ET') })).t, 'Final offer.\nNOT APPROVED'); assert.equal((await noted(words('Final offer.'), '/Subtype/Watermark/Rect[300 600 400 618]/AP<</N 71 0 R>>', { 71: box('BT /F1 9 Tf 2 5 Td (DRAFT) Tj ET') })).t, 'Final offer.\nDRAFT'); assert.equal((await noted(words('Final offer.'), '/Subtype/FreeText/Rect[300 600 400 618]/Contents(See clause 4)')).t, 'Final offer.\nSee clause 4');
});

test('pdf forms: a dropdown keeps its drawn answer and the saved choice', async () => {
  const readChoice = async (code, visible = 'Main', redraw = false) => {
    const [page, o] = note('/Subtype/Widget/FT/Ch/Ff 131072/Rect[150 698 240 712]/Opt[[(NY)(Main)][(CA)(Main)][(HQ)(Main    Hall)](Other)]/V(' + code + ')/AP<</N 71 0 R>>', {
      71: box(words(visible, 2, 5)),
    })(words('Location'));
    const file = drawn(page, { ...o, root: '/AcroForm<</NeedAppearances ' + redraw + '>>' });
    return (await pdfText(file)).text.trim();
  };
  assert.equal(await readChoice('NY'), 'Location | Main (NY)');
  assert.equal(await readChoice('CA'), 'Location | Main (CA)');
  assert.equal(await readChoice('NY', 'West'), 'Location | West [Main (NY)]');
  assert.equal(await readChoice('NY', 'West', true), 'Location | Main (NY)');
  assert.equal(await readChoice('Other', 'Other'), 'Location | Other');
  assert.equal(await readChoice('HQ', 'Main Hall'), 'Location | Main    Hall (HQ)');
  assert.equal(await readChoice('NY', ''), 'Location | Main (NY)');
});

test('pdf forms: a typed bar is not an empty row of boxes', async () => {
  const tally = async (...answers) => {
    const fields = answers.map((s, i) => '<</Subtype/Widget/FT/Tx/Rect[75 ' + (640 - 40 * i) + ' 195 ' + (660 - 40 * i) + ']/V(' + s.replace(/[\\()]/g, '\\$&') + ')>>');
    return (await pdfText(drawn({ c: words('Tally'), more: '/Annots[' + fields.join('') + ']' }))).text.trim();
  };
  assert.equal(await tally('|', ''), 'Tally\n\n|');
  assert.equal(await tally('', ''), 'Tally');
  assert.equal(await tally('', '||'), 'Tally\n\n|\n\n||');
  assert.equal(await tally('|', '||'), 'Tally\n\n\\|\n\n||');
  assert.equal(await tally('\\|', '||'), 'Tally\n\n\\\\|\n\n||');
  assert.notEqual(await tally('', '|', '||'), await tally('|', '', '||'));
});

test('pdf lines: boxes to tick, and what is not on the page', async () => {
  const tick = more => noted(words('I agree', 90, 700), '/Subtype/Widget/FT/Btn/Rect[72 698 84 710]' + more).then(r => r.t); assert.equal(await tick('/AS/Yes'), '☒ I agree'); assert.equal(await tick('/AS/Off'), '☐ I agree'); assert.equal(await tick(''), '☐ I agree'); assert.equal(await tick('/Ff 65536'), 'I agree'); // the last one is a button to press
  for (const more of ['/Subtype/Widget/FT/Tx/V(gone)/F 2', '/Subtype/FreeText/Contents(gone)/F 32', '/Subtype/Text/Contents(We never agreed to this)', '/Subtype/Highlight/Contents(why?)', '/Subtype/Popup/Contents(why?)']) assert.equal((await noted(words('Pay on time.'), more + '/Rect[125 694 185 712]')).t, 'Pay on time.', more); // hidden, or a comment, left out as in Word files
  assert.equal((await page(words('Stays.') + '1 g\n' + words('Secret term 10.', 72, 670))).t, 'Stays.\nSecret term 10.'); assert.equal((await page(words('The fee is $10.') + '0 g 70 695 200 16 re f')).t, 'The fee is $10.'); // white on white, and under a black box: read like the rest
});

test('pdf lines: invisible words are read and counted', async () => {
  const { t, info } = await page(words('The deposit stays.') + 'BT 3 Tr /F1 12 Tf 72 670 Td (Hidden fee 10.) Tj ET'); assert.equal(t, 'The deposit stays.\nHidden fee 10.'); assert.equal(info.unseen, 12); assert.equal(info.shown, 28);
  for (const at of [[72, 900], [72, -30], [-300, 700], [700, 700]]) assert.equal((await page(words('Off the page', ...at))).info.away, 10, String(at)); assert.equal((await page(words('Over the edge', 590, 700))).info.away, 0);
  assert.equal((await read({ c: words('Trimmed off'), more: '/CropBox[0 0 612 600]' }))[0].info.away, 10); assert.equal((await read({ c: words('Fine'), more: '/CropBox[0 0 0 0]' }))[0].info.away, 0);
});

test('pdf lines: words on a layer that is switched off are left out', async () => {
  const o = { root: '/OCProperties<</OCGs[60 0 R 61 0 R]/D<</OFF[61 0 R]>>>>', objects: { 60: '<</Type/OCG/Name(on)>>', 61: '<</Type/OCG/Name(off)>>', 62: '<</Type/OCMD/OCGs[61 0 R]>>', 63: '<</Type/OCMD/OCGs[60 0 R 61 0 R]>>', 64: '<</Type/OCMD/OCGs[61 0 R]/P/AllOff>>', 65: '<</Type/OCMD/OCGs[61 0 R]/VE[/Not 61 0 R]>>' } }, res = '/Properties<</On 60 0 R/Off 61 0 R/Set 62 0 R/Any 63 0 R/While 64 0 R/Not 65 0 R>>';
  const [r] = await read({ c: ['On', 'Off', 'Set', 'Any'].map((n, i) => '/OC /' + n + ' BDC ' + words(n + '1', 72, 700 - 20 * i) + 'EMC ').join(''), res }, o); assert.equal(say(r), 'On1\nAny1'); assert.equal(r.info.shown, 7);
  assert.equal(say((await read({ c: ['While', 'Not'].map((n, i) => '/OC /' + n + ' BDC ' + words(n, 72, 700 - 20 * i) + 'EMC ').join(''), res }, o))[0]), 'While\nNot'); // seen as long as the other one is off
  const [p] = await read({ c: '/OC /Off BDC ' + pic(612, 792, 0, 0) + 'EMC', res: res + IMG }, { ...o, objects: { ...o.objects, 50: picture } }); assert.equal(p.info.picture, 0);
});

test('pdf lines: how much of a page is pictures', async () => {
  const LONG = 'Exhibit B, filed 3 December 2026 as part of the agreement between the parties.', share = async (c, o = scan) => (await read({ c, res: IMG }, o))[0].info, near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, a + ' is not ' + b);
  near((await share(pic(612, 792, 0, 0) + words(LONG, 72, 30, 9))).picture, 1); // a scanned page, however much is typed on it
  near((await share(words('Clause 1 is typed.') + pic(500, 330, 56, 300) + words('Clause 3 is typed.', 72, 250))).picture, 0.34); // a clause pasted as a picture
  const three = await read([words('Page one.'), { c: pic(612, 792, 0, 0), res: IMG }, words('Page three.')], scan); assert.deepEqual(three.map(r => [Math.round(r.info.picture), r.info.shown]), [[0, 8], [1, 0], [0, 10]]);
  near((await share(pic(1224, 1584, -306, -396))).picture, 1); near((await share(pic(100, 100, 700, 0))).picture, 0); near((await share(Array.from({ length: 8 }, (_, i) => pic(612, 99, 0, 99 * i)).join(''))).picture, 1); near((await share('q 0 792 -612 0 612 0 cm /Im1 Do Q')).picture, 1); // cut off at the edge, off the page, in strips, turned
  near((await share('q 306 0 0 792 0 0 cm BI /W 1 /H 1 /BPC 8 /CS /G ID \x00 EI Q ' + words('After it'))).picture, 0.5); assert.equal((await page('BI /W 2 /H 9 /BPC 8 /CS /G ID a EI \x01b EI c\nEI ' + words('After it'))).t, 'After it');
  const { info, lines } = (await read(Array.from({ length: 80 }, (_, i) => `${72 + i * 5} 700 m ${75 + i * 5} 712 l ${77 + i * 5} 700 l f`).join('\n') + ' 1 1 m 2 2 3 3 4 4 c f'))[0]; assert.deepEqual([info.shapes, info.shown, lines.length], [81, 0, 0]); // letters drawn as shapes
  const shapes = async c => (await read(c))[0].info.shapes; assert.equal(await shapes('72 72 468 648 re S 0 0 m 500 0 l S 10 10 m 90 10 l 90 10.5 l 10 10.5 l h f 0 0 m 50 50 l S 1 1 m 9 1 l 9 9 l 1 9 l h f'), 0); // lines and boxes
  assert.equal(await shapes('0 0 m 0 90 l 60 90 60 0 0 0 c f'), 1); assert.equal(await shapes('0 0 m 60 0 l 60 15 l 20 15 l 20 35 l 50 35 l 50 50 l 20 50 l 20 75 l 60 75 l 60 90 l 0 90 l h f'), 1); // a D and an E
});

test('pdf lines: the file\'s own words for a stretch count only where a letter can\'t be read', async () => {
  const as = (says, codes, F = 'F2') => '/Span<</ActualText' + says + '>>BDC ' + words(codes, 72, 700, 10, F) + 'EMC ', o = { fonts: { F2: EVEN, F3: '<</Type/Font/Subtype/Type0/BaseFont/Odd/Encoding/Identity-H/DescendantFonts[<</Type/Font/Subtype/CIDFontType0/DW 500>>]>>' } };
  const lost = await page(as('(fi)', [7, 8], 'F3') + words('nal', 82, 700, 10, 'F2'), o); assert.equal(lost.t, 'final'); assert.equal(lost.info.lost, 0); assert.equal((await page(as('<FEFF05D005D1>', [7, 8], 'F3'), o)).lines[0].parts[0].t, 'בא'); // laid out from the right, like all Hebrew here
  assert.equal((await page(as('($10)', '$90'), o)).t, '$90'); assert.equal((await page(as('()', 'not'), o)).t, 'not'); // it can't make words vanish, or others of them
  assert.equal((await page(words('a.', 62, 700, 10, 'F2') + as('(\\t)', ' ') + words('Fees', 77, 700, 10, 'F2'), o)).lines[0].parts.map(p => p.t).join(''), 'a.\tFees'); assert.equal((await page(as('<FEFF00AD>', ' '), { ...o })).lines.length, 1);
  const two = await page('/Span<</ActualText(office)>>BDC ' + words([1], 72, 700, 10, 'F3') + '/Span BMC ' + words([2], 77, 700, 10, 'F3') + 'EMC EMC ' + words('s', 82, 700, 10, 'F2'), o); assert.equal(two.t, 'offices'); // marked stretches inside each other
});

function bill(n, alternate, together) {
  const fonts = { F2: EVEN.replace('/Encoding/WinAnsiEncoding', '/Encoding<</BaseEncoding/WinAnsiEncoding/Differences[33/chargeMark]>>') };
  const price = words('!' + (together ? n : ''), 160, 700, 10, 'F2') + (together ? '' : words(n, 165, 700));
  return pdfText(drawn(words('Amount due:') + '/Span<</ActualText(' + alternate + ')>>BDC ' + price + 'EMC', { fonts }));
}

test('pdf lines: an unreadable symbol cannot replace a readable price with stale or empty alternate text', async () => {
  for (const together of [false, true]) for (const alternate of ['500', '', ' ']) {
    const a = await bill('500', alternate, together), b = await bill('900', alternate, together);
    assert.match(a.text, /500/); assert.match(b.text, /900/);
    for (const r of [a, b]) assert.match(r.warnings.join(' '), /letters on page 1/);
  }
});

test('pdf lines: alternate signs must line up with the unreadable glyph and all the readable digits', async () => {
  for (const together of [false, true]) {
    for (const [code, sign] of [['+', '+'], ['-', '-'], ['\x8A', '−']]) {
      const r = await bill('500', code + '500', together);
      assert.ok(r.text.includes(sign + '500')); assert.match(r.warnings.join(' '), /guess.*page 1/);
    }
    for (const stale of ['-900', '+50', '500-', '1500', '']) {
      const r = await bill('500', stale, together);
      assert.match(r.text, /500/); assert.doesNotMatch(r.text, /[+\d−-]500/);
      assert.match(r.warnings.join(' '), /letters on page 1/);
    }
  }
});

const signedPrice = (code, alt, a, b, separate = false) => pdfText(drawn(words('Balance:', 60, 700) +
  '/Span<</ActualText(' + alt + (separate ? '' : '500') + ')>>BDC ' + words(code, 130, 700, 10, 'F3') +
  (separate ? 'EMC ' : '') + words('500', 136, 700) + (separate ? '' : 'EMC'), {
  fonts: { F3: '60 0 R' }, objects: {
    60: '<</Type/Font/Subtype/Type3/FontBBox[0 0 600 600]/FontMatrix[.001 0 0 .001 0 0]' +
      '/Encoding<</Type/Encoding/Differences[33/GlyphA/GlyphB]>>/CharProcs<</GlyphA 61 0 R/GlyphB 62 0 R>>' +
      '/FirstChar 33/LastChar 34/Widths[600 600]/Resources<<>>>>',
    61: { data: '600 0 d0 ' + a }, 62: { data: '600 0 d0 ' + b },
  },
}));

test('pdf lines: padding around a standalone alternate sign cannot hide the drawn sign', async () => {
  const bar = '60 260 480 80 re f ', plus = bar + '260 60 80 480 re f ';
  for (const alt of ['- ', ' +', '  -  ', '+']) {
    const a = await signedPrice('!', alt, bar, plus, true), b = await signedPrice('"', alt, bar, plus, true);
    assert.match(a.text, /-500/); assert.match(b.text, /\+500/);
    for (const r of [a, b]) assert.match(r.warnings.join(' '), /sign.*page 1/);
  }
});

test('pdf lines: printed signs survive stale alternate text and unresolved signs stay distinct', async () => {
  const bar = '60 260 480 80 re f ', stem = '260 60 80 480 re f ';
  for (const alt of ['-', '+']) {
    const a = await signedPrice('!', alt, bar, bar + stem), b = await signedPrice('"', alt, bar, stem + bar);
    assert.match(a.text, /-500/); assert.match(b.text, /\+500/);
    for (const result of [a, b]) assert.match(result.warnings.join(' '), /sign.*page 1/);
  }
  // Neither isolated vertical bars nor two parallel bars prove a plus sign.
  const other = bar + '60 400 480 80 re f ';
  const a = await signedPrice('!', '-', stem, other), b = await signedPrice('"', '-', stem, other);
  assert.notEqual(a.text, b.text);
  for (const result of [a, b]) {
    assert.match(result.text, /-500/);
    assert.match(result.warnings.join(' '), /sign.*page 1/);
  }
});

test('pdf lines: tags say which paragraph, cell and note a piece belongs to', async () => {
  const kid = (id, s, x, y) => '/P <</MCID ' + id + '>> BDC ' + words(s, x, y) + 'EMC ', root = '/StructTreeRoot 60 0 R', objects = { 60: '<</Type/StructTreeRoot/ParentTree 61 0 R/RoleMap<</Absatz/P>>>>', 61: '<</Kids[62 0 R 61 0 R]>>', 62: '<</Nums[0[63 0 R 64 0 R 65 0 R 66 0 R]]>>', 63: '<</S/Span/P 67 0 R>>', 64: '<</S/Span/P 67 0 R>>', 65: '<</S/TD/P 68 0 R>>', 66: '<</S/P/P 69 0 R>>', 67: '<</S/Absatz/P 60 0 R>>', 68: '<</S/TR/P 60 0 R>>', 69: '<</S/Footnote/P 69 0 R>>' };
  const [r] = await read({ c: kid(0, 'One', 72, 700) + kid(1, 'para', 100, 700) + kid(2, 'Cell', 130, 700) + kid(3, 'Note', 72, 100) + kid(9, 'Loose', 300, 100) + '/Artifact BMC ' + words('Page 1', 72, 30) + 'EMC ', more: '/StructParents 0' }, { root, objects });
  assert.deepEqual(r.lines.map(L => [L.parts.map(p => p.t).join(' '), L.key && L.key.tag, !!(L.key && L.key.row), !!(L.key && L.key.note), L.art]), [['One para', 'P', false, false, false], ['Cell', 'TD', true, false, false], ['Note', 'P', false, true, false], ['Loose', null, false, false, false], ['Page 1', null, false, false, true]]);
  for (const tree of ['<</Kids 5>>', '<</Kids true/Nums 7>>', '<</Nums[0 5]>>', '5']) assert.equal(say((await read({ c: kid(0, 'Fine', 72, 700), more: '/StructParents 0' }, { root: '/StructTreeRoot<</ParentTree ' + tree + '>>' }))[0]), 'Fine'); // damaged
  const loop = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [100 + i, '<</Kids[' + (100 + (i + 1) % 60) + ' 0 R ' + (100 + (i + 7) % 60) + ' 0 R 100 0 R]>>'])); await quick(9000, () => read(words('Fine'), { root: '/StructTreeRoot<</ParentTree 100 0 R>>', objects: loop }));
});

test('pdf lines: text that runs another way', async () => {
  const turned = await page('BT /F1 12 Tf 0 1 -1 0 100 100 Tm (Along the side) Tj ET'); assert.deepEqual([turned.lines[0].a, turned.t], [90, 'Along the side']);
  for (const [size, tm] of [[-12, '-1 0 0 -1 72 700'], [-12, '1 0 0 -1 72 700'], [12, '1 0 0 1 72 700'], [1, '12 0 0 12 72 700']]) { const r = await page('BT /F1 ' + size + ' Tf ' + tm + ' Tm (Two) Tj (words) Tj ET'), L = r.lines[0]; assert.equal(r.lines.length, 1); assert.ok(L.end > L.u0, size + ' ' + tm); assert.equal(Math.round(L.h), 12); assert.equal(L.parts.map(p => p.t).join(''), 'Twowords'); }
  const down = await page('BT /F3 10 Tf 300 700 Td [<0001> 100 <0002>] TJ ET', { fonts: { F3: '<</Type/Font/Subtype/Type0/BaseFont/V/Encoding/Identity-V/ToUnicode 50 0 R/DescendantFonts[<</Type/Font/Subtype/CIDFontType0>>]>>' }, objects: { 50: copyTable({ 1: '縦', 2: '書' }, 2) } }); assert.deepEqual([down.lines[0].a, down.lines[0].parts.map(p => p.t).join(''), Math.round(down.lines[0].end - down.lines[0].u0)], [270, '縦書', 21]);
  const arc = await page(Array.from('ROUND', (c, i) => { const a = -i * 0.25; return `BT /F1 12 Tf ${Math.cos(a)} ${Math.sin(a)} ${-Math.sin(a)} ${Math.cos(a)} ${300 - 40 * Math.sin(a)} ${300 + 40 * Math.cos(a)} Tm (${c}) Tj ET`; }).join('\n')); assert.equal(arc.lines.length, 1); // along a curve
  const he = await page('BT /F3 12 Tf 72 700 Td <00010002> Tj ET', { fonts: { F3: '<</Type/Font/Subtype/Type0/BaseFont/H/Encoding/Identity-H/ToUnicode 50 0 R/DescendantFonts[<</Type/Font/Subtype/CIDFontType0/DW 500>>]>>' }, objects: { 50: copyTable({ 1: 'ב', 2: 'אל' }, 2) } }); assert.equal(he.lines[0].parts[0].t, 'בלא'); // one shape, two letters: drawn from the right as well
  assert.equal((await noted(words('X', 500, 500), '/Subtype/FreeText/Rect[72 600 200 618]/Contents<FEFF05D005D1002000410042>')).lines[1].parts[0].t, ' ABבא'); // typed in reading order, laid out like the rest
});

test('pdf lines: what can\'t be read costs its own place and is said', async () => {
  const say1 = async (pages, o, ...bad) => { const r = await read(pages, o); assert.deepEqual(r.map(x => x.info.bad > 0), bad, r.map(say).join(' | ')); return r.map(say); }, end = words('The end.', 72, 600);
  assert.deepEqual(await say1([words('One.') + ' 1 2 foo 3 bar (x) baz qux ' + end, 'BX foo bar baz qux EX ' + words('Two.'), words('Three.') + ' foo ' + end], {}, true, false, false), ['One.\nThe end.', 'Two.', 'Three.\nThe end.']); // no commands; a stretch where they may be unknown; one slip
  for (const s of ['Packed, but it does not say so.', 'No.']) assert.deepEqual((await say1([{ raw: { data: flate(words(s)) } }, words('Two.')], {}, true, false))[1], 'Two.'); // it lost the word that says how it is packed
  assert.deepEqual(await say1([{ c: words('One.') + '/X1 Do ' + end, res: '/XObject<</X1 50 0 R>>' }], { objects: { 50: { dict: '/Subtype/Form/Filter/LZWDecode', data: 'xyz' } } }, true), ['One.\nThe end.']); assert.deepEqual(await say1([words('One.') + '/Gone Do ' + end], {}, true), ['One.\nThe end.']);
  assert.deepEqual(await say1([words('One.') + words('Two.', 72, 680, 12, 'Gone')], {}, true), ['One.\nTwo.']); assert.deepEqual(await say1(['BT /F1 12 Tf ET BT 72 700 Td (Fine.) Tj ET', 'BT 72 700 Td (No font.) Tj ET'], {}, false, true), ['Fine.', 'No font.']); // read the usual way
  assert.deepEqual(await say1([words('One.') + 'BI /W 9 /H 9 ID abc ' + end, words('Two.')], {}, true, false), ['One.', 'Two.']); // a picture without an end
  for (const open of ['(Two. Tj ET\n', '(Smith (and Co.) Tj ET\n', '<54776F Tj ET\n', '[(Two.) TJ ET\n']) assert.deepEqual(await say1([words('One.') + 'BT /F1 12 Tf 72 670 Td ' + open + end], {}, true), ['One.'], open); // what is never closed swallows the rest
  assert.deepEqual(await say1([words('One.') + '['.repeat(1e5) + end, words('Two.')], {}, true, false), ['One.', 'Two.']); assert.deepEqual(await say1([words('Nothing here is wrong.') + '% a note\n'], {}, false), ['Nothing here is wrong.']);
});

test('pdf lines: a long run of short words followed by a number reads in full', async () => {
  // Looking for pairs of letters before ruling out a number used to try every pair in the line.
  const line = 'AB CD '.repeat(800) + '2026';
  await quick(9000, async () => {
    const { text } = await pdfText(drawn(words(line, 20, 700, 0.18)));
    assert.equal(text.trim(), line);
  });
});

test('pdf lines: no page can make it run forever', async () => {
  const self = { objects: { 50: { dict: '/Subtype/Form/Resources<</Font<</F1 3 0 R>>/XObject<</X1 50 0 R/X2 51 0 R>>>>', data: words('again', 72, 650) + '/X1 Do /X1 Do /X2 Do' }, 51: { dict: '/Subtype/Form/Resources<</XObject<</X1 50 0 R/X2 51 0 R>>>>', data: '/X1 Do /X2 Do' } } };
  await quick(9000, async () => { const [r] = await read({ c: words('Loop:') + '/X1 Do', res: '/XObject<</X1 50 0 R>>' }, self); assert.equal(say(r), 'Loop:\nagain'); assert.ok(r.info.bad > 0); });
  const twice = Object.fromEntries(Array.from({ length: 28 }, (_, i) => [50 + i, { dict: '/Subtype/Form/Resources<</XObject<</X ' + (51 + i) + ' 0 R>>>>', data: '/X Do /X Do' }])); await quick(9000, async () => { const [r] = await read({ c: '/X Do', res: '/XObject<</X 50 0 R>>' }, { objects: { ...twice, 78: { dict: '/Subtype/Form', data: ' ' } } }); assert.ok(r.info.bad > 0); }); // each draws the next one twice: 2^28 drawings
  await quick(9000, async () => { const [r] = await read('BT /F1 5 Tf 9000 700 Td ' + '(a) Tj -9 0 Td '.repeat(60000) + 'ET'); assert.ok(r.info.bad > 0); }); await quick(9000, async () => { const [r] = await read(Array.from({ length: 30000 }, (_, i) => 'BT /F1 5 Tf ' + i % 97 + ' ' + i * 9 + ' Td (a) Tj ET').join('\n')); assert.ok(r.info.bad > 0); }); // more than any page holds
  await quick(9000, () => read('q '.repeat(300000) + words('Deep'))); await quick(9000, async () => { const [r] = await read('0 0 m 9 0 l S '.repeat(21000) + words('Fine')); assert.equal(say(r), 'Fine'); assert.ok(r.info.bad > 0); }); // so many lines that a stroke through a word could be missed
  await quick(9000, () => read('0 0 m ' + '1 1 l 9 1 l '.repeat(150000) + 'f ' + words('Fine')));
});

test('pdf lines: words kept outside the page', () => {
  assert.equal(typedWords({ s: '\xFE\xFF\x01\x1F\x00a' }), 'ğa'); assert.equal(typedWords({ s: '\xEF\xBB\xBF\xC4\x9Fa' }), 'ğa'); assert.equal(typedWords({ s: 'don\x90t \x85 \xA0 5 \xE9' }), 'don’t – € 5 é'); assert.equal(typedWords(undefined), ''); assert.equal(typedWords('Name'), '');
});

// Tests of what the PDF reader says of the things it can't read. Those that can be read rightly instead (a struck "not", a ticked
// box, a stamp, $90 stored as $10) are in the tests of the letters and of the lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pdfText, readPdf, namePages } from './pdf.mjs';
import { drawn, words, copyTable, pdf, pagesOf, lock, picture, IMG, pic, bars } from './pdf-make.mjs';

const TEXT = words('This page has real text on it, a whole sentence.'), TYPED = words('Exhibit B, filed 3 December 2026 as part of the agreement between the parties.', 72, 30, 9);
const SCAN = pic(612, 792), unseen = (s, y = 690) => '3 Tr ' + words(s, 72, y) + '0 Tr ';
const OUTLINES = Array.from({ length: 80 }, (_, i) => `${72 + i * 5} 700 m ${75 + i * 5} 712 l ${77 + i * 5} 700 l f`).join('\n') + '\n'; // a line of letters, drawn as shapes
const ODD = '<</Type/Font/Subtype/Type0/BaseFont/ABCDEF+Odd/Encoding/Identity-H/DescendantFonts[<</Type/Font/Subtype/CIDFontType2/DW 500>>]>>'; // a font that doesn't say what its letters are
const own = { fonts: { F2: ODD, F3: '<</Type/Font/Subtype/TrueType/BaseFont/Guess>>' }, objects: { 50: picture } };
const file = (pages, o = {}) => drawn([].concat(pages).map(p => ({ res: IMG, ...(typeof p === 'string' ? { c: p } : p) })), { ...own, ...o, fonts: { ...own.fonts, ...o.fonts }, objects: { ...own.objects, ...o.objects } });
const read = (pages, o) => pdfText(file(pages, o)), says = async (pages, ...want) => { const { warnings } = await read(pages); assert.deepEqual(warnings, want); };
const PICTURES = 'Diffy can’t read words in pictures, so check ', LOST = 'There are letters on ', SCANNED = 'A program recognized the words on ', HIDDEN = 'There are words on ', [YOURSELF, CANT, MAYBE, TOO] = [' yourself.', ' that Diffy can’t read.', ' from a scan, so some may be wrong.', ' that can’t be seen there. Diffy read them too.'];

test('pdf warnings: pages that are pictures are named, whatever is typed on them', async () => {
  await says([TEXT, SCAN, TEXT], PICTURES + 'page 2' + YOURSELF);
  await says([SCAN + words('ACME-000123', 480, 30, 9), SCAN + words('ACME-000124', 480, 30, 9), TEXT], PICTURES + 'pages 1 and 2' + YOURSELF); // a stamped number
  await says([TEXT, SCAN + TYPED], PICTURES + 'page 2' + YOURSELF);
  await says([TEXT + pic(500, 330, 56, 300) + words('Clause 3 is typed.', 72, 250)], PICTURES + 'page 1' + YOURSELF); // a clause pasted as a picture
  await says([TEXT, pic(100, 40, 72, 700)], PICTURES + 'page 2' + YOURSELF); // small, but all there is on its page
  await says([TEXT + pic(300, 70, 72, 300)], PICTURES + 'page 1' + YOURSELF); await says([TEXT + pic(300, 60, 72, 300)]); // 4 % of the page is where it begins: a logo is smaller
});

test('pdf warnings: letters drawn as shapes count as a picture', async () => {
  await says([OUTLINES, TEXT], PICTURES + 'page 1' + YOURSELF); await says([TEXT, OUTLINES + words('Page 2', 300, 30)], PICTURES + 'page 2' + YOURSELF);
  const some = n => OUTLINES.split('\n').slice(0, n).join('\n'); await says([TEXT + some(20)], PICTURES + 'page 1' + YOURSELF); await says([TEXT + some(19)]); // half as many shapes as letters, or a drawing beside text
  await says(['72 72 468 648 re S 72 400 m 540 400 l S 300 72 m 300 720 l S 0.9 g 72 700 468 20 re f 72 690 m 540 690 l 540 691 l 72 691 l h f', TEXT]); // an empty form: only lines and boxes
});

test('pdf warnings: boxes between words on one line need checking whichever is ticked', async () => {
  const row = words('Renew automatically?', 72, 600) + '210 598 12 12 re S ' + words('Yes', 228, 600) + '280 598 12 12 re S ' + words('No', 298, 600);
  for (const tick of ['212 603 m 216 599 l 221 608 l S ', '282 603 m 286 599 l 291 608 l S ']) {
    await says([TEXT, row + tick], 'Diffy can’t see whether the boxes on page 2 are ticked, so check them yourself.');
  }
});

test('pdf warnings: words drawn last, whose row or label the text cannot tell', async () => {
  const loose = 'Diffy can’t tell which row, column or label goes with some entries on page 1. Check their positions in the PDF.', at = (l, x = 72, y = 700, step = 24, size = 11) => [].concat(l).map((t, i) => t ? words(t, x, y - i * step, size) : '').join(''), labels = at(['Rent', 'Deposit', 'Heating', 'Garage']);
  for (const typed of [['', '500'], ['500'], ['Ann Hill', '', '500']]) await says([labels + at(typed, 300)], loose); // a form that was filled in and printed: some rows have words, some none
  await says([labels + at(['', '500'], 300, 704)], loose); // a little higher than the words beside them
  await says([{ c: labels + words('4', 250, 690, 11, 'F5') + at(['', '500'], 300), res: '/Font<</F1 3 0 R/F5<</Type/Font/Subtype/Type1/BaseFont/ZapfDingbats>>>>' }], loose); // a tick drawn before them
  await says([{ c: labels + at(['80', '500', '', '90'], 300) + at(['', '60'], 400) + at(['Is it signed by', 'both of them?'], 72, 604, 13) + words('4', 400, 604, 11, 'F5'), res: '/Font<</F1 3 0 R/F5<</Type/Font/Subtype/Type1/BaseFont/ZapfDingbats>>>>' }], loose); // or after them, in the second column
  const small = (a, b, y) => at(a, 74, y, 0, 7) + at('.', 560, y) + at(b, 304, y, 0, 7), under = [small('First name', 'Number', 713) + small('Last name', 'Date', 673), at('The end.', 72, 500) + at('Ann', 72, 700)]; await says([under.join('')], loose); await says([at(['Full name: ' + '_'.repeat(30), 'Public name: ' + '_'.repeat(30)]) + at('Ann Hill', 140, 702)], loose); // under a label, and on a line to write on
  await says([labels + at(['', '500'], 300) + at(['250', '', '90'], 400)], loose); // two columns of them
  const days = at(Array.from({ length: 28 }, (_, i) => String(i + 1)), 72, 700, 22); await says([days + at('At the office', 110, 700 - 22 * 2) + at('Vacation', 110, 700 - 22 * 13)], loose); // a sheet without borders
  for (const x of [72, 302]) await says([at('First name', 74, 713, 0, 7) + at('Number', 304, 713, 0, 7) + at('Last name', 74, 687, 0, 7) + at('Date', 304, 687, 0, 7) + at('Ann', x)], loose); // two labels in one line
  await says([at('First name', 74, 713, 0, 7) + at('Number', 304, 716, 0, 7) + at('Last name', 74, 673, 0, 7) + at('Date', 304, 676, 0, 7) + at('The end.', 72, 500) + at('Ann', 72, 700)], loose); await says([at('as on the passport.)', 87, 713, 0, 7) + at('Number', 304, 716, 0, 7) + at('The end.', 304, 500) + at('Ann', 72, 700)], loose); // small print above, set in or not
  await says([at(['Rent', 'Deposit', 'Heating', 'Garage'], 72, 700, 13) + at(['', '500', '600'], 300, 700, 13)], loose); await says([labels + words('Ann', 200, 676, 11) + words('Hill', 300, 676, 11)], loose); await says([labels + at(['', 'and here somebody wrote a whole sentence, longer than most, in small letters'], 150, 700, 24, 8)], loose); // close together, side by side, long
  await says([labels + at(['80', '500', '', '90'], 300) + at('Copy for the tenant', 400, 760)], loose); await says([labels + at(['', '500'], 300) + at(['Copy', 'for the tenant'], 400, 780, 40)], loose); // and something else after them
  // no doubt about the row, or no rows at all
  await says([small('First name', 'Number', 713) + small('Last name', 'Date', 685) + at('Purpose', 72) + at('Backup', 302)]); await says([labels + at('PAID', 80, 703)]); await says([at('The agreement of the parties', 72, 714) + at('The end.', 72, 500) + at('Draft', 160, 700)]);
  await says([at('Costs of the flat', 100, 724) + labels + at('The end.', 72, 400) + at(['500', '60', '70', '80'], 300)]);
  await says([at(['First name', 'Last name'], 74, 713, 40, 7) + at('The end.', 72, 500) + at('Ann', 72, 700)]);
  await says([labels]); await says([labels + at(['500', '60', '70', '80'], 300)]); await says([labels + at(['', '', '', '500'], 300)]); await says([['Rent', 'Deposit', 'Heating'].map((t, i) => at(t, 72, 700 - 24 * i) + (i ? at('500', 300, 700 - 24 * i) : '')).join('')]);
  const grid = bars([60, 280, 500], [610, 640, 665, 690, 720]); await says([grid + labels + at(['', '500'], 300)]);
  const column = (n, x) => at(Array.from({ length: n }, (_, i) => 'and the landlord then says to him that it is ' + 'abcdefghijklmnopqrst'[i]), x, 700, 14, 10); await says([column(20, 72) + column(12, 320)]); // two columns of text, one shorter
  await says([column(20, 72) + at('Agreement of the parties', 72, 760)]); await says([labels + at('Page 1', 300, 40)]); await says([column(20, 72) + at('n', 320, 700)]); // a title or a number drawn last, a scrap of a formula
  await says([{ c: labels, more: '/Annots[<</Type/Annot/Subtype/Widget/FT/Tx/Rect[300 672 400 688]/V(500)>>]' }]); // a form that still has its boxes
});

// As in a table saved from a web page, the file records only the nonempty cells.
const sparseTable = rows => {
  const objects = {}, parents = [], rowIds = [];
  let next = 64, content = '';
  rows.forEach((row, i) => {
    const id = next++, cells = [];
    rowIds.push(id + ' 0 R');
    row.forEach((t, j) => {
      if (!t) return;
      const cell = next++;
      objects[cell] = '<</S/TD/P ' + id + ' 0 R/K[' + parents.length + ']>>';
      content += '/P <</MCID ' + parents.length + '>> BDC ' + words(t, 72 + 110 * j, 700 - 24 * i) + 'EMC ';
      parents.push(cell + ' 0 R');
      cells.push(cell + ' 0 R');
    });
    objects[id] = '<</S/TR/P 62 0 R/K[' + cells.join(' ') + ']>>';
  });
  objects[60] = '<</Type/StructTreeRoot/K 62 0 R/ParentTree 61 0 R>>';
  objects[61] = '<</Nums[0[' + parents.join(' ') + ']]>>';
  objects[62] = '<</S/Table/P 60 0 R/K[' + rowIds.join(' ') + ']>>';
  return read([TEXT, { c: content, more: '/StructParents 0' }, TEXT], { root: '/StructTreeRoot 60 0 R', objects });
};

test('pdf warnings: a lone row or a missing middle heading can hide a change of column', async () => {
  const a = ['Rent', '950', '', '7'], b = ['Rent', '', '950', '7'];
  for (const head of [[], [['What', 'Debit', '', 'Fee']]]) {
    const left = await sparseTable([...head, a]), right = await sparseTable([...head, b]);
    assert.equal(left.text, right.text);
    assert.deepEqual(right.warnings, ['Diffy can’t tell which row, column or label goes with some entries on page 2. Check their positions in the PDF.']);
  }
  const full = ['What', 'Debit', 'Credit', 'Fee'];
  const left = await sparseTable([full, a]), right = await sparseTable([full, b]);
  assert.match(left.text, /Rent \| 950 \|  \| 7/);
  assert.match(right.text, /Rent \|  \| 950 \| 7/);
  assert.deepEqual([...left.warnings, ...right.warnings], []);
});

test('pdf warnings: a printed answer can lose its box when there is no grid', async () => {
  const boxes = '160 695 80 18 re S 255 695 80 18 re S ';
  for (const x of [163, 258]) {
    const p = await read([TEXT, boxes + words('Phone', 72, 700) + words('0113', x, 700)]);
    assert.match(p.text, /0113/);
    assert.match(p.warnings.join(' '), /which row, column or label .* page 2\./);
  }
  // The foot of the first box and the top of the next share an edge.
  const touching = '130 696 80 16 re S 72 680 80 16 re S ';
  const end = words('The rent is', 72, 700, 10) + words('500', 133, 700, 10) + words('is the deposit', 158, 684, 10);
  const start = words('The rent is', 72, 700, 10) + words('500', 75, 684, 10) + words('is the deposit', 158, 684, 10);
  for (const text of [end, start]) assert.match((await read(touching + text)).warnings.join(' '), /which row, column or label/);
});

test('pdf warnings: a gap between two totals counts even when the label moves right', async () => {
  const at = (s, x, y) => words(s, x, y, 10);
  const rows = at('Rent', 72, 700) + at('EUR 21', 250, 700) + at('Phone', 72, 676) + at('EUR 40', 330, 676) +
    at('Tax', 72, 652) + at('EUR 51', 410, 652) + at('Total', 180, 628) + at('EUR 21', 250, 628);
  assert.match((await read(rows + at('EUR 51', 330, 628))).text, /Total\tEUR 21\tEUR 51\n$/);
  assert.match((await read(rows + at('EUR 51', 410, 628))).text, /Total\tEUR 21\t\|\tEUR 51\n$/);
  const uncertain = at('Tax', 72, 700) + at('by post', 200, 700) + at('Travel to the office', 72, 676) + at('Bo Hill', 320, 676);
  assert.match((await read(uncertain)).warnings.join(' '), /which row, column or label/);
});

test('pdf warnings: a lone status alongside several items has to stay with its item', async () => {
  const items = ['Kitchen', 'Bathroom', 'Garden', 'Hallway'].map((s, i) => words(s, 72, 700 - 24 * i)).join('');
  for (const y of [676, 652]) {
    const p = await read([items + words('paid', 315, y) + words('End of this invoice.', 72, 500)]);
    assert.match(p.warnings.join(' '), /which row, column or label/);
  }
});

test('pdf warnings: days drawn after a visit, and pairs of long entries separated by empty days', async () => {
  const days = Array.from({ length: 31 }, (_, i) => words(String(i + 1), 72, 700 - 20 * i, 10)).join('');
  for (const day of [3, 5]) {
    const p = await read([words('May', 290, 760) + words('Dr Hill', 100, 720 - 20 * day, 10) + days]);
    assert.match(p.warnings.join(' '), /which row, column or label/);
  }
  const entries = Array.from({ length: 31 }, (_, i) => i % 3 === 2 ? '' :
    words(i % 3 ? 'then home by train, and an hour of work in the garden' : 'office from eight to five, and an hour for the lunch', 100, 700 - 20 * i, 10)).join('');
  assert.deepEqual((await read([days + entries])).text.match(/\d+/g), Array.from({ length: 31 }, (_, i) => String(i + 1)));
});

test('pdf warnings: boxes to tick that are drawn', async () => {
  const BOXES = 'Diffy can’t see whether the boxes on page 1 are ticked, so check them yourself.', by = words('Monthly, in advance', 90, 600), circle = '84 604 m 84 607 81 610 78 610 c 75 610 72 607 72 604 c 72 601 75 598 78 598 c 81 598 84 601 84 604 c S ';
  for (const c of ['72 598 12 12 re S ', '72 598 m 84 598 l 84 610 l 72 610 l h S ', circle, '75 598 m 81 598 l 84 598 84 601 84 601 c 84 607 l 84 610 81 610 81 610 c 75 610 l 72 610 72 607 72 607 c 72 601 l 72 598 75 598 75 598 c S ', '203 598 12 12 re f ']) await says([TEXT + by + c], BOXES);
  for (const c of ['30 598 12 12 re S ', '72 640 12 12 re S ', '78 598 8 12 re S ', '81 602 4 4 re f ', '72 598 12 12 re S ' + words('x', 75, 600, 8), '72 598 m 75 610 l 78 598 l 81 610 l 84 598 l 84 610 l 72 610 l h f ']) await says([TEXT + by + c]); // far from a line, no square, a bullet, with a sign in it, or a jagged shape
});

test('pdf warnings: a folder of other files', async () => { assert.deepEqual((await read([TEXT], { root: '/Collection<</Type/Collection>>' })).warnings, ['This PDF is a folder of other files. Diffy read only its cover page.']); });

test('pdf warnings: letters nobody can read', async () => {
  const odd = (...codes) => words(codes, 72, 600, 12, 'F2'); await says([TEXT, TEXT + odd(65), odd(65, 66)], LOST + 'pages 2 and 3' + CANT);
  const [a, b] = await Promise.all([[65, 66], [67, 68]].map(codes => read([TEXT + odd(...codes)]))); assert.notEqual(a.text, b.text); // two that differ never look alike
  await says([TEXT + words('Some', 72, 600, 12, 'F3')], 'Diffy had to guess some letters on page 1, so they may be wrong.');
});

test('pdf warnings: words that a program recognized from a scan', async () => {
  const page = SCAN + unseen('The supplier shall deliver the goods.'); await says([page, page], SCANNED + 'every page' + MAYBE); await says(unseen('The supplier shall deliver.') + SCAN, SCANNED + 'page 1' + MAYBE);
  await says([TEXT, page + words('ACME-000123', 480, 30, 9), SCAN], PICTURES + 'page 3' + YOURSELF, SCANNED + 'page 2' + MAYBE); // typed pages, with a scan bound in
});

test('pdf warnings: words that are not to be seen', async () => {
  const fee = n => [TEXT + unseen('Hidden fee ' + n + '.'), TEXT]; await says(fee(10), HIDDEN + 'page 1' + TOO); assert.match((await read(fee(10))).text, /Hidden fee 10\./); assert.match((await read(fee(90))).text, /Hidden fee 90\./);
  await says([TEXT, TEXT + words('Hidden fee 10.', 72, 900)], HIDDEN + 'page 2' + TOO); await says([{ c: TEXT + words('Trimmed off', 72, 100), more: '/CropBox[0 300 612 792]' }], HIDDEN + 'page 1' + TOO); // off the page
  await says([TEXT + pic(300, 180, 72, 300) + unseen('Hidden fee.')], PICTURES + 'page 1' + YOURSELF, HIDDEN + 'page 1' + TOO); // beside a picture, but no scan
  await says([unseen('Nothing to be seen here at all.')], HIDDEN + 'page 1' + TOO); await says([SCAN + words('Off the page, but no scan.', 72, 900)], PICTURES + 'page 1' + YOURSELF, HIDDEN + 'page 1' + TOO);
});

test('pdf warnings: what could not be read, on a page or in the file', async () => {
  await says([TEXT + '/Gone Do', TEXT], 'Diffy could not read everything on page 1.');
  const lost = pagesOf(['One', 'Two']); lost[2] = lost[2].replace('/Count 2', '/Count 3'); assert.deepEqual((await pdfText(pdf(lost))).warnings, ['This PDF is damaged, so some of its text may be missing.']);
});

test('pdf warnings: Arabic', async () => {
  const letters = { fonts: { F4: '<</Type/Font/Subtype/Type0/BaseFont/U/Encoding/Identity-H/ToUnicode 60 0 R/DescendantFonts[<</Type/Font/Subtype/CIDFontType0/DW 500>>]>>' }, objects: { 60: copyTable({ 1: 'س', 2: 'ل', 3: 'ש', 4: 'ל' }, 2) } };
  for (const [codes, want] of [[[1, 2], ['Arabic from a PDF often comes out with wrong letters.']], [[3, 4], []]]) assert.deepEqual((await read([TEXT + words(codes, 72, 600, 12, 'F4')], letters)).warnings, want); // Hebrew comes out right
});

test('pdf warnings: nothing is said of an ordinary document', async () => {
  const table = '72 500 200 40 re S 72 520 m 272 520 l S 172 500 m 172 540 l S\n', off = { root: '/OCProperties<</OCGs[61 0 R]/D<</OFF[61 0 R]>>>>', objects: { 61: '<</Type/OCG/Name(off)>>', 70: '<</Type/Annot/Subtype/Widget/FT/Tx/T(fee)/V(100)/Rect[120 594 180 612]>>', 71: '<</Type/Annot/Subtype/Highlight/Contents(why?)/Rect[72 690 100 712]>>' } };
  const pages = [{ c: TEXT + table + pic(60, 60, 500, 700), more: '/Annots[70 0 R 71 0 R]' }, '', { c: TEXT + '/OC /Off BDC ' + words('Switched off', 72, 300) + SCAN + 'EMC', res: '/XObject<</Im1 50 0 R>>/Properties<</Off 61 0 R>>' }];
  const { text, warnings } = await read(pages, off); assert.deepEqual(warnings, []); assert.ok(text.includes('100') && !text.includes('Switched off')); // a layer that is switched off is left out, like hidden text in Word
});

test('pdf warnings: a file without anything to compare is refused, and it says what to do', async () => {
  const refused = async (b, re) => assert.rejects(readPdf(b), e => { assert.equal(e.forUser, true); assert.match(e.message, re); return true; });
  await refused(pdf(pagesOf(['Secret']), { lock: lock({ V: 2, R: 3, bits: 128, user: 'secret' }) }), /^This PDF is protected with a password\. Open it in your PDF reader, print it to a new PDF and open that, or copy its text and paste it in\.$/);
  for (const b of [new TextEncoder().encode('%PDF-1.4\nhello'), file([{ raw: { dict: '/Filter/LZWDecode', data: 'xyz' } }]), null]) await refused(b, /^This PDF looks damaged, so Diffy can’t read it\. Open it/); // the last is a fault of the reader's own
  await refused(file([SCAN, SCAN]), /^This PDF holds pictures of its pages, not text, so there is nothing to compare\. Run it through a program that recognizes text \(OCR\) and open the result\.$/); await refused(file([OUTLINES]), /^This PDF holds pictures/);
  await refused(file([words([65, 66], 72, 700, 12, 'F2'), SCAN]), /^Diffy can’t read the letters in this PDF\. Run it/);
  const wait = [words('Please wait... If this message is not eventually replaced')], form = '/AcroForm<</XFA(x)/Fields[]>>'; await refused(file(wait, { root: '/NeedsRendering true' + form }), /^This PDF is a kind of form that Diffy can’t read\. Open it in Adobe Acrobat, print it to a new PDF and open that\.$/);
  for (const root of [form, '/NeedsRendering true']) assert.deepEqual((await readPdf(file(wait, { root }))).warnings, []); assert.deepEqual(await readPdf(file(['', '72 400 m 540 400 l S'])), { text: '\n', warnings: [] }); // a form with pages of its own; a file that is only empty
});

test('pdf warnings: pages are named the way people do', () => {
  const name = (l, all = 400) => namePages(l, all), upTo = n => Array.from({ length: n }, (_, i) => i + 1);
  assert.deepEqual([[3], [3, 4], [2, 10, 24], [147, 148, 149], [1, 2, 3, 5, 6, 9]].map(l => name(l)), ['page 3', 'pages 3 and 4', 'pages 2, 10 and 24', 'pages 147 to 149', 'pages 1 to 3, 5, 6 and 9']);
  assert.equal(name([1], 1), 'page 1'); assert.equal(name(upTo(3), 3), 'every page'); assert.equal(name(upTo(2), 3), 'pages 1 and 2');
  assert.equal(name(upTo(9).map(i => i * 2)), 'pages 2, 4, 6, 8, 10, 12, 14, 16 and 18'); assert.equal(name(upTo(10).map(i => i * 2)), 'pages 2, 4, 6, 8, 10, 12, 14, 16 and 2 more'); assert.equal(name(upTo(30).map(i => i * 2)), 'pages 2, 4, 6, 8, 10, 12, 14, 16 and 22 more');
  assert.equal(name(upTo(60).filter(i => i % 5)), 'pages 1 to 4, 6 to 9, 11 to 14, 16 to 19, 21 to 24, 26 to 29, 31 to 34, 36 to 39 and 16 more');
});

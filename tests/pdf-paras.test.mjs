// Tests of the PDF reader's last layer: lines to paragraphs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pdfText, readingOrder, quick } from './pdf.mjs';
import { drawn, words, copyTable, EVEN, bars } from './pdf-make.mjs';
import { Engine as E, random } from './diffy.mjs';
const fonts = { F2: EVEN, F3: EVEN.replace('/Even', '/Even-Bold') }; // every letter half as wide as it is high
const read = async (pages, o = {}) => (await pdfText(drawn(pages, { ...o, fonts: { ...fonts, ...o.fonts } }))).text.replace(/\n$/, ''), same = async (pages, paras, o) => assert.equal(await read(pages, o), [].concat(paras).join('\n\n'));
const at = (l, y = 700, { x = 72, step = 12, size = 10, font = 'F2' } = {}) => [].concat(l).map((s, i) => words(s, x, y - i * step, size, font)).join(''); // lines under each other
const broken = (t, width = 60) => { const l = ['']; for (const w of t.split(' ')) { const k = l.length - 1; if (l[k] && l[k].length + 1 + w.length > width) l.push(w); else l[k] += (l[k] && ' ') + w; } return l; }; // as a program breaks a paragraph
const mark = (no, line, y, x = 72) => words(String(no), x + 5 * line.length, y + 4, 6, 'F2'), note = (no, t, y, size = 8) => words(String(no), 72, y + 4, 5, 'F2') + words(t, 76 + 3 * String(no).length, y, size, 'F2'), stroke = y => `72 ${y} m 216 ${y} l S\n`;
const wide = 'A line that is as long as any on this page can ever get to be';
const UNI = '<</Type/Font/Subtype/Type0/BaseFont/U/Encoding/Identity-H/ToUnicode 50 0 R/DescendantFonts[<</Type/Font/Subtype/CIDFontType0/DW 1000>>]>>', uni = s => ({ fonts: { F4: UNI }, objects: { 50: copyTable(Object.fromEntries(Array.from(s, c => [c.charCodeAt(0), c])), 2) } }), codes = s => Array.from(s, c => c.charCodeAt(0));
const GOODS = 'The supplier shall deliver the goods described in the schedule to the buyer at the address given there, and the buyer shall pay the price within thirty days of the date on which the invoice for them arrives.', ASSIGN = 'Neither party may assign this agreement without the written consent of the other, which the other party may refuse for any reason or for no reason at all.', [g, a] = [GOODS, ASSIGN].map(t => broken(t));

test('pdf paragraphs: lines become paragraphs again', async () => {
  await same(at(g) + at(a, 694 - 12 * g.length), [GOODS, ASSIGN]); // more space between them
  await same(at(g[0], 700, { x: 87 }) + at(g.slice(1), 688) + at(a[0], 700 - 12 * g.length, { x: 87 }) + at(a.slice(1), 688 - 12 * g.length), [GOODS, ASSIGN]); // a first line set in
  await same(at(g[0]) + at(g.slice(1), 688, { x: 90 }) + at(a[0], 700 - 12 * g.length) + at(a.slice(1), 688 - 12 * g.length, { x: 90 }), [GOODS, ASSIGN]); // a first line set out
  await same(at(['A short line.', ...g, 'Another short line.', 'And one more.']), ['A short line.', GOODS, 'Another short line.', 'And one more.']); // the next word would have fitted
  await same(at(broken(GOODS, 30)) + at(broken(ASSIGN, 30), 700, { x: 320 }), [GOODS, ASSIGN]); // two columns
  const fill = (n, w) => w + ' ' + 'x'.repeat(n - w.length - 1), one = async (l, more = '', ...rest) => same(at(l) + more, [l.join(' '), ...rest]); // the edge that lines keep to, when one ends a little before it
  await one([fill(50, 'Text'), fill(50, 'and'), fill(47, 'and'), fill(50, 'Buyers'), fill(50, 'and'), fill(52, 'and'), fill(51, 'and'), fill(49, 'and'), fill(48, 'and'), fill(46, 'and')]); const l = Array.from({ length: 13 }, (_, i) => fill([54, 60, 58, 59, 57][i % 5], 'Supplies')); await one(l, at('X'.repeat(90), 400), 'X'.repeat(90)); // four equal ends by chance; one line that sticks out
  const col = Array.from({ length: 20 }, (_, i) => fill([28, 30, 29, 27][i % 4], 'Goods')); await same(at(col) + at(col, 700, { x: 320 }) + at(Array(9).fill('X'.repeat(100)), 300, { size: 8, step: 30 }), [[...col, ...col].join(' '), ...Array(9).fill('X'.repeat(100))]); // small print over both columns
  await same(at('two') + words('words', 90, 700, 10, 'F2') + words('gl', 72, 670, 10, 'F2') + words('ued', 83, 670, 10, 'F2'), ['two words', 'glued']); // pieces that stand apart, or nearly touch
  await same(at([wide, '\x95 Another thing']), [wide, 'Another thing']); await same(at('The delivery of the goods, and what follows', 712, { size: 14 }) + at(g), ['The delivery of the goods, and what follows', GOODS]); // both lines full
  await same(at(g, 700, { step: 24 }) + at(a, 676 - 24 * g.length, { step: 24 }) + at(wide, 300) + at([wide, 'and that is all.'], 276), [GOODS, ASSIGN, wide, wide + ' and that is all.']); await same(at(g) + at(a[0], 600) + at(a[1], 584.5) + at(a[2], 572.5), [GOODS, ASSIGN]); // more space than below; a little more, in a sentence
  await same(at([wide, 'This line is over well before the end.', 'eBay is no part of this.']), [wide + ' This line is over well before the end.', 'eBay is no part of this.']); const even = 'abcd '.repeat(11) + 'abcde', last = 'Abcd ' + 'abcd '.repeat(10) + 'a.'; await same(at([...Array(6).fill(even), last, 'Another ' + even.slice(8), ...Array(5).fill(even)]), [Array(6).fill(even).join(' ') + ' ' + last, ['Another ' + even.slice(8), ...Array(5).fill(even)].join(' ')]); // every line is stretched but the last
  await same(at([a[0], '', a[2]]) + words('of', 72, 688, 10, 'F2') + words('the_other_party_or_any_name_like_this_one,', 87, 688, 8, 'F2') + words('and more or less', 260, 688, 10, 'F2'), a[0] + ' of the_other_party_or_any_name_like_this_one, and more or less ' + a[2]); // small letters inside a sentence
  const side = (t, x) => 'BT /F2 10 Tf 0 1 -1 0 ' + x + ' 100 Tm (' + t + ') Tj ET '; await same(at(g) + side('Along the side', 40) + side('of the page', 52), [GOODS, 'Along the side of the page']);
  const start = (n, t) => at([wide, 'x'.repeat(n - 1) + '.', t], 700); await same(start(52, 'Non-compliance is another matter.'), [wide + ' ' + 'x'.repeat(51) + '.', 'Non-compliance is another matter.']); // the first half of the word would have fitted
  await same(at([wide, 'x'.repeat(57), '§ 22 of the act says so.']), [wide + ' ' + 'x'.repeat(57) + ' § 22 of the act says so.']); await same(at([wide, 'x'.repeat(55), '(ii) Limiting the length of it.']), wide + ' ' + 'x'.repeat(55) + ' (ii) Limiting the length of it.'); // these keep to the word after them
  await same(at(['The first party must pay', '$10 before the end of May.']) + at(['The second party must', 'deliver within 20 days.'], 700, { x: 330 }), ['The first party must pay', '$10 before the end of May.', 'The second party must deliver within 20 days.']); // a sentence goes on, a sum may be a thing of its own
});

test('pdf paragraphs: headings and lists', async () => {
  await same(at('Delivery of the goods', 712, { size: 14 }) + at(g), ['Delivery of the goods', GOODS]); const bold = 'What the supplier delivers, and when the buyer has to pay it'; await same(at(bold, 712, { font: 'F3' }) + at(g), [bold, GOODS]);
  await same(at('1.') + at(g[0], 700, { x: 100 }) + at(g.slice(1), 688, { x: 100 }), '1.\t' + GOODS); await same(at(['1. The buyer pays for all of the goods that stand on page no.', '2 of the schedule.']), '1. The buyer pays for all of the goods that stand on page no. 2 of the schedule.');
  await same(at(g) + at(['A title without a full stop', 'https://example.org/page'], 600) + at(['These are the things of the sale', 'a) the goods'], 500), [GOODS, 'A title without a full stop', 'https://example.org/page', 'These are the things of the sale', 'a) the goods']);
  const full = s => s.padEnd(60, 'x'); // each line full, so only its number can tell
  for (const [p, q] of [['(a) one', '(b) two'], ['(h) one', '(i) two'], ['iv) one', 'v) two'], ['3.1 one', '3.2 two'], ['9. one', '10. two'], ['as follows:', '- one']]) await same(at([p, q].map(s => p === s && /:$/.test(s) ? s.padStart(60, 'x') : full(s))), [p, q].map(s => p === s && /:$/.test(s) ? s.padStart(60, 'x') : full(s)));
  for (const t of ['The licence covers the software as delivered with this order (a) and any later version of it that the supplier may offer to it.', 'The rules on late payment that apply are those set out in the 5.2 and 5.3 of the general terms of the supplier.', 'The rules for this follow from the terms of the main contract. Section 5.2 says more about them.']) await same(at(broken(t)), t); // a figure or a letter that landed at the start of a line
  await same(at(['\x95 One thing', '\x95 Another thing']), ['One thing', 'Another thing']); await same(at('o no bullet'), 'o no bullet'); await same(at('o') + words('no bullet', 80, 700, 10, 'F2'), 'o no bullet'); await same(words('o', 72, 700, 10, 'F2') + words('A thing', 90, 700, 10, 'F2'), 'A thing'); // bullets are left out, as in Word files
  const D = { fonts: { F5: '<</Type/Font/Subtype/Type1/BaseFont/ZapfDingbats>>' } }; for (const [c, t] of [['l', '●'], ['n', '■'], ['u', '◆']]) await same(words(c, 72, 700, 10, 'F5') + words('Before moving in.', 90, 700, 10, 'F2') + at('After moving in.', 660, { x: 90 }), [t + ' Before moving in.', 'After moving in.'], D); // which of two was chosen
  await same(at('\x95', 760) + at(g), ['•', GOODS]); // a sign alone
  const urls = ['https://example.org/a-long-address/that/fills/the/line.html', 'https://example.org/another-one/that/does/so/as/well.html']; await same(at(urls), urls);
});

test('pdf paragraphs: a paragraph goes on over the end of a page or a column', async () => {
  const cut = (first, then) => [at(a, 200) + at(first, 100), at(then, 740) + at(a, 600)];
  await same(cut(g.slice(0, 2), g.slice(2)), [ASSIGN, GOODS, ASSIGN]); const [p, q] = cut(g.slice(0, 2), g.slice(2)); await same([1, 2, 3].map(n => [p, q, at(a)][n - 1] + at(String(n), 40, { x: 300 })), [ASSIGN, GOODS, ASSIGN, ASSIGN, '#']); // over a page number too
  await same([p + mark(1, a[0], 200) + note(1, 'See the schedule.', 60), q], [ASSIGN.replace(a[0], a[0] + '[1]'), GOODS, ASSIGN, '[1] See the schedule.']); // and over a note
  const duty = 'The supplier accepts for all of these things', long = 'responsibilities that are wider than this.'; await same(cut(duty, long), [ASSIGN, duty + ' ' + long, ASSIGN]); // the next word had no room
  for (const next of ['(b) Another thing', 'Figure 2: the goods']) await same(cut(wide, next), [ASSIGN, wide, next, ASSIGN]); await same([at(a, 200) + at(wide, 100), at('Delivery', 740, { font: 'F3' }) + at(g, 600)], [ASSIGN, wide, 'Delivery', GOODS]); await same(at([wide, wide]) + at('b', 688, { x: 40 }), [wide + ' ' + wide, 'b']); // something new, or beside it
  const col = broken(GOODS, 30); await same(at(broken(ASSIGN, 30), 300) + at(col.slice(0, 3), 200) + at(col.slice(3), 740, { x: 320 }) + at(broken(ASSIGN, 30), 600, { x: 320 }), [ASSIGN, GOODS, ASSIGN]);
  await same(cut(g.slice(-1), ['Here another one starts.']), [ASSIGN, g[g.length - 1], 'Here another one starts.', ASSIGN]); await same(cut('Recalling the earlier decisions,', 'recognizing the work done'), [ASSIGN, 'Recalling the earlier decisions,', 'recognizing the work done', ASSIGN]); // the line had room left
});

test('pdf paragraphs: headers and footers are read once', async () => {
  const abc = i => 'Page text ' + 'abcdefghijk'[i] + '.', pages = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1) + at([...a, abc(i)], 600)), body = (n, f = () => []) => Array.from({ length: n }, (_, i) => [...f(i + 1), ASSIGN, abc(i)]).flat(), art = c => '/Artifact BMC ' + c + 'EMC ';
  await same(pages(4, n => at('Services agreement, draft 3', 760) + at('Page ' + n + ' of 4', 40)), ['Services agreement, draft 3', ...body(4), 'Page # of #']); await same(pages(3, n => at('Contract 3', 760)), ['Contract 3', ...body(3)]); // the 3 is not the number of pages here
  const draft = n => 'Draft ' + (n > 3 ? 4 : 3); await same(pages(6, n => at(draft(n), 760)), body(6, n => [draft(n)])); await same(pages(4, n => at('Draft ' + [3, 3, 8, 8][n - 1], 760)), body(4, n => ['Draft ' + [3, 3, 8, 8][n - 1]])); // a figure that changes is never hidden
  await same(pages(3, n => at('Schedule ' + (n + 4), 760, { size: 14 })), body(3, n => ['Schedule ' + (n + 4)])); // the numbers of things that take a page each
  for (const [f, t] of [[n => 'Seite ' + n, 'Seite #'], [n => 'P a g e | ' + n, 'P a g e | #'], [n => 'Sheet ' + n + ' of 4', 'Sheet # of #'], [n => 'Version 4 | Page ' + n + ' of 4', 'Version 4 | Page # of #'], [n => n + ' (4)', '# (#)'], [n => n + ' | Report', '# | Report'], [n => 'p. ' + n, 'p. #'], [n => 'Case 12-34, page ' + n, 'Case 12-34, page #']]) await same(pages(4, n => at(f(n), 40)), [...body(4), t]);
  await same(pages(3, n => at('Services agreement', 760) + at(String(n), 760, { x: 400 })), ['Services agreement\t#', ...body(3)]);
  // a year, an invoice, a chapter: larger than the page's place in the file, or with words beside them
  await same(pages(3, n => at(2024 + n + ' Budget', 760)), body(3, n => [2024 + n + ' Budget'])); await same(pages(3, n => at(n + ' May 2026', 760)), body(3, n => [n + ' May 2026'])); await same(pages(3, n => at('P' + n, 760)), body(3, n => ['P' + n])); await same(pages(3, n => at(String(2024 + n), 760)), ['2025', '2026', '2027', ...body(3)]);
  const gap = (s, t) => at(s, 760) + at(t, 760, { x: 300 }); await same(pages(3, n => gap('Invoice', String(1000 + n))), ['Invoice\t1001', 'Invoice\t1002', 'Invoice\t1003', ...body(3)]); await same(pages(3, n => gap('Annex', ['iv', 'v', 'vi'][n - 1])), ['Annex\tiv', 'Annex\tv', 'Annex\tvi', ...body(3)]);
  for (const t of ['X', 'XL', 'civil']) await same(pages(3, () => gap('Size', t)), ['Size\t' + t, ...body(3)]); // a word made of the letters of Roman numbers
  for (const t of ['Version 1.2', 'Draft 1/2/2026', '2026/1/2']) await same([at(g) + art(at(t, 760)), at(a)], [t, GOODS, ASSIGN]);
  // what is the same on every page, but no header: too deep in the page, too large, with other sums on other pages, or with a sum on only two
  const flat = n => ['Flat ' + 'abcd'[n], 'Rent: 900.', 'Heating: 120.', 'Garage: 60.']; await same([0, 1, 2, 3].map(n => at(flat(n)[0], 740) + at(flat(n).slice(1), 660, { step: 30 })), [0, 1, 2, 3].flatMap(flat));
  await same(pages(3, () => at('Certificate', 760, { size: 14 })), body(3, () => ['Certificate'])); const rent = n => 'Rent received: ' + (n < 3 ? 900 : 950); await same(pages(3, n => at(rent(n), 760)), body(3, n => [rent(n)])); await same(pages(2, () => at('Net pay 2,000', 760)), body(2, () => ['Net pay 2,000']));
  // what the file calls text is text, unless it calls the same line a header on another page
  const [kp, ko] = tagged([1, 2, 3].map(n => [['P', 'h' + n, at('The garage is let too', 760)], ['P', 't' + n, at(a, 600)], ['P', 'u' + n, at(abc(n - 1), 600 - 12 * a.length)]])); await same(kp, body(3, () => ['The garage is let too']), ko);
  kp.push({ c: art(at('The garage is let too', 760)) + at([...a, abc(3)], 600) }); await same(kp, ['The garage is let too', ...body(4)], ko);
  await same(pages(7, n => n % 3 === 1 ? at(n + '.1 Introduction', 760, { size: 14 }) : ''), body(7, n => n % 3 === 1 ? [n + '.1 Introduction'] : [])); // headings
  await same(pages(6, n => at(n % 2 ? 'The buyer' : 'The supplier', 760)), ['The buyer', 'The supplier', ...body(6)]); await same(pages(3, n => at('i'.repeat(n), 40)), [...body(3), '#']); await same(pages(2, n => at('- ' + n + ' -', 40)), [...body(2), '- # -']);
  await same(at(['Our reference 12', 'Your reference 34'], 760) + at(g) + at('1', 40), ['Our reference 12', 'Your reference 34', GOODS, '1']); // one page has none, unless the file says so
  await same(at(g) + art(at('1', 40)), [GOODS, '#']); await same(at(g) + art(at('.'.repeat(12), 600)), GOODS); await same([at(g), at(a) + art(at('ACME 2/3', 40)), at(g)], [GOODS, ASSIGN, GOODS, 'ACME #/#']);
  await same([at(g) + art(at('Version 1.1', 760)), at(a) + art(at('Version 1.4', 760))], ['Version 1.1', 'Version 1.4', GOODS, ASSIGN]); // each is kept
  const part = n => n < 4 ? 'Part 1 - Scope' : n > 4 ? 'Part 3 - Term' : 'Part 2 - Fees'; await same(pages(7, n => at(part(n), 760)), ['Part 1 - Scope', 'Part 2 - Fees', 'Part 3 - Term', ...body(7)]); // the name of a chapter of one page
  await same(pages(7, n => n === 4 ? at(['Here the text starts higher up,', 'and goes on right below it.'], 760) : at(part(n), 760)), ['Part 1 - Scope', 'Part 3 - Term', ...body(7, n => n === 4 ? ['Here the text starts higher up, and goes on right below it.'] : [])]);
  const across = 'BT /F2 40 Tf 0.7 0.7 -0.7 0.7 200 300 Tm (DRAFT) Tj ET '; await same(pages(3, () => across), [...body(3), 'DRAFT']); await same(pages(3, n => n === 2 ? across : ''), body(3, n => n === 2 ? ['DRAFT'] : []));
  for (const y of [772, 790]) await same(pages(7, n => at('The act', y) + at(part(n), 760)), ['Part 2 - Fees', 'Part 3 - Term', 'The act\n\nPart 1 - Scope', ...body(7)]); // under another line that comes back
  await same([1, 2, 3].map(n => at('The buyer', 770) + at([...a, 'Page text ' + 'abc'[n - 1] + '.'], 700, { step: 24 })), ['The buyer', ...body(3)]); await same(art(at('The buyer', 712)) + at(g), ['The buyer', GOODS]); // wide lines, and a header close to the text
  const long = ['Agreement on the delivery of goods and on the services that', 'go with them']; await same(pages(3, () => at(long, 760)), [long.join(' '), ...body(3)]); // over two lines
  await same([1, 2, 3].map(() => at('The buyer', 760) + at(['Signed:', 'Name:', 'Date:'], 700)), [1, 2, 3].flatMap(() => ['The buyer', 'Signed:', 'Name:', 'Date:'])); // pages that are all alike keep their text
  await same([...pages(3, () => at('The buyer', 760)), at('The buyer', 760) + at('This page is empty.', 500), at('The buyer', 760) + at('This page is empty.', 500), at('The buyer', 760) + at('This page is empty.', 500)], ['The buyer', ...body(3), ...Array(3).fill('This page is empty.')]);
});

test('pdf paragraphs: a repeated header keeps its link and strike marks when the page number is replaced', async () => {
  const linked = (links, numbered) => links.map((path, i) => ({
    c: at('Client terms', 760) + (numbered ? at('Page ' + (i + 1), 760, { x: 300 }) : '') + at('Body ' + (i + 1) + '.', 600),
    more: '/Annots[<</Subtype/Link/Rect[72 758 132 772]/A<</S/URI/URI(https://example.org/2026/' + path + ')>>>>]',
  }));
  const body = ['Body 1.', 'Body 2.', 'Body 3.'], link = k => '[Client terms](https://example.org/2026/' + k + ')';
  await same(linked(['a', 'a', 'a'], true), [link('a') + '\tPage #', ...body]);
  await same(linked(['a', 'b', 'a'], false), [link('a'), link('b'), ...body]);
  await same(linked(['a', 'b', 'a'], true), [link('a') + '\tPage #', link('b') + '\tPage #', ...body]);
  await same(body.map((s, i) => at('DRAFT', 760) + at('Page ' + (i + 1), 760, { x: 300 }) + at(s, 600) +
    (i === 1 ? '72 763 m 97 763 l S ' : '')), ['DRAFT\tPage #', '~~DRAFT~~\tPage #', ...body]);
});

test('pdf paragraphs: prices drawn after their descriptions survive even when the left column counts up', async () => {
  const plans = ['Basic', 'Plus', 'Premium', 'Family', 'Business', 'Team', 'Enterprise', 'Regional', 'National', 'International', 'Worldwide'];
  for (const [step, family, header] of [[500, 2000, false], [500, 2300, true], [1, 503, true]]) {
    const prices = plans.map((_, i) => String(i === 3 ? family : 500 + i * step));
    const rows = plans.map((name, i) => at(name, 640 - i * 30, { x: 230 }) + at(prices[i], 640 - i * 30)).join('');
    const text = await read((header ? at('Price', 680) + at('Annual subscription', 680, { x: 230 }) : '') + rows);
    assert.deepEqual(text.match(/\d+/g), prices);
  }
});

test('pdf paragraphs: line numbers in the margin are left out, and no other', async () => {
  const nos = Array.from({ length: 12 }, (_, i) => String(i + 1)), side = nos.map((n, i) => at(n, 700 - 24 * i, { x: 40 })).join(''), list4 = ['41', '42', '43', '44'], art = c => '/Artifact BMC ' + c + 'EMC ', text = at(g, 700, { step: 24 }) + at(a, 676 - 24 * g.length, { step: 24 });
  await same([1, 2, 3].map(() => side + text), [GOODS, ASSIGN, GOODS, ASSIGN, GOODS, ASSIGN]); // court paper, and three pages that are all alike
  const l = [...g, ...a]; await same(l.map((s, i) => at(s, 700 - 12 * i) + at(String(i + 1), 700 - 12 * i, { x: 40 })).join(''), [GOODS, ASSIGN]); await same([...l, ...l].map((s, i) => at(s, 700 - 12 * i) + ((i + 1) % 2 ? '' : at(String(i + 1), 700 - 12 * i, { x: 40 }))).join(''), [GOODS, ASSIGN, GOODS, ASSIGN]); // drawn after each line, or each second one
  await same(art(nos.map((n, i) => at(n, 700 - 24 * i, { x: 40 })).join('')) + text, [GOODS, ASSIGN]); // page furniture
  const beside = (nos, l = a) => l.map((s, i) => at(s, 700 - 12 * i) + (nos[i] ? at(nos[i], 700 - 12 * i, { x: 40 }) : '')).join(''), kept = async (c, ...nos) => { const t = await read(c); for (const n of nos) assert.ok(t.includes(n), n + ' is gone from ' + t); };
  await kept(beside(['61', '62']), '61', '62'); await kept(beside(['10', '25', '37', '90'], g), '10', '25', '37', '90'); await kept([1, 2, 3].map(n => at('Text ' + 'abc'[n] + 'x') + at('77', 500, { x: 300 }) + at(a, 300)), '77'); // too few, not counting, one at the same place
  await kept(at(g, 400) + list4.map((n, i) => at('Thing', 700 - 24 * i, { x: 300 }) + at(n, 700 - 24 * i, { x: 200 })).join('') + at(a, 300), ...list4); await kept(at(['53', '54', '55', '56', '57', '58'], 652, { x: 40, step: 24 }) + ['51', '52', '', '', '', '', '', ''].map((n, i) => at('Thing', 700 - 24 * i) + (n && at(n, 700 - 24 * i, { x: 40 }))).join(''), '51', '58'); // inside a table, and mostly drawn before
  const list = ['1', '2', '3', '4', '5']; assert.deepEqual((await read(list.map((n, i) => at(n, 700 - 24 * i) + at('Thing ' + n, 700 - 24 * i, { x: 100 })).join(''))).split('\n\n'), list.map(n => n + '\tThing ' + n)); // a list
  await same(at(list, 700, { step: 24 }) + at(list.map(n => 'Thing ' + n), 700, { step: 24, x: 100 }) + at(g, 500), [...list, ...list.map(n => 'Thing ' + n), GOODS]); // a column of a table
  await same([l, l.slice(0, 2)].map(l => l.map((s, i) => at(s, 700 - 12 * i) + at(String(i + 1), 700 - 12 * i, { x: 40 })).join('')), [GOODS, ASSIGN, g.slice(0, 2).join(' ')]); // a page with only a few of them
  await same([beside(nos, l), beside(['1'], ['One last line.'])], [GOODS, ASSIGN, 'One last line.']); // numbering restarts even on a page with just one line
  const things = Array.from({ length: 12 }, (_, i) => 'Thing ' + 'abcdefghijkl'[i]), times = async (c, t, o) => (await read(c, o)).split(t).length - 1, sheet = more => [1, 2, 3].map(n => at('Sheet ' + 'abc'[n - 1] + 'x', 760) + at(things, 700, { step: 24 }) + more + at('The end of it.', 300));
  assert.equal(await times(sheet(at(Array(12).fill('500'), 700, { x: 300, step: 24 })), '500'), 36); assert.equal(await times(sheet(at(nos.slice().reverse(), 700, { x: 300, step: 24 })), '12'), 3); // the same price in every row of three pages, or places from the last to the first
  assert.equal(await times(sheet(nos.map((n, i) => at(n, 412, { x: 72 + 36 * i }) + at('ab', 388, { x: 72 + 36 * i })).join('')), '12'), 3); // the months at the head of a table
  assert.equal(await times(sheet(at(nos.map(n => String(500 * n)), 700, { x: 40, step: 24 })), '6000'), 3); assert.equal(await times(sheet(at(nos, 700, { x: 300, step: 24 })), '12'), 3); // sums that grow by the same step, and figures that don't stand in the margin
  assert.equal(await times([1, 2, 3].map(() => side + text + at('77', 420, { x: 300 }) + at('The end of it.', 300)), '77'), 3); // one figure below the line numbers
  const cell = (p, i) => [['TD', 'n' + p + i, at(nos[i], 700 - 24 * i)], ['TD', 't' + p + i, at(things[i], 700 - 24 * i, { x: 120 })]], [pp, po] = tagged([1, 2, 3].map(p => nos.flatMap((_, i) => cell(p + '-', i))), Object.fromEntries([1, 2, 3].flatMap(p => nos.flatMap((_, i) => { const k = p + '-' + i; return [['n' + k, ['TD', 'r' + k]], ['t' + k, ['TD', 'r' + k]], ['r' + k, ['TR', 'x0', ['n' + k, 't' + k]]]]; }))));
  await same(pp, [1, 2, 3].flatMap(() => things.map((t, i) => nos[i] + ' | ' + t)), po); // the rows of a table, numbered on each page
});

const LATE = 'A party that pays late owes interest on the sum from the day after it was due, at the rate that the law sets, and has to pay it without being asked for it first.', PAGES = [[GOODS, ASSIGN, LATE], [ASSIGN, LATE, GOODS], [LATE, GOODS, ASSIGN]];
// Numbered lines, each number after its line or all of them first, a little lower than the lines, as on court paper.
const numbered = (paras, first, every = 1) => { const l = paras.flatMap(t => broken(t)), no = l.map((_, i) => (i + 1) % every ? '' : at(String(i + 1), 697 - 14 * i, { x: 46 })), text = l.map((s, i) => at(s, 700 - 14 * i)); return first ? no.join('') + text.join('') : text.map((t, i) => t + no[i]).join(''); };
test('pdf paragraphs: line numbers that sentences go on past are left out, whatever stands further left', async () => {
  const name = at('Hill & Baker LLP', 40, { x: 2, size: 7 }), head = at('Agreement of the parties', 760, { x: 2 });
  for (const first of [true, false]) {
    const pages = extra => PAGES.map((l, i) => numbered(l, first) + extra(i));
    for (const every of [1, 2]) await same(numbered(PAGES[0], first, every) + name, [...PAGES[0], 'Hill & Baker LLP']); // a name in the corner
    await same(numbered(PAGES[0], first) + at('Baker', 672, { x: 2, size: 7 }), [...PAGES[0], 'Baker']); // and beside a line
    const list = Array(5).fill('The parties meet once a year to go through the list of goods and prices.'); await same(numbered(list, first) + name, [...list, 'Hill & Baker LLP']); // a short last line goes on too
    await same([numbered(PAGES[0], first) + name, at('One last line.') + at('11', 697, { x: 46 })], [...PAGES[0], 'Hill & Baker LLP', 'One last line.']); // numbered through, with one line on the last page
    await same(pages(() => name), [...PAGES.flat(), 'Hill & Baker LLP']); await same(pages(() => head), ['Agreement of the parties', ...PAGES.flat()]);
    await same(pages(i => i === 1 ? name : ''), [...PAGES[0], ...PAGES[1], 'Hill & Baker LLP', ...PAGES[2]]); // on one page only
  }
});

test('pdf paragraphs: numbers that count days, places or a scale stay', async () => {
  const sheet = (month, l, first, x = 72) => { const no = l.map((_, i) => at(String(i + 1), 700 - 18 * i)), text = l.map((c, i) => [].concat(c).map((s, k) => at(s, 700 - 18 * i, { x: 100 + 170 * k })).join('')); return at('Hours in ' + month, 760, { x }) + (first ? no.join('') + text.join('') : text.map((t, i) => t + no[i]).join('')); };
  const sheets = (l, first, x) => ['May', 'June', 'July'].map(m => sheet(m, l, first, x)), days = t => (t.match(/(?<![\d:])\d{1,2}(?![\d:])/g) || []).length, some = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1)), stay = async (l, more = '') => { for (const first of [true, false]) for (const x of [72, 290]) assert.equal(days(await read([].concat(more ? PAGES.map(l => numbered(l, first)) : [], sheets(l, first, x)))), 3 * l.length, l[0] + more + ' ' + x); }; // the title at the left, or in the middle with nothing further left than the days
  const day = 'At the office from eight to five, an hour for lunch', visit = 'at the doctor with the children in the morning';
  await stay(some(20, () => day)); await stay(some(20, () => 'a' + day.slice(1) + '.')); // the same words every day: no sentence goes on
  await stay(some(20, i => i % 5 ? day : 'free')); await stay(some(20, i => i % 2 ? ['8:00 to 12:00', '13:00 to 17:00', 'office'] : visit)); // a full line, and a short one or one of another kind
  await stay(['bringing the keys back to the office in the old town', 'reading the meters in all the flats', 'painting the doors and windows of the house by the lake', 'cleaning the stairs and the cellar', 'mending the roof of the garage after the storm', 'cutting the grass behind the house', 'showing the flat on the second floor to a young couple', 'writing to the tenant about the rent', 'ordering new locks for the doors', 'meeting the neighbours about the noise', 'checking the smoke alarms on every floor of the house', 'paying the bills for water and heating']); // each as long as it is
  await stay(some(20, i => i % 10 ? day : visit)); await stay(some(20, () => day), ', after a filing with numbered lines');
  const few = some(10, i => i % 4 ? day : visit); assert.equal(days(await read(sheet('May', few, false))), 10); // two or three can be chance
  // days without an entry: one visit, a long entry on every second day, the same words on each weekday
  const one = d => some(31, i => i === d ? 'Dr Hill' : ''), how = ['at', 'by', 'in', 'to', 'on', 'of', 'up', 'for'], long = some(31, i => i % 2 ? how[(i - 1) / 2 % 8] + ' the doctor with the children in the morning, and at the bank' : ''), week = some(31, i => i % 7 > 5 ? '' : 'a' + day.slice(1)); const ended = some(31, i => i % 7 > 5 ? '' : how[i % 8] + ' the office from eight to five, an hour for lunch.'); for (const l of [one(3), long, week, ended]) { await stay(l); assert.equal(days(await read(sheet('May', l, true, 290))), 31); }
  for (const first of [true, false]) { const [p, q] = await Promise.all([3, 5].map(d => pdfText(drawn([sheet('May', one(d), first, 290), sheet('June', one(3), first, 290), sheet('July', one(3), first, 290)], { fonts })))); assert.ok(p.text !== q.text || (first && p.warnings.length && q.warnings.length)); } // the visit moves from the 3rd to the 5th: that shows, or is said
  // numbers that the file calls page furniture count lines in any script, if they stand left of the text: page numbers don't
  const art = c => '/Artifact BMC ' + c + 'EMC ', loud = [GOODS, ASSIGN].map(t => t.toUpperCase()), lines = loud.flatMap(t => broken(t)), sides = x => lines.map((_, i) => at(String(i + 1), 700 - 12 * i, { x })).join(''); await same(art(sides(40)) + at(lines), loud); await same(art(sides(500)) + at(lines), [...loud, '# 2 3 4 5 6 7']); const turned = 'BT /F2 10 Tf 0 1 -1 0 20 30 Tm (ON THE SIDE) Tj ET '; await same(art(sides(40)) + at(lines) + turned, [...loud, 'ON THE SIDE']); await same([1, 2, 3, 4, 5].map(n => at(['PAGE ' + 'ABCDE'[n - 1] + '.', 'AND MORE.'], 700, { step: 30 }) + art(at(String(n), 40, { x: 40 }))), [...'ABCDE'].flatMap(c => ['PAGE ' + c + '.', 'AND MORE.']).concat('#')); await same([1, 2, 3, 4, 5].map(n => at('PAGE ' + 'ABCDE'[n - 1] + '.') + art(at(String(n), 40, { x: 300 }))), [...'ABCDE'].map(c => 'PAGE ' + c + '.').concat('#')); await same(sides(40) + at(lines), [...lines.map((_, i) => String(i + 1)), ...loud]);
  // figures at the very place of the line numbers: ages, a lone 1, and the cells of a table
  const ages = ['34', '35', '12', '50', '51', '9', '10', '44', '30', '61', '2', '3', '70', '21', '22', '5', '80', '17', '18', '40'], text = numbered(PAGES[0], false), list = at(ages, 700, { x: 46, step: 24 }) + at(ages.map(() => 'Thing'), 700, { x: 120, step: 24 }); assert.ok((await read([text, list])).includes(ages.join(' '))); await same(text + at('Thing', 200, { x: 120 }) + at('1', 200, { x: 46 }), [...PAGES[0], 'Thing', '1']);
  { const up = { T: ['Table', 'x0'] }, cells = some(12, i => { up['r' + i] = ['TR', 'T', ['n' + i, 't' + i]]; for (const k of 'nt') up[k + i] = ['TD', 'r' + i]; return [['TD', 'n' + i, at(String(i), 700 - 24 * i, { x: 46 })], ['TD', 't' + i, at('Thing', 700 - 24 * i, { x: 120 })]]; }).flat(), [p, o] = tagged([cells], up); await same([text, p[0]], [...PAGES[0], ...some(12, i => i + ' | Thing')], o); }
  // the scale of a drawing, and a table, beside the other column of the text
  const right = at(broken(PAGES[0].join(' '), 45), 700, { x: 312 }), six = [1, 2, 3, 4, 5, 6], scale = (l, x) => l.map(i => at(String(5 * i), 556 + 24 * i, { x })).join(''), down = x => six.map(i => at(String(i), 700 - 24 * (i - 1), { x })).join('');
  for (const c of [scale(six, 280), down(78), six.map(i => at('Flat ' + 'abcdef'[i - 1], 700 - 24 * (i - 1))).join('') + down(280)]) assert.equal(days(await read(right + c + at('Figure 1: the rent', 520))), 6);
});

test('pdf paragraphs: notes at the foot of the page', async () => {
  const first = at(a, 700) + mark(1, a[0], 700), said = no => ASSIGN.replace(a[0], a[0] + '[' + no + ']');
  await same([first + note(1, 'See the schedule.', 60), at(g, 724) + mark(1, g[0], 724) + note(1, 'See the annex.', 60)], [said(1), GOODS.replace(g[0], g[0] + '[2]'), '[1] See the schedule.', '[2] See the annex.']); // each page starts with 1
  await same(first + mark(2, a[1], 688) + note(1, 'See the schedule.', 80) + note(2, 'See the annex.', 68), [said(1).replace(a[1], a[1] + '[2]'), '[1] See the schedule.', '[2] See the annex.']); const full = 'See the schedule, which says at length what this is about, and'; await same(first + mark(2, a[1], 688) + at(wide, 640, { x: 72 }) + note(1, full, 80) + note(2, 'the annex.', 68), [said(1).replace(a[1], a[1] + '[2]'), wide, '[1] ' + full, '[2] the annex.']);
  await same(first + stroke(80) + note(1, 'As large as the text itself.', 64, 10), [said(1), '[1] As large as the text itself.']); assert.match(await read(first + note(1, 'As large as the text itself.', 64, 10)), /¹ As large/); // no stroke: not sure
  await same([first + at(g.slice(0, 2), 200) + stroke(80) + note(1, 'It goes on', 64, 10), at(g.slice(2), 740) + first.replace(/700/g, '600').replace(/ 688 Td/g, ' 588 Td').replace(/ 676 Td/g, ' 576 Td').replace(/ 704 Td/g, ' 604 Td') + stroke(90) + at('on the next page.', 76) + note(1, 'New.', 64, 10)], [said(1), GOODS, said(2), '[1] It goes on on the next page.', '[2] New.']); // the rest of a note
  await same(at(g) + stroke(640) + note(3, 'Of all of these no more is said.', 624, 10) + at(a, 590), [GOODS, '³ Of all of these no more is said.', ASSIGN]); await same(at(a[0], 700) + mark(1, a[0], 700) + stroke(640) + note(1, 'Not one of these.', 624, 10) + at('A heading', 580, { size: 14 }), [a[0] + '¹', '¹ Not one of these.', 'A heading']); assert.doesNotMatch(await read(at(a[0], 724) + mark(1, a[0], 724) + at('These words are underlined here, by the law of the year', 700) + '72 698.5 m 200 698.5 l S ' + note(1, 'and no note.', 688, 10)), /\[1\]/); // no such mark in the text; the line under a word
  const small = (t, y) => at(t, y, { size: 8 }); await same(first + small('1 See the schedule.', 60), [said(1), '[1] See the schedule.']); await same(at(a) + small('7 days is the usual term.', 60), [ASSIGN, '7 days is the usual term.']); // a plain figure, with and without its mark
  const two = first + mark(2, a[1], 688) + note(1, 'Notice is given in writing within', 90), mine = [said(1).replace(a[1], a[1] + '[2]'), '[1] Notice is given in writing within 2 months of the delivery.']; await same(two + small('2 months of the delivery.', 80) + note(2, 'See the annex.', 68), [...mine, '[2] See the annex.']); // the note goes on with a figure
  await same(first + mark(2, a[1], 688) + small(['1 Notice is given in writing within', '2 months of the delivery.'], 90), [said(1).replace(a[1], a[1] + '[2]'), '[1] Notice is given in writing within', '[2] months of the delivery.']); // no telling here
  const three = first + mark(2, a[1], 688) + mark(3, a[2], 676) + small(['1 Notice is given in writing within', '3 months of the delivery.', '2 See the annex.', '3 See the map.'], 100); assert.deepEqual((await read(three)).split('\n\n').slice(1), ['[1] Notice is given in writing within 3 months of the delivery.', '[2] See the annex.', '[3] See the map.']); // not its turn yet
  await same(first + mark(2, a[1], 688) + note(1, 'See the schedule.', 80) + small('2 Id.', 68), [said(1).replace(a[1], a[1] + '[2]'), '[1] See the schedule.', '[2] Id.']); // the next one, though not raised
  await same([first + note(1, 'See the schedule.', 60), at(g, 724) + mark(1, g[0], 724) + small('Source: the parties.', 80) + note(1, 'See the annex.', 60)], [said(1), GOODS.replace(g[0], g[0] + '[2]'), 'Source: the parties.', '[1] See the schedule.', '[2] See the annex.']); // the last note was over
  await same(first + note(1, 'See the schedule.', 80) + small('* As far as known.', 64), [said(1), '[1] See the schedule.', '[2] * As far as known.']); await same(first + at('_'.repeat(15), 80) + note(1, 'See the schedule.', 64), [said(1), '[1] See the schedule.']); await same(first + note(1, 'See the schedule.', 70) + at('Page 1', 30), [said(1), 'Page 1', '[1] See the schedule.']);
  await same([at(g) + at(a, 600), small('Prices of the goods in small print', 700) + note(1, 'Without tax.', 670) + small('And more text below it.', 640)], [GOODS, ASSIGN, 'Prices of the goods in small print', '¹ Without tax.', 'And more text below it.']); // a page all in small print
  const grid = [60, 200, 340].map(x => x + ' 640 m ' + x + ' 680 l S ').join('') + [640, 680].map(y => '60 ' + y + ' m 340 ' + y + ' l S ').join(''); // the note of a table is no note of the page
  await same(grid + at('Price', 655) + mark(1, 'Price', 655) + at('10', 655, { x: 210 }) + note(1, 'Without tax.', 620, 10) + at(g, 590), ['Price¹ | 10', '¹ Without tax.', GOODS]);
  await same(at(['The plot is 500 m long.', 'Its area is 80 m'], 700) + mark(2, 'Its area is 80 m', 688) + mark(2, 'The plot is 500 m long.', 700) + at(g, 640) + note(2, 'See the map.', 60), ['The plot is 500 m long.[1]', 'Its area is 80 m²', GOODS, '[1] See the map.']); // 80 square metres
  for (const [t, u] of [['The plot is 500 ft', '²'], ['A dose of 10', '²'], ['The sum of x', '²'], ['The side is 5', '²'], ['It was so in 2019', '[1]'], ['See the map', '[1]']]) await same(at(t, 700) + mark(2, t, 700) + at(g, 640) + note(2, 'See the map.', 60), [t + u, GOODS, '[1] See the map.']); // powers, and marks after a year and a word
});

test('pdf paragraphs: raised figures', async () => {
  const s = 'The plot is 5', x = 72 + 5 * s.length, w = (t, dx, dy, size) => words(t, x + dx, 700 + dy, size, 'F2');
  await same(at(s) + w('2', 0, 5, 10) + w(' m wide.', 5, 0, 10), 'The plot is 5² m wide.'); await same(at(s) + w('2', 0, 4, 6) + w(' m wide.', 3, 0, 10), 'The plot is 5² m wide.'); await same(at('The plot is 52 m wide.'), 'The plot is 52 m wide.');
  await same(at(s) + w('-3', 0, 4, 6), s + '⁻³'); await same(at(s) + w('th', 0, 4, 6), s + 'th'); await same(at('H') + words('2', 77, 698, 6, 'F2') + words('O', 80, 700, 10, 'F2'), 'H2O'); await same(at(s) + w('12,13', 0, 4, 6), s + '¹²,¹³');
});

test('pdf paragraphs: tables', async () => {
  const row = (y, ...cells) => cells.map((t, i) => t ? at(t, y, { x: 70 + 150 * i }) : '').join(''), t = bars([60, 210, 360, 510], [600, 640, 680]);
  await same(at(g, 760) + t + row(660, 'Item', 'Price', 'Days') + row(620, 'Goods', '10', '30') + at(a, 560), [GOODS, 'Item | Price | Days', 'Goods | 10 | 30', ASSIGN]);
  await same(t + row(660, 'Item', '', 'Days') + row(620, ['A long name', 'of a thing'], '10', ''), ['Item |  | Days', 'A long name of a thing | 10']); await same(t + row(660, 'Item', 'Basic', 'Full') + row(620, 'Repairs', '\x95', '\x95'), ['Item | Basic | Full', 'Repairs | • | •']); await same(t + row(660, ['the agree-', 'ment'], '1', '2'), 'the agree-ment | 1 | 2');
  await same(bars([60, 510], [600, 640, 680]) + at('A box of one column', 660) + at('And another', 620), ['A box of one column', 'And another']); await same(at(g, 760) + at(['Item', 'Goods'], 660) + at(['Price', '10'], 660, { x: 220 }), [GOODS, 'Item', 'Goods', 'Price', '10']); // no borders
  await same(bars([60, 210, 360], [600, 612, 624]) + at(['The item', 'goods'], 615, { x: 70 }) + at(['price', 'ten'], 615, { x: 220 }), ['The item | price', 'goods | ten']); // drawn column by column
  await same(bars([60, 510], [560, 740]) + bars([60, 510], [400, 500]) + at(g) + at(a, 640), [GOODS, ASSIGN]); const cell = (x, y, w, h) => [x, y, w, h].join(' ') + ' re S '; await same([0, 1, 2].map(i => cell(60 + 150 * i, 640, 150, 40) + cell(60 + 150 * i, 600, 150, 40)).join('') + row(660, 'Item', 'Price', 'Days') + row(620, 'Goods', '10', '30'), ['Item | Price | Days', 'Goods | 10 | 30']); // text in a box; borders drawn cell by cell
  await same(cell(60, 600, 100, 40) + cell(200, 600, 100, 40) + at('Box one', 620, { x: 70 }) + at('Box two', 620, { x: 210 }), ['Box one', 'Box two']); // a drawing
  await same('60 760 m 510 760 l S 60 720 m 510 720 l S ' + [60, 290, 510].map(x => x + ' 500 m ' + x + ' 720 l S ').join('') + at(broken(GOODS, 30)) + at(broken(ASSIGN, 30), 700, { x: 320 }), [GOODS, ASSIGN]); // columns with a line between them
  const dots = '.'.repeat(40); await same(at(['Introduction ' + dots + ' 4', 'Fees ' + dots + ' 17', 'Name: ' + dots]), ['Introduction\t4', 'Fees\t17', 'Name: ' + dots]); await same(t + row(660, 'Fees ' + '.'.repeat(20), '7', 'x'), 'Fees | 7 | x'); // contents, and a blank to fill in
  await same(at(['The services that the supplier offers beside the delivery of', 'goods ' + dots + ' 12', 'Fees ' + dots + ' 17']), ['The services that the supplier offers beside the delivery of goods\t12', 'Fees\t17']);
});

// A table without borders: words begin at their column's left edge, figures end at its right one. A row is [date, what, sums…].
const ends = (t, edge, y) => t ? at(t, y, { x: edge - 5 * t.length }) : '', EDGES = [360, 450], PAGE = 'X'.repeat(92), sheetRow = ([date, what, ...sums], y, edges = EDGES) => (date && at(date, y)) + (what && at(what, y, { x: 130 })) + sums.map((t, i) => ends(t, edges[i], y)).join('');
const sheet = (rows, { top = 700, step = 24, edges } = {}) => rows.map((r, i) => sheetRow(r, top - step * i, edges)).join(''), HEAD = ['Date', 'What', 'Debit', 'Credit'], bank = (...refund) => [HEAD, ['1 May', 'Rent', '950', ''], ['3 May', 'Refund', ...refund], ['9 May', 'Salary', '', '2,100']];
test('pdf paragraphs: a table without borders shows which column an amount stands in', async () => {
  const [debit, credit] = [bank('500', ''), bank('', '500')], rent = '1 May\tRent\t950', salary = '9 May\tSalary\t|\t2,100', head = HEAD.join('\t');
  await same(sheet(debit), [head, rent, '3 May\tRefund\t500', salary]); await same(sheet(credit), [head, rent, '3 May\tRefund\t|\t500', salary]);
  const [p, q] = await Promise.all([debit, credit].map(l => read(sheet(l)))), M = E.compare(p, q); assert.equal(M.order.length, 1); assert.ok(!['space', 'typo'].includes(M.hunks[M.order[0]].cat)); // one change, and not of the kinds the normal view hides
  await same(sheet(debit.slice(1)), [rent, '3 May\tRefund\t500', salary]); await same(sheet(credit.slice(1)), [rent, '3 May\tRefund\t|\t500', salary]); // no headings
  await same(sheet([HEAD, debit[2]]), [head, '3 May\tRefund\t500']); await same(sheet([HEAD, credit[2]]), [head, '3 May\tRefund\t|\t500']); // nothing but headings to go by
  const four = { edges: [270, 330, 390, 450] }, names = ['', 'What', 'Paid', 'Due', 'Late', 'Left']; await same(sheet([names, ['', 'Rent', '', '', '', '950'], ['', 'Phone', '20', '', '30', ''], ['', 'Water', '', '40', '', '50']], four), ['What\tPaid\tDue\tLate\tLeft', 'Rent\t|\t|\t|\t950', 'Phone\t20\t|\t30', 'Water\t|\t40\t|\t50']); // several, and in the middle of a row
  await same(sheet([['', 'Rent', '950', '', '', ''], ['', 'Phone', '', '20', '', ''], ['', 'Water', '', '', '', '40']], four), ['Rent\t950', 'Phone\t|\t20', 'Water\t|\t|\t40']); // each row tells of another column
  await same(sheet([['', 'Rent', '1952', '20'], ['', 'Phone', '1998', '30'], ['', 'Water', '', '40']]), ['Rent\t1952\t20', 'Phone\t1998\t30', 'Water\t|\t40']); // amounts that could be years
  await same(sheet([['9 May', 'Salary', '', '2,100'], ['1 May', 'Rent', '950', '']]), [salary, rent]); // told by the row below
  await same(at('Rent', 700, { x: 130 }) + at('by hand', 700, { x: 200 }) + ends('950', 360, 700) + at('Phone', 676, { x: 130 }) + at('by post', 676, { x: 200 }) + ends('30', 450, 676), ['Rent\tby hand\t950', 'Phone\tby post\t|\t30']); // more words than figures, but no headings
  const grid = [120, 290, 370, 460].map(x => x + ' 620 m ' + x + ' 716 l S ').join('') + [290, 300].map(y => '72 ' + y + ' m 200 ' + y + ' l S ').join(''); await same(grid + sheet(credit) + at(PAGE, 500), [...HEAD, '1 May', 'Rent', '950', '3 May', 'Refund', '|\t500', '9 May', 'Salary', '|\t2,100', PAGE]); // lines between the columns, but none between the rows
  const box = [120, 290, 370, 460].map(x => x + ' 690 m ' + x + ' 714 l S ').join('') + [690, 714].map(y => '120 ' + y + ' m 460 ' + y + ' l S ').join(''); await same(box + sheet([['', 'Rent', '950', '20'], ['', 'Total', '', '20']]), ['Rent | 950 | 20', 'Total\t|\t20']); // the last line stands outside the borders
});

test('pdf paragraphs: the column of a value that is drawn apart from its row', async () => {
  const more = (sums, y, first = false) => { const label = at('3 May') + at(['Refund from the', 'landlord'], 700, { x: 130 }), values = sums.map((t, i) => ends(t, EDGES[i], y)).join(''); return sheet([HEAD, ['1 May', 'Rent', '950', '']], { top: 748 }) + (first ? values + label : label + values) + sheet([['9 May', 'Salary', '', '2,100']], { top: 664 }); }, top = ['Date\tWhat\tDebit\tCredit', '1 May\tRent\t950'], salary = '9 May\tSalary\t|\t2,100';
  for (const y of [700, 694, 688]) { const text = async sums => (await read(more(sums, y))).split('\n\n').slice(2).join('\n\n'); const [p, q] = [await text(['500', '']), await text(['', '500'])]; assert.ok(!p.includes('|\t500') && q.includes('|\t500'), y + ' ' + q); assert.equal(q.replace('|\t500', '500'), p); } // beside the first line of a label, its middle and its last
  await same(more(['', '500'], 700), [...top, '3 May\tRefund from the', 'landlord', '|\t500', salary]); await same(more(['', '500'], 700, true), [...top, '|\t500', '3 May\tRefund from the', 'landlord', salary]);
  const middle = sums => sheet([HEAD, ['1 May', 'Rent', '950', '']], { top: 760 }) + at('3 May') + at(['Refund from', 'the landlord', 'for the heating'], 712, { x: 130 }) + sums.map((t, i) => ends(t, EDGES[i], 700)).join(''); await same(middle(['500', '']), [...top, '3 May', 'Refund from', 'the landlord', 'for the heating', '500']); await same(middle(['', '500']), [...top, '3 May', 'Refund from', 'the landlord', 'for the heating', '|\t500']); // as web pages set it, the date beside the middle too
  const what = ['What', 'Rent', 'Phone', 'Water'], column = (l, edge) => l.map((t, i) => ends(t, edge, 700 - 24 * i)).join(''); await same(at(what, 700, { x: 130, step: 24 }) + column(['Debit', '950', '', '40'], 360) + column(['Credit', '20', '30'], 450) + at(PAGE, 500), [...what, 'Debit', '950', '// 40', 'Credit', '20', '30', PAGE]); // drawn column by column
  const many = ['Phone', ...'ABCDEFGHI'].map((t, i) => sheetRow(['', t, i ? String(20 + i) : ''], 700 - 24 * i)).join(''); await same(many + ends('500', 500, 700) + ends('600', 500, 676) + at(PAGE, 300), ['Phone', ...[...'ABCDEFGHI'].map((t, i) => t + '\t' + (21 + i)), '500', '600', PAGE]); // a list beside a long table, drawn after it
  const names = ['', 'Shift', 'Monday', 'Tuesday', 'Friday'], l = { x: [130, 220, 310, 400] }, days = rows => rows.map((r, i) => r.map((t, k) => t && at(t, 700 - 24 * i, { x: l.x[k] })).join('')).join(''); await same(days([names.slice(1), ['Early', 'Ann', 'Bo', 'Cy'], ['Late', '', 'Dan', ''], ['Night', '', '', 'Eve Hill']]), ['Shift\tMonday\tTuesday\tFriday', 'Early\tAnn\tBo\tCy', 'Late\t|\tDan', 'Night\t|\t|\tEve Hill']); // names
  await same(days([['Question', 'Yes', 'No', ''], ['Is it paid?', 'x', '', ''], ['Is it signed?', '', 'x', '']]), ['Question\tYes\tNo', 'Is it paid?\tx', 'Is it signed?\t|\tx']); // ticks
  await same(days([['Is it paid?', 'x', '', ''], ['Is it signed?', '', 'x', '']]), ['Is it paid?\tx', 'Is it signed?\t|\tx']); await same(at('Rent', 700, { x: 130 }) + at('paid', 700, { x: 220 }) + at('Phone', 676, { x: 130 }) + at('late', 676, { x: 310 }), ['Rent\tpaid', 'Phone\tlate']); // without headings: ticks tell of columns, two words don't
  const set = at('Shift', 700, { x: 130 }) + at('Monday', 700, { x: 245 }) + at('Tuesday', 700, { x: 335 }); await same(set + days([['', '', '', ''], ['Early', 'Ann', 'Bo', ''], ['Late', 'Cy', 'Dan', '']]), ['Shift\tMonday\tTuesday', 'Early\tAnn\tBo', 'Late\tCy\tDan']); // headings over the middle of words that begin at the left
});

test('pdf paragraphs: totals, lone amounts, currency signs and headings at another edge', async () => {
  const rows = [HEAD, ['1 May', 'Rent', '950', ''], ['9 May', 'Salary', '', '2,100']], text = ['Date\tWhat\tDebit\tCredit', '1 May\tRent\t950', '9 May\tSalary\t|\t2,100'], below = (...sums) => sums.map((t, i) => ends(t, EDGES[i], 628)).join('');
  await same(sheet(rows) + ends('Total', 290, 628) + below('950', ''), [...text, 'Total\t950']); await same(sheet(rows) + ends('Total', 290, 628) + below('', '950'), [...text, 'Total\t|\t950']); // its label stands elsewhere
  await same(sheet(rows) + below('950', ''), [...text, '|\t|\t950']); await same(sheet(rows) + below('', '950'), [...text, '|\t|\t|\t950']); // no label
  const years = sheet([['', 'Item', '2025', '2026'], ['', 'Rent', '900', '950']]); for (const [i, bars] of [[0, ''], [1, '|\t|\t']]) await same(years + at('(paid)', 664, { x: [345, 435][i] }), ['Item\t2025\t2026', 'Rent\t900\t950', bars + '(paid)']); // a note under a figure
  await same(sheet([HEAD, ['1 May', 'Rent', '', '950'], ['9 May', 'Salary', '', '2,100']]) + ends('Total', 290, 628) + below('', '3,050'), [text[0], '1 May\tRent\t|\t950', text[2], 'Total\t|\t3,050']); // only the headings tell of the other column
  await same(sheet(rows) + ends('Signed:', 290, 628) + ends('Ann Hill', 450, 628), [...text, 'Signed:\tAnn Hill']); await same(sheet(rows) + at('Page', 628, { x: 300 }) + at('7', 628, { x: 405 }), [...text, 'Page\t7']); // words, and a figure in no column, are no totals
  const odd = at('Paid on', 652, { x: 150 }) + ends('12', 360, 652) + at('of the month', 652, { x: 390 }); await same(sheet([['', 'Rent', '', '950'], ['', 'Phone', '', '30']]) + odd + ends('Total', 290, 628) + below('', '980'), ['Rent\t950', 'Phone\t30', 'Paid on\t12\tof the month', 'Total\t980']); await same(at('Section', 700, { x: 200 }) + at('12', 700, { x: 320 }) + ends('of the act', 450, 700) + ends('Total', 290, 676) + ends('980', 450, 676), ['Section\t12\tof the act', 'Total\t980']); // words and figures that are no table
  const sign = (y, ...x) => x.map(x => at('$', y, { x })).join(''); await same(sheet([['', 'What', 'Debit', 'Credit']]) + at('Rent', 676, { x: 130 }) + sign(676, 300) + ends('950', 360, 676) + sign(676, 390) + ends('20', 450, 676) + sheet([['', 'Phone', '', '30'], ['', 'Water', '40', '']], { top: 652 }) + at('Garage', 604, { x: 130 }) + sign(604, 390) + ends('70', 450, 604), ['What\tDebit\tCredit', 'Rent\t$\t950\t$\t20', 'Phone\t|\t30', 'Water\t40', 'Garage\t|\t$\t70']); // a sign at the left edge belongs to its figure
  const two = at('Item', 700, { x: 130 }) + at('2025', 700, { x: 300 }) + at('2026', 700, { x: 390 }); await same(two + sheet([['', 'Rent', '900', '950'], ['', 'Phone', '', '30']], { top: 676 }), ['Item\t2025\t2026', 'Rent\t900\t950', 'Phone\t|\t30']); // years as headings
  const set = at('What', 700, { x: 130 }) + ['Paid', 'Due', 'Late', 'Left'].map((t, i) => at(t, 700, { x: 250 + 60 * i })).join(''); await same(set + sheet([['', 'Rent', '', '20', '', '50']], { top: 676, edges: [295, 355, 415, 475] }), ['What\tPaid\tDue\tLate\tLeft', 'Rent\t|\t20\t|\t50']); // each empty column once
  const heads = at('What', 700, { x: 130 }) + at('Debit', 700, { x: 300 }) + at('Credit', 700, { x: 390 }); await same(heads + sheet([['', 'Rent', '950', '20'], ['', 'Phone', '30', ''], ['', 'Water', '', '40']], { top: 676 }), ['What\tDebit\tCredit', 'Rent\t950\t20', 'Phone\t30', 'Water\t|\t40']); // over the left edge of figures that end at the right one
  await same(at('What', 700, { x: 130 }) + at('Price', 700, { x: 300 }) + sheet([['', 'Rent', '', '950'], ['', 'Phone', '', '30']], { top: 676 }), ['What\tPrice', 'Rent\t950', 'Phone\t30']); // one column of them has nothing to skip
  await same(at('What', 700, { x: 190 }) + ends('Price', 450, 700) + sheet([['', 'Rent', '', '950'], ['', 'Phone', '', '30']], { top: 676 }), ['What\tPrice', 'Rent\t950', 'Phone\t30']); // set over the middle of its words
  await same(heads + sheet([['', 'Rent', '950', '20'], ['', 'Phone', '30', '']], { top: 676 }) + ends('Total', 290, 628) + ends('980', 450, 628), ['What\tDebit\tCredit', 'Rent\t950\t20', 'Phone\t30', 'Total\t|\t980']); // a total under such headings
  const bits = { edges: [270, 330] }; await same(sheet([['', 'byte four', '15', '20'], ['', 'byte five', '16', '30']], bits) + at('M', 676, { x: 200 }) + ends('Identifier', 330, 652), ['byte four\t|\t15\t20', 'byte five\tM\t16\t30', 'Identifier']); // a caption is no note under a figure
  const near = { edges: [330, 360] }; await same(sheet([['', 'Rent', '1,950', '1,20'], ['', 'Phone', '', '30'], ['', 'Water', '2,940', '1,50']], near), ['Rent\t1,950 1,20', 'Phone\t|\t30', 'Water\t2,940 1,50']); // columns that nearly touch
});

test('pdf paragraphs: headings that come back on every page tell of its columns too', async () => {
  const names = ['Rent', 'Phone', 'Water'], pages = k => names.map((t, i) => sheet([HEAD], { top: 760 }) + sheet([[i + 1 + ' May', t, ...(k === i ? ['', '50'] : ['50', ''])]], { top: 722 }) + at([...a, 'Page text ' + 'abc'[i] + '.'], 600)), rows = k => names.flatMap((t, i) => [i + 1 + ' May\t' + t + (k === i ? '\t|\t50' : '\t50'), ASSIGN, 'Page text ' + 'abc'[i] + '.']);
  await same(pages(-1), [HEAD.join('\t'), ...rows(-1)]); await same(pages(1), [HEAD.join('\t'), ...rows(1)]);
  await same([1, 2, 3].map(n => at('Bank', 740, { x: 130 }) + ends(n + '/3', 450, 740) + sheet([['', names[n - 1], '950', ''], ['', 'Salary', '', '2,100']], { top: 704 }) + at([...a, 'Page text ' + 'abc'[n - 1] + '.'], 600)), ['Bank\t#/#', ...names.flatMap((t, i) => [t + '\t950', 'Salary\t|\t2,100', ASSIGN, 'Page text ' + 'abc'[i] + '.'])]); // and a header stays as it is
});

test('pdf paragraphs: a browser names the cells of a table, but not the empty ones', async () => {
  // rows of [id, words, commands]; full: the file names the empty cells too, as Word does; wide: a cell over two columns
  const file = (rows, { full = false, wide = '' } = {}) => { const up = { T: ['Table', 'x0', rows.map((_, i) => 'r' + i)] }, list = []; rows.forEach((r, i) => { const kids = []; r.forEach((t, k) => { const id = 'c' + i + '-' + k; if (!t && !full) return; kids.push(id); up[id] = ['TD', 'r' + i, null, id === wide ? '/A<</O/Table/ColSpan 2>>' : '']; if (t) list.push(['TD', id, k < 2 ? at(t, 700 - 24 * i, { x: [72, 130][k] }) : ends(t, EDGES[k - 2], 700 - 24 * i)]); }); up['r' + i] = ['TR', 'T', kids]; }); return tagged([list], up); };
  const say = async (rows, want, o) => { const [p, more] = file(rows, o); await same(p, want, more); }, top = ['Date | What | Debit | Credit', '1 May | Rent | 950'], end = '9 May | Salary |  | 2,100';
  for (const full of [false, true]) { await say(bank('500', ''), [...top, '3 May | Refund | 500', end], { full }); await say(bank('', '500'), [...top, '3 May | Refund |  | 500', end], { full }); }
  await say([HEAD, ['1 May', 'Rent', '950', '20'], ['Total', '', '', '30']], [...top.slice(0, 1), '1 May | Rent | 950 | 20', 'Total |  |  | 30']); await say([HEAD, ['1 May', 'Rent', '950', '20'], ['Total', '', '', '30']], [...top.slice(0, 1), '1 May | Rent | 950 | 20', 'Total |  |  | 30'], { wide: 'c2-0' }); // the same amount stays under Credit when the label is wider
  const wideRow = (i, l) => l.flatMap((t, k) => t ? [['TD', 'm' + i + '-' + k, k ? ends(t, 130 + 36 * k, 700 - 24 * i) : at(t, 700 - 24 * i)]] : []), months = [['What', ...'ABCDEFGHIJK'], ['Rent', ...Array.from({ length: 11 }, (_, i) => String(10 + i))], ['Tax', ...Array.from({ length: 11 }, (_, i) => i === 8 ? '' : String(30 + i))]], ids = months.map((l, i) => l.flatMap((t, k) => t ? ['m' + i + '-' + k] : []));
  await same(...((([q, more]) => [q, ['What | A | B | C | D | E | F | G | H | I | J | K', 'Rent | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20', 'Tax | 30 | 31 | 32 | 33 | 34 | 35 | 36 | 37 |  | 39 | 40'], more])(tagged([months.flatMap((l, i) => wideRow(i, l))], { T: ['Table', 'x0', ['s0', 's1', 's2']], ...Object.fromEntries(ids.flatMap((l, i) => [['s' + i, ['TR', 'T', l]], ...l.map(id => [id, ['TD', 's' + i]])])) })))); // a column for each month
  const [m, mo] = tagged([months.flatMap((l, i) => wideRow(i, l)).map(([, id, c]) => ['P', id, c])]); assert.deepEqual((await read(m, mo)).split('\n\n').slice(-4), ['36', '37', '|\t39', '40']); // and each piece a paragraph of its own
  const [p, o] = tagged([bank('', '500').flatMap((r, i) => r.flatMap((t, k) => t ? [['P', 'p' + i + '-' + k, k < 2 ? at(t, 700 - 24 * i, { x: [72, 130][k] }) : ends(t, EDGES[k - 2], 700 - 24 * i)]] : []))]); assert.deepEqual((await read(p, o)).split('\n\n').slice(-7), ['950', '3 May', 'Refund', '|\t500', '9 May', 'Salary', '|\t2,100']); // each piece a paragraph of its own
});

// A table as Edge and Firefox write it: they leave the empty cells out, but for headings, and a cell names its heading (h0, h1, …). A cell is its words, or
// { t, span: over so many columns, x: its left edge, note: a second line, of: the headings it names, scope: 'Column' or 'Row' for a heading }.
const webTable = (rows, { names = true, up: above = {}, parts = false } = {}) => {
  const up = { T: ['Table', 'x0', rows.map((_, i) => 'r' + i)], ...above }, list = [];
  rows.forEach((r, i) => {
    const kids = []; let k = 0;
    for (const v of r) {
      const { t, span = 1, x, note, scope = names && !i ? 'Column' : '', of = names ? ['h' + k] : [], id: own = scope === 'Column' ? 'h' + k : '' } = typeof v === 'string' ? { t: v } : v, id = 'c' + i + '-' + k, edge = k < 2 ? [72, 130][k] : EDGES[k - 2], right = k > 1, left = s => x ?? edge - (right ? 5 * s.length : 0); k += span; if (!t && !scope) continue;
      kids.push(id); up[id] = [scope ? 'TH' : 'TD', 'r' + i, null, (t ? '/K[0]' : '') + (own && '/ID(' + own + ')') + '/A[<</O/Table/ColSpan ' + span + '>><</O/Table/' + (scope ? 'Scope/' + scope : 'Headers[' + of.map(h => '(' + h + ')').join('') + ']') + '>>]'];
      if (t) list.push(['TD', id, at(t, 700 - 24 * i, { x: left(t) }) + (note ? at(note, 688 - 24 * i, { x: left(note) }) : '')]);
    }
    up['r' + i] = ['TR', parts ? i ? 'B' : 'H' : 'T', kids];
  });
  if (parts) Object.assign(up, { H: ['THead', 'T'], B: ['TBody', 'T'] }); return tagged([list], up);
}, tells = async (rows, paras, warnings = 0, o = {}) => { const [p, more] = webTable(rows, o); await says(p, paras, warnings, more); };
test('pdf paragraphs: a cell stands in the column of the heading it names', async () => {
  const top = 'Date | What | Debit | Credit', rent = ['1 May', 'Rent', '950', '20'], first = '1 May | Rent | 950 | 20', total = { t: 'Total', span: 2 };
  await tells([HEAD, rent, [total, '980', '']], [top, first, 'Total |  | 980']); await tells([HEAD, rent, [total, '', '980']], [top, first, 'Total |  |  | 980']); // a label over two columns
  const some = { t: '500', note: 'pending' }; await tells([HEAD, ['3 May', 'Refund', some, '']], [top, '3 May | Refund | 500 pending']); await tells([HEAD, ['3 May', 'Refund', '', some]], [top, '3 May | Refund |  | 500 pending']); // a note under the amount
  const blank = ['', 'Debit', 'Credit'].map((t, k) => ({ t, x: [72, 200, 300][k] })), value = (t, k) => ({ t, x: [0, 200, 300][k] }); await tells([blank, ['Rent', value('950', 1), '']], [' | Debit | Credit', 'Rent | 950']); await tells([blank, ['Rent', '', value('950', 2)]], [' | Debit | Credit', 'Rent |  | 950']); // a heading without words
  const apart = [{ t: 'What', x: 140 }, { t: 'Debit', x: 200 }, { t: 'Credit', x: 300 }]; await tells([apart, ['Rent', value('950', 1), '']].map((r, i) => i ? [r[0], { t: '950', x: 280 }, ''] : r), ['What | Debit | Credit', 'Rent | 950']); await tells([apart, ['Rent', '', { t: '950', x: 380 }]], ['What | Debit | Credit', 'Rent |  | 950']); // headings that stand beside their columns
  const col = t => ({ t, scope: 'Column' }), two = [[{ t: 'What', id: 'h0' }, { t: 'Amount', span: 2, x: 330, id: 'both' }], ['', { ...col('Debit'), x: 300, id: 'debit' }, { ...col('Credit'), x: 400, id: 'credit' }]], under = (t, x, id) => ({ t, x, of: ['both', id] }); await tells([...two, ['Rent', '', under('950', 410, 'credit')]], ['What | Amount', ' | Debit | Credit', 'Rent |  | 950']); // headings in two rows
  await tells([[{ t: 'What', id: 'h0' }, { t: 'Amount', span: 2, x: 330, id: 'both' }], ['Rent', under('950', 300), ''], ['Fee', '', under('20', 400)]], ['What | Amount', 'Rent | 950', 'Fee |  | 20'], 1); // one heading over two columns: here only the places tell
  await tells([['Flat', 'What', 'Debit', 'Credit'], ['Two', 'Rent', '950', ''], ['', 'Refund', '', '500']], ['Flat | What | Debit | Credit', 'Two | Rent | 950', ' | Refund |  | 500']); // a cell over several rows, as in a Word file
  const row = t => ({ t, scope: 'Row', id: t, x: 72 }), of = (t, k, r) => ({ t, x: 200 + 100 * k, of: [r, 'h' + (k + 1)] }); await tells([[{ t: 'What', x: 72 }, { t: 'Debit', x: 200 }, { t: 'Credit', x: 300 }], [row('Rent'), of('950', 0, 'Rent'), ''], [row('Salary'), '', of('20', 1, 'Salary')]], ['What | Debit | Credit', 'Rent | 950', 'Salary |  | 20']); // rows with headings of their own
  const back = (...l) => l.map((t, k) => ({ t, x: 400 - 100 * k })); await tells([back('What', 'Debit', 'Credit'), back('Rent', '', '950'), back('Phone', '20', '')], ['What | Debit | Credit', 'Rent |  | 950', 'Phone | 20']); // from right to left
  const long = { t: 'Refund for the heating of last winter', x: 72 }; await tells([blank, [long, '', value('500', 2)]], [' | Debit | Credit', long.t + ' |  | 500']); // words that run over into an empty column
  // The five fields below this table have nothing to do with its named columns.
  const fields = [0, 1, 2, 3, 4].map(i => '<</Type/Annot/Subtype/Widget/FT/Tx/Rect[72 ' + (300 - 30 * i) + ' 200 ' + (314 - 30 * i) + ']>>');
  for (const n of [4, 5]) for (const credit of [false, true]) {
    const [p, o] = webTable([HEAD, ['3 May', 'Refund', ...credit ? ['', '500'] : ['500', '']]]);
    await says({ ...p[0], more: p[0].more + '/Annots[' + fields.slice(0, n).join('') + ']' }, [top, '3 May | Refund | ' + (credit ? ' | ' : '') + '500'], 0, o);
  }
});

test('pdf paragraphs: widening a label moves the payment to the next named column', async () => {
  const head = ['Item', 'Debit', 'Credit'], title = 'Item | Debit | Credit';
  await tells([head, ['Rent', '500', '']], [title, 'Rent | 500']);
  await tells([head, [{ t: 'Rent', span: 2, of: ['h0', 'h1'] }, '500']], [title, 'Rent |  | 500']);
  await tells([head, ['Rent', '', '500']], [title, 'Rent |  | 500']);
});

test('pdf paragraphs: a table whose cells name no heading goes by where they stand', async () => {
  const plain = { names: false }, cell = (t, x) => ({ t, x }), right = (t, edge) => ({ t, x: edge - 5 * t.length }), items = l => l.map((k, i) => ['Item ' + i, ...[0, 1].map(j => j === k ? right(String(100 + i), 300 + 80 * j) : '')]);
  await tells(items([1, 0, 1, 0]), ['Item 0 |  | 100', 'Item 1 | 101', 'Item 2 |  | 102', 'Item 3 | 103'], 0, plain); await tells(items([0, 0, 1, 1]).map(r => r.map(v => v.t ? { ...v, t: 'abcd'[v.t % 4] + 'nn' } : v)), ['Item 0 | ann', 'Item 1 | bnn', 'Item 2 |  | cnn', 'Item 3 |  | dnn'], 0, plain); // all rows as long, and words
  await tells(items([0, 0, 0]), ['Item 0 | 100', 'Item 1 | 101', 'Item 2 | 102'], 0, plain); await tells([...items([0, 0]), ['Item 2', '', right('102', 380)]], ['Item 0 | 100', 'Item 1 | 101', 'Item 2 |  | 102'], 1, plain); // one column; one value in a column of its own could have more before it
  const heads = [cell('Debit', 200), cell('Credit', 300), cell('Fee', 400)]; await tells([['', ...heads], ['Rent', cell('950', 200), cell('20', 300), '']], [' | Debit | Credit | Fee', 'Rent | 950 | 20'], 0, plain); await tells([['', ...heads], ['Rent', cell('950', 200), '', cell('20', 400)]], [' | Debit | Credit | Fee', 'Rent | 950 |  | 20'], 0, plain); // as many cells as headings, but others
  const far = [cell('What', 72), cell('Debit', 200), cell('Credit', 300)], say = ['What | Debit | Credit', 'Rent | 950', 'Salary |  | 20']; await tells([far, ['Rent', cell('950', 270), ''], ['Salary', '', cell('20', 375)]], say, 0, plain); // headings at the left edge, figures at the right one
  await tells([far, ['Rent', cell('950', 270), cell('20', 375)], ['Salary', cell('30', 275), cell('40', 375)]], ['What | Debit | Credit', 'Rent | 950 | 20', 'Salary | 30 | 40'], 0, plain); await tells([far, ['Rent', cell('950', 270), ''], ['Phone', cell('20', 275), '']], ['What | Debit | Credit', 'Rent | 950', 'Phone | 20'], 1, plain); // nothing under Credit: then they could be its own
  const wide = (t, x) => ({ t, x, span: 2 }), after = [cell('What', 72), cell('Debit', 270), cell('Credit', 370)]; await tells([after, ['Rent', cell('950', 200), cell('20', 300)], ['Phone', cell('30', 200), cell('40', 300)]], ['What | Debit | Credit', 'Rent | 950 | 20', 'Phone | 30 | 40'], 1, plain); // figures to the left of their headings, or a heading is left out
  await tells([after, ['Rent', cell('950', 200), cell('20', 300)], ['Phone', wide('12 a month', 200)], [wide('Total', 72), cell('60', 300)]], ['What | Debit | Credit', 'Rent | 950 | 20', 'Phone | 12 a month', 'Total |  | 60'], 1, plain); await tells([[cell('What', 150), cell('Debit', 200)], ['Rent', cell('950', 200)], ['Phone', cell('20', 200)]], ['What | Debit', 'Rent | 950', 'Phone | 20'], 0, plain); // complete, with cells over two columns, and with the first heading beside its words
  await tells([[cell('What', 72), cell('State', 230)], ['Rent', cell('paid', 200)], ['Phone', cell('open', 200)], [cell('Total', 120), cell('all', 200)]], ['What | State', 'Rent | paid', 'Phone | open', 'Total | all'], 1, plain); await tells([[cell('What', 72), cell('State', 200)], ['Rent', cell('paid', 200)], [cell('Total', 120), cell('all', 200)]], ['What | State', 'Rent | paid', 'Total | all'], 0, plain); // a complete table whose heading, or a label, is set otherwise
  const [ann, dan, eve] = [['Ann', 200], ['Dan', 300], ['Eve', 200]].map(l => cell(...l)); await tells([['Early', ann, ''], ['Late', '', dan]], ['Early | Ann', 'Late | Dan'], 1, plain); await tells([['Early', ann, ''], ['Late', '', dan], ['Night', eve, cell('Cy', 300)]], ['Early | Ann', 'Late |  | Dan', 'Night | Eve | Cy'], 0, plain); await tells([['Early', ann, ''], ['Late', '', dan, cell('Cy', 400)]].map(r => [r[0], ...r.slice(1)]), ['Early | Ann', 'Late |  | Dan | Cy'], 1, plain); // words without headings, where the first row could be some
  const shift = t => ({ t, scope: 'Row', id: t, x: 72 }); await tells([[shift('Early'), ann, ''], [shift('Late'), '', dan]], ['Early | Ann', 'Late |  | Dan'], 1, plain); // rows with headings, but no columns
  await tells([far, ['Rent', cell('950', 200), cell('20', 300)], [wide('see below', 72), cell('30', 300)], ['', wide('by hand', 300)]], ['What | Debit | Credit', 'Rent | 950 | 20', 'see below |  | 30', ' | by hand'], 0, plain); // cells over two columns
  await tells([far, ['Rent', cell('950', 200), cell('20', 300)], [{ t: 'Refund for the heating of last winter', x: 72 }, '', cell('30', 300)], ['Phone', cell('40', 200), '']], ['What | Debit | Credit', 'Rent | 950 | 20', 'Refund for the heating of last winter |  | 30', 'Phone | 40'], 0, plain); await tells([[{ t: 'Refund for the heating of last winter', x: 72 }, '', cell('30', 300)], ['', cell('950', 200), cell('20', 300)], ['Phone', cell('40', 200), '']], ['Refund for the heating of last winter |  | 30', ' | 950 | 20', 'Phone | 40'], 0, plain); // words that run over into an empty column
  await tells([far, ['Rent', cell('950', 270), cell('20', 375)]].map(r => r.map(v => v.t ? { ...v, id: 'own' + v.t } : v)), ['What | Debit | Credit', 'Rent | 950 | 20'], 0, plain); // cells with names that no other cell mentions
  await tells([['Rent ', '', cell('950', 300)], ['Phone', cell('20', 200), ''], ['Fee', cell('30', 200), cell('40', 300)]], ['Rent |  | 950', 'Phone | 20', 'Fee | 30 | 40'], 0, plain); // one cell ends with a space
  await tells([['Rent', cell('950', 200), ''], ['Phone', '', cell('20', 300)], ['Fee', '', cell('30', 300)]], ['Rent | 950', 'Phone |  | 20', 'Fee |  | 30'], 1, plain); await tells([[cell('What', 72), cell('Net', 200)], ['Rent', cell('1,950', 200), ''], ['Phone', '', cell('20', 300)]], ['What | Net', 'Rent | 1,950', 'Phone |  | 20'], 1, plain); // a first row that is no heading, and a column without one
  const [p, o] = webTable([['Rent', '', cell('950', 300)], ['Phone', cell('20', 200), '']], { names: false, up: { r0: ['TR', 'x0'], r1: ['TR', 'x0'] } }); for (const k of [0, 1]) o.objects = Object.fromEntries(Object.entries(o.objects).map(([n, s]) => [n, s.replace(/^<<\/S\/Table/, '<</S/Div')])); await says(p, ['Rent |  | 950', 'Phone | 20'], 1, o); // rows without a table
  await tells([far, ['Rent', cell('950', 200), ''], ['Phone', cell('20', 200), '']], ['What | Debit | Credit', 'Rent | 950', 'Phone | 20'], 0, { names: false, parts: true }); await tells([far, ['Rent', '', cell('950', 300)], ['Phone', '', cell('20', 300)]], ['What | Debit | Credit', 'Rent |  | 950', 'Phone |  | 20'], 0, { names: false, parts: true }); // a head and a body
  const turned = 'BT /F2 10 Tf 0 1 -1 0 130 690 Tm (Debit) Tj ET ', [q, qo] = webTable([[cell('What', 72), cell('Debit', 200), cell('Credit', 300)], ['Rent', cell('950', 200), ''], ['Phone', '', cell('20', 300)], ['Fee', cell('30', 200), cell('40', 300)]], plain); q[0].c = q[0].c.replace(at('Debit', 700, { x: 200 }), turned); await says(q, ['What | Debit | Credit', 'Rent | 950', 'Phone |  | 20', 'Fee | 30 | 40'], 0, qo); // a heading on its side
});

test('pdf paragraphs: columns under a grouped heading agree with the Word grid', async () => {
  // A Word export can put the continuing headings first in the second row.
  // Its subheadings and the values below say which columns they occupy.
  const readHeader = async (atRight, subheading) => {
    const up = { T: ['Table', 'x0', ['top', 'sub', 'body']], top: ['TR', 'T', ['a', 'b']],
      sub: ['TR', 'T', ['blank', 'x', 'y']], blank: ['TD', 'sub', []], body: ['TR', 'T', ['p', 'q', 'r']] };
    const cells = [];
    const cell = (id, title, row, value, x, y) => {
      const kind = title ? 'TH' : 'TD';
      up[id] = [kind, row];
      cells.push([kind, id, at(value + ' ', y, { x })]);
    };
    cell('a', true, 'top', 'Identifier', 72, 700); cell('b', true, 'top', 'Name', 180, 700);
    cell('x', subheading, 'sub', 'Dec', atRight ? 180 : 72, 676);
    cell('y', false, 'sub', 'Hex', atRight ? 216 : 104, 676);
    cell('p', false, 'body', '5', 72, 652); cell('q', false, 'body', '0x05', 104, 652);
    cell('r', false, 'body', 'Version', 180, 652);
    const [pages, options] = tagged([cells], up);
    return read(pages, options);
  };
  assert.equal(await readHeader(false, true), 'Identifier |  | Name\n\nDec | Hex\n\n5 | 0x05 | Version');
  for (const [right, title] of [[true, true], [false, false]]) {
    assert.equal(await readHeader(right, title), 'Identifier | Name\n\n | Dec | Hex\n\n5 | 0x05 | Version');
  }
});

test('pdf paragraphs: programs that name the empty cells too leave none out', async () => { // and a drawing with hundreds of columns is no table
  await tells([Array.from({ length: 400 }, (_, k) => ({ t: 'a', x: 20 + 1.4 * k })), [{ t: 'b', x: 20 + 1.4 * 5 }, { t: 'c', x: 20 + 1.4 * 9 }]], [Array(400).fill('a').join(' | '), 'b | c'], 0, { names: false });
  const all = (rows, word) => { const up = { T: ['Table', 'x0', rows.map((_, i) => 'r' + i)] }, pages = []; rows.forEach((r, i) => { up['r' + i] = ['TR', 'T', r.map((_, k) => 'c' + i + '-' + k)]; r.forEach(([t, x, page = 0], k) => { const id = 'c' + i + '-' + k; up[id] = ['TD', 'r' + i, t || word ? null : []]; if (t || word) (pages[page] = pages[page] || []).push(['TD', id, (t && at(t, 700 - 24 * i, { x })) + (word ? at(' ', 700 - 24 * i, { x: x + 5 * t.length }) : '')]); }); }); return tagged(pages, up); };
  const sheet = async (rows, paras, word) => { const [p, o] = all(rows, word); await says(p, paras, 0, o); };
  await sheet([[['What', 72], ['Net', 200], ['Gross', 300]], [['Rent', 72], ['950', 230], ['990', 330]], [['Phone', 72], ['20', 200], ['', 0]], [['Fee', 72], ['', 0], ['30', 335]]], ['What | Net | Gross', 'Rent | 950 | 990', 'Phone | 20', 'Fee |  | 30']); // Excel, with a figure set to the left
  await sheet([[['What', 72], ['Net', 200], ['Gross', 72, 1]], [['Refund for it', 72], ['950', 200], ['1,050.00', 80, 1]], [['Fee', 72], ['30', 200], ['3,650.00', 80, 1]]], ['What | Net | Gross', 'Refund for it | 950 | 1,050.00', 'Fee | 30 | 3,650.00']); // a wide sheet goes on on a page beside it
  await sheet([[['What', 72], ['Net', 200], ['Gross', 300]], [['Rent', 72], ['950', 200], ['990', 300]], [['Total', 72], ['990', 300]]], ['What | Net | Gross', 'Rent | 950 | 990', 'Total | 990'], true); // Word doesn't say that a cell is wide
  const HEB = ['שכירות', 'החזר'], u = uni(HEB.join('')), heb = (t, y) => words(codes(Array.from(t).reverse().join('')), 500 - 10 * t.length, y, 10, 'F4') + at(' ', y, { x: 494 - 10 * t.length }), sum = (t, x, y) => at(t, y, { x }) + at(' ', y, { x: x - 6 }), up = { T: ['Table', 'x0'], r0: ['TR', 'T', ['a', 'b', 'c']], r1: ['TR', 'T', ['d', 'e']], ...Object.fromEntries([...'abcde'].map((k, i) => [k, ['TD', i < 3 ? 'r0' : 'r1', null, '/K[0]']])) };
  const [p, o] = tagged([[['TD', 'a', heb(HEB[0], 700)], ['TD', 'b', sum('950', 300, 700)], ['TD', 'c', sum('990', 200, 700)], ['TD', 'd', heb(HEB[1], 676)], ['TD', 'e', sum('990', 200, 676)]]], up); await says(p, [HEB[0] + ' | 950 | 990', HEB[1] + ' | 990'], 0, { ...o, fonts: u.fonts, objects: { ...o.objects, ...u.objects } }); // read from the right, the space at the end stands at the left
});

test('pdf paragraphs: a table whose rows are named, but not its cells', async () => {
  const bare = (rows, up = {}) => tagged([rows.flatMap((r, i) => r.flatMap(([t, x], k) => t ? [['Span', 's' + i + '-' + k, at(t, 700 - 24 * i, { x })]] : []))], { T: ['Table', 'x0'], ...Object.fromEntries(rows.flatMap((r, i) => [['r' + i, ['TR', 'T', r.flatMap(([t], k) => t ? ['s' + i + '-' + k] : [])]], ...r.map((_, k) => ['s' + i + '-' + k, ['Span', 'r' + i]])])), ...up });
  const list = k => [[['What', 72], ['Debit', 200], ['Credit', 300]], [['Rent', 72], ['950', 200], ['20', 300]], [['Refund', 72], [k ? '' : '500', 200], [k ? '500' : '', 300]]], head = ['What\tDebit\tCredit', 'Rent\t950\t20'];
  for (const k of [0, 1]) { const [p, o] = bare(list(k)); await says(p, [...head, 'Refund\t' + (k ? '|\t' : '') + '500'], 0, o); }
  for (const k of [0, 1]) { const [p, o] = bare(list(k).map(r => r.map(([t, x]) => [t, x + 100]))); await says({ ...p[0], c: bars([60, 160, 500], [630, 720]) + p[0].c + at('Example', 700, { x: 70 }) }, 'Example | ' + [...head, 'Refund\t' + (k ? '|\t' : '') + '500'].join(' '), 0, o); } // in a cell that only borders show
  await says(bars([60, 160, 300], [600, 660, 720]) + at('What', 700, { x: 70 }) + at('State', 700, { x: 230 }) + at('Rent', 640, { x: 70 }) + at('paid', 640, { x: 170 }), ['What | State', 'Rent | paid']); // borders need no other help
  const [p, o] = bare(list(1), { T: ['Table', 'C'], C: ['TD', 'R', null], R: ['TR', 'O', ['N', 'C']], N: ['TD', 'R'], O: ['Table', 'x0'] }); p[0].c += '/P <</MCID 99>> BDC EMC '; await says(p, [...head, 'Refund\t|\t500'], 0, o); // inside a cell of another table
});

test('pdf paragraphs: no bars where nothing is left empty', async () => {
  const entry = (no, t, page, i, x = 72) => at(no, 700 - 14 * i, { x }) + at(t, 700 - 14 * i, { x: x + 25 }) + ends(page, 500, 700 - 14 * i); await same(entry('1', 'Fees', '4', 0) + entry('1.1', 'Prices of the goods', '5', 1, 97) + entry('1.2', 'Payment', '7', 2, 97) + entry('2', 'Delivery', '9', 3) + entry('2.1', 'Places', '10', 4, 97), ['1\tFees\t4', '1.1 Prices of the goods\t5', '1.2 Payment\t7', '2\tDelivery\t9', '2.1 Places\t10']); // a contents list with two levels
  const rows = [['', 'Rent', '', '950'], ['', 'Phone', '', '30']], plain = ['Rent\t950', 'Phone\t30'], foot = y => at('Agreement', y, { x: 130 }) + at('Copyright the parties', y, { x: 220 }) + ends('Page 1', 450, y); await same(sheet(rows) + foot(652), [...plain, 'Agreement\tCopyright the parties\tPage 1']); // what stands below is no heading
  const other = sheet([['', 'Flat', '20', '40'], ['', 'House', '50', '60']], { top: 772 }); const text = 'x'.repeat(76), cents = rows.map(([d, w, p, q]) => [d, w, p, q + '.00']); await same(other + at(text, 724) + sheet(cents), ['Flat\t20\t40', 'House\t50\t60', text, 'Rent\t950.00', 'Phone\t30.00']); await same(other + sheet(rows, { top: 706 }), ['Flat\t20\t40', 'House\t50\t60', ...plain]); // another table, above a line of text or further away
  await same(at(broken(GOODS, 30)) + at(broken(ASSIGN, 30), 700, { x: 320 }), [GOODS, ASSIGN]); // two columns of text
  await same(sheet([['', 'Flat', '20', '40']], { edges: [300, 447] }).replace(/130 700 Td/, '133 700 Td') + sheet([['', 'Rent', '', '95']], { top: 676 }), ['Flat\t20\t40', 'Rent\t95']); // columns three points beside these
  const dots = at('1', 700) + at('Fees', 700, { x: 97 }) + ends('4', 500, 700) + at('1.1', 686, { x: 97 }) + at('Prices', 686, { x: 122 }) + at('.'.repeat(44), 686, { x: 180 }) + ends('5', 500, 686); await same(dots, ['1\tFees\t4', '1.1 Prices\t5']); await same(at('2') + at('Page', 700, { x: 100 }) + ends('9', 450, 700) + ['2.1', '2.2'].map((t, i) => at(t, 676 - 24 * i, { x: 130 }) + at('Font names', 676 - 24 * i, { x: 180 }) + ends(String(10 + i), 450, 676 - 24 * i)).join(''), ['2\tPage\t9', '2.1\tFont names\t10', '2.2\tFont names\t11']); // contents lists with dots, and with numbers set in
  await same(sheet([['', 'Rent', '900', '950']]) + ends('2', 450, 693), ['Rent\t900\t950', '2']); // a figure of a formula, no line apart
  await same(['1', '2'].map((t, i) => at(t, 700 - 24 * i) + at('In the ' + ['first', 'second'][i] + ' schedule', 700 - 24 * i, { x: 100 })).join('') + at('63D', 652, { x: 140 }) + at('An offence under any section of the act', 652, { x: 180 }) + at('2023\x97', 640, { x: 180 }), ['1\tIn the first schedule', '2\tIn the second schedule', '63D\tAn offence under any section of the act', '2023\u2014']); // the end of a paragraph
  await same(at('(1)') + at('The act applies from', 700, { x: 97 }) + ends('2027', 420, 700) + at('(2)', 676) + at('A provider has to say so in', 676, { x: 97 }) + at('2012', 652, { x: 97 }), ['(1) The act applies from\t2027', '(2) A provider has to say so in', '2012']); // the end of a paragraph
  const wide = 'The rent is due on the first day of the month.'.split(' '); let x = 72; const stretched = wide.map(w => { const c = at(w, 724, { x }); x += 5 * w.length + 10; return c; }).join(''); await same(stretched + at('The rent', 700) + ends('950', 450, 700), [wide.join(' '), 'The rent\t950']); // words set wide apart
  await same({ c: sheet(bank('', '500')), more: '/Annots[' + [0, 1, 2, 3, 4].map(i => '<</Type/Annot/Subtype/Widget/FT/Tx/Rect[72 ' + (300 - 30 * i) + ' 200 ' + (314 - 30 * i) + ']>>').join('') + ']' }, ['Date\tWhat\tDebit\tCredit', '1 May\tRent\t950', '3 May\tRefund\t|\t500', '9 May\tSalary\t|\t2,100']); // the fields below the table do not obscure its columns
  await same({ c: sheet(bank('', '500')), more: '/Annots[<</Type/Annot/Subtype/FreeText/Rect[72 300 200 314]/Contents(Paid.)>>]' }, ['Date\tWhat\tDebit\tCredit', '1 May\tRent\t950', '3 May\tRefund\t|\t500', '9 May\tSalary\t|\t2,100', 'Paid.']); // one note typed over the page makes no form
  await same({ c: 'q 612 0 0 792 0 0 cm /Im1 Do Q 3 Tr ' + sheet(bank('', '500')), res: '/XObject<</Im1 50 0 R>>' }, ['Date What\tDebit\tCredit', '1 May Rent\t950', '3 May Refund\t500', '9 May Salary\t2,100'], { objects: { 50: { dict: '/Subtype/Image', data: 'x' } } }); // words recognized from a scan
});

test('pdf paragraphs: a table that is read from the right shows its empty columns too', async () => {
  const names = ['שכירות', 'החזר', 'משכורת'], label = (t, y) => words(codes(Array.from(t).reverse().join('')), 500 - 10 * t.length, y, 10, 'F4'), rows = [['950', ''], ['', '500'], ['', '2,100']]; // each of these letters is ten points wide
  await same(names.map((t, i) => rows[i].map((s, k) => ends(s, 300 - 100 * k, 700 - 24 * i)).reverse().join('') + label(t, 700 - 24 * i)).join(''), [names[0] + '\t950', names[1] + '\t|\t500', names[2] + '\t|\t2,100'], uni(names.join('')));
});

test('pdf paragraphs: a figure whose column nothing tells of is named', async () => {
  const says = async (...rows) => (await pdfText(drawn([sheet(rows)], { fonts }))).warnings.length, rent = ['', 'Rent', '950', ''], refund = ['', 'Refund', '', '500']; assert.equal(await says(rent, refund), 1);
  assert.equal(await says(['', 'What', 'Debit', 'Credit'], rent, refund), 0); assert.equal(await says(rent, refund, ['', 'Phone', '20', '30']), 0); assert.equal(await says(rent), 0); assert.equal(await says(['', 'Rent', 'T1', ''], ['', 'Refund', '', 'T2']), 0); // headings or other rows tell, there is nothing beside it, or it is a name
  const boxes = [120, 290, 370, 460].map(x => x + ' 664 m ' + x + ' 714 l S ').join('') + [664, 690, 714].map(y => '120 ' + y + ' m 460 ' + y + ' l S ').join(''); assert.deepEqual(await pdfText(drawn([boxes + sheet([rent, refund])], { fonts })), { text: 'Rent | 950\n\nRefund |  | 500\n', warnings: [] }); // borders tell
});

test('pdf paragraphs: words cut at the end of a line', async () => {
  const cutting = ['The parties agree on the fol-', 'lowing terms: the pay-', 'ment is due in thir-', 'ty days, the agree-', 'ment ends with the pay-', 'ment, and it is re-', 'newed when the par-', 'ties say so.'], whole = 'The parties agree on the following terms: the payment is due in thirty days, the agreement ends with the payment, and it is renewed when the parties say so.';
  await same(at(cutting), whole); await same(at(['The rules in this agreement that apply only to any long-', 'term contracts are set out in the annex.', 'They are not part of it.']), ['The rules in this agreement that apply only to any long-term contracts are set out in the annex.', 'They are not part of it.']); // a program that cuts no words
  await same(at([...cutting, 'The so-called well-', 'known marks.', 'A well-known mark.']), [whole, 'The so-called well-known marks.', 'A well-known mark.']); await same(at([...cutting, 'All pre-', 'and post-war debts.']), [whole, 'All pre- and post-war debts.']); await same(at([...cutting, 'A cost and a benefit, by the cost-', 'benefit rule, there-', 'after.', 'It is there, after all.']), [whole, 'A cost and a benefit, by the cost-benefit rule, thereafter.', 'It is there, after all.']);
  await same(at(['Der Ver-', 'trag gilt. Der Vertrag en-', 'det im Mai, er endet nie vor-', 'her, nie vorher. Ein Haus und eine Tür, eine Haus-'.replace('ü', '\xFC'), 't\xFCr.']), 'Der Vertrag gilt. Der Vertrag endet im Mai, er endet nie vorher, nie vorher. Ein Haus und eine Tür, eine Haustür.'); await same(at([...cutting, 'It goes up, and one side of the up-', 'side is this.']), [whole, 'It goes up, and one side of the upside is this.']); await same(words(codes('agree\u00AD'), 72, 700, 10, 'F4') + words(codes('ment'), 72, 688, 10, 'F4'), 'agreement', uni('agree\u00ADmnt'));
  for (const [p, q, t] of [['https://example.org/page?a=', '1&b=2 is the page.', ''], ['https://example.org/page', '/more/of/it.html is it.', ''], ['https://example.org/', 'and everything below it.', ' '], ['https://example.org/terms.', 'Then nothing else is said.', ' ']]) await same(at(['The parties have agreed on this, see '.slice(0, 59 - p.length) + p, q]) + at(wide, 600), ['The parties have agreed on this, see '.slice(0, 59 - p.length) + p + t + q, wide]);
  await same(at(['See the text at https://example.org/a-long-', 'address/of-a-page.html for all that applies to it from now.']), 'See the text at https://example.org/a-long-address/of-a-page.html for all that applies to it from now.'); await same(at(['See the general text at https://example.org/terms/', 'v1.2/index.html for all that applies to it from this day on.']), 'See the general text at https://example.org/terms/v1.2/index.html for all that applies to it from this day on.');
  await same(at(['The parties traded with each other in all the years 1998\x96', '2003, which were good for them.']), 'The parties traded with each other in all the years 1998–2003, which were good for them.');
});

// Pages whose words the file assigns to elements: [tag, element, commands], each element with the ones above it.
const tagged = (pages, up = {}) => {
  const els = {}, no = id => els[id] = els[id] || 100 + Object.keys(els).length, refs = pages.map(l => l.map(([, id]) => no(id) + ' 0 R').join(' ')), tags = Object.fromEntries(pages.flat().map(([tag, id]) => [id, tag])), objects = {};
  for (const [id, [tag, above, kids]] of Object.entries(up)) { tags[id] = tag; no(id); no(above); for (const k of kids || []) no(k); } for (const id of Object.keys(els)) { const [, above, kids, more = ''] = up[id] || []; objects[els[id]] = '<</S/' + (tags[id] || 'Div') + '/P ' + (above ? els[above] : 60) + ' 0 R' + (kids ? '/K[' + kids.map(k => els[k] + ' 0 R').join(' ') + ']' : '') + more + '>>'; }
  return [pages.map((l, i) => ({ c: l.map(([, , c], k) => '/P <</MCID ' + k + '>> BDC ' + c + 'EMC ').join(''), more: '/StructParents ' + i })), { root: '/StructTreeRoot 60 0 R', objects: { 60: '<</Type/StructTreeRoot/ParentTree 61 0 R>>', 61: '<</Nums[' + refs.map((r, i) => i + '[' + r + ']').join(' ') + ']>>', ...objects } }];
};
test('pdf paragraphs: what the file itself says of its paragraphs', async () => {
  const say = async (paras, pages, up) => { const [p, o] = tagged(pages, up); await same(p, paras, o); }, full = 'abcd '.repeat(11) + 'abcde';
  await say([full, full], [[['P', 'a', at(full)], ['P', 'b', at(full, 688)]]]); // nothing on the page tells them apart
  await say([GOODS], [[['P', 'a', at(g.slice(0, 2))]], [['P', 'b', at(g.slice(2))]]]); // Word ends the paragraph of the file at the end of the page
  await say(['To the buyer\nExample Street 12, Example Town', 'Dear all,'], [[['P', 'a', at(['To the buyer', 'Example Street 12, Example Town'])], ['P', 'b', at('Dear all,', 676)]]]); // a line break in a paragraph
  await say([full + ' ' + full + ' v. ' + full.slice(3) + (' ' + full).repeat(6)], [[['P', 'a', at([full, full])], ['P', 'b', at('v. ' + full.slice(3), 676)], ['P', 'c', at(Array(6).fill(full), 664)]]]); // cut in the middle of a sentence
  const stop = 'abcd '.repeat(11) + 'abcd.', nine = l => [l.map((t, i) => ['P', 'p' + i, at(t, 700 - 12 * i)])]; await say(Array(9).fill(stop), nine(Array(9).fill(stop))); // each a paragraph, full or not
  { const [p, o] = tagged([Array.from({ length: 9 }, (_, i) => ['P', 'p' + i, words(codes('本协议自年起生效'), 72, 700 - 12 * i, 10, 'F4')])]), u = uni('本协议自年起生效'); await same(p, Array(9).fill('本协议自年起生效'), { ...o, fonts: u.fonts, objects: { ...o.objects, ...u.objects } }); }
  await say(['Total\t10', 'Another'], [[['P', 'a', at('Total')], ['P', 'b', at('Another', 600)], ['P', 'a', at('10', 700, { x: 300 })]]]); // two halves of a line
  await say(['a |  | c', 'After it'], [[['P', 'pa', [60, 200, 400].map(x => x + ' 690 m ' + x + ' 715 l S ').join('') + '60 690 m 400 690 l S 60 715 m 400 715 l S ' + at('a')], ['P', 'pc', at('c', 700, { x: 300 })], ['P', 'x', at('After it', 670)]]], { pa: ['P', 'ca'], pc: ['P', 'cc'], ca: ['TD', 'r'], cb: ['TD', 'r'], cc: ['TD', 'r'], r: ['TR', 'x0', ['ca', 'cb', 'cc']] });
  await say([ASSIGN.replace(a[0], a[0] + '[1]'), GOODS, '[1] A note over two lines, as the file says.'], [[['P', 'a', at(a) + mark(1, a[0], 700)], ['P', 'n', note(1, 'A note over two lines,', 80, 10)], ['P', 'n2', at('as the file says.', 68)], ['P', 'b', at(g, 600)]]], { n: ['P', 'N'], n2: ['P', 'N'], N: ['Note', 'x0'] });
});

// Pieces of a web page as Edge writes them: [element, words, x, y]. An element's name begins with what it is: f, a box in the paragraph p; g, something else in it; d, beside it.
// c, a choice from a list in p: only the list is named, not the words. n, words that belong to nothing.
const webForm = (l, up = {}) => tagged([l.map(([id, t, x = 72, y = 700]) => ['P', id === 'n' || id[0] === 'c' ? id.slice(1) || 'p' : id, id[0] === 'c' || id === 'n' ? (id === 'n' ? at('  ', y, { x }) : '') + 'EMC ' + at(t, y, { x }) + '/Span BMC ' : at(t, y, { x })])], { ...Object.fromEntries(l.filter(([id]) => /^[fgd]/.test(id)).map(([id]) => [id, [{ f: 'Form', g: 'Figure', d: 'Div' }[id[0]], id[0] === 'd' ? 'x0' : 'p']])), ...up });
test('pdf paragraphs: an answer on a web page stands in its sentence', async () => {
  const say = async (l, paras, up, warnings = 0) => { const [p, o] = webForm(l, up); await says(p, paras, warnings, o); }, tenant = ['p', 'The tenant'], landlord = ['p', 'and the landlord', 230], agree = ['p', 'agree on the flat.', 420], end = ['q', 'Signed in Leeds.', 72, 600];
  for (const k of ['f', 'c', 'd', 'g', 'n']) { // a box, a choice, a neighbour, a sign, words that belong to nothing
    await say([tenant, [k, 'Ann Hill', 130], landlord, agree, end], ['The tenant Ann Hill\tand the landlord\tagree on the flat.', 'Signed in Leeds.']); await say([tenant, landlord, [k, 'Ann Hill', 320], agree, end], ['The tenant\tand the landlord Ann Hill\tagree on the flat.', 'Signed in Leeds.']);
  }
  for (const k of ['f', 'c', 'g']) for (const first of [true, false]) await say([['p', wide], ...(first ? [[k, 'Ann', 390]] : []), ['p', wide, 72, 688], ...(first ? [] : [[k, 'Ann', 390, 688]]), ['p', 'agree.', 72, 676]], first ? wide + ' Ann ' + wide + ' agree.' : wide + '\n' + wide + ' Ann agree.'); // at the end of a line; one that ends before the others keeps its break
  for (const k of ['f', 'c']) { await say([['p', 'The rent is'], [k, '500', 132], ['q', 'is the deposit', 100, 660]], ['The rent is 500', 'is the deposit']); await say([['p', 'The rent is'], [k + 'q', '500', 72, 660], ['q', 'is the deposit', 92, 660]], ['The rent is', '500 is the deposit'], { fq: ['Form', 'q'] }); } // the last or the first thing of a paragraph
  await say([tenant, ['g1', 'a', 130], ['g2', 'b', 140], ['g3', 'c', 150], landlord], 'The tenant a b c\tand the landlord'); const five = 'abcde'.split(''); await say([tenant, ...five.map((t, i) => ['g' + i, t, 130 + 15 * i]), landlord], ['The tenant\tand the landlord', ...five]); // a formula in pieces, but not the words of a drawing
  await say([tenant, ['g', 'Ann Hill', 130], ['q', 'and the landlord', 230]], ['The tenant', 'Ann Hill', 'and the landlord']); // between two paragraphs
  { const [p, o] = webForm([tenant, landlord]); await says({ ...p[0], c: p[0].c.replace('/P <</MCID 1>>', '/Artifact BMC ' + at('Draft', 700, { x: 150 }) + 'EMC /P <</MCID 1>>') }, ['The tenant\tand the landlord', 'Draft'], 0, o); } // what the file calls page furniture
  { const [p, o] = webForm([tenant]); await says({ ...p[0], c: p[0].c + at('3', 40, { x: 300 }) }, ['The tenant', '3'], 0, o); await says({ ...p[0], c: '/P <</MCID 0>> BDC /Span BMC ' + at('The tenant') + 'EMC EMC ' + at('3', 40, { x: 300 }) }, ['The tenant', '3'], 0, o); } // a page number after the words of a paragraph
  { const [p, o] = tagged([[['Link', 'l', '']]]); await says({ ...p[0], c: at('A') + p[0].c + at('house', 700, { x: 82 }) }, 'A house', 0, o); } // a file that names nothing but its links
  { const list = i => [['d', 'Page text ' + 'abc'[i] + '.', 72, 600], ['n', 'The buyer', 72, 760], ['d', 'And more of it.', 72, 560]], [p, o] = tagged([0, 1, 2].map(i => list(i).map(([id, t, x, y]) => ['Div', id + i, id === 'n' ? 'EMC ' + at(t, y, { x }) + '/Span BMC ' : at(t, y, { x })]))); await says(p, ['The buyer', ...[0, 1, 2].flatMap(i => ['Page text ' + 'abc'[i] + '.', 'And more of it.'])], 0, o); } // a header drawn between the lines of a page that is all one element
  { const [p, o] = webForm([tenant, landlord]), tick = '<</Type/Annot/Subtype/Widget/FT/Btn/AS/On/Rect[47 697 57 707]>>'; await same({ ...p[0], more: p[0].more + '/Annots[<</Type/Annot/Subtype/Widget/FT/Tx/Rect[126 696 216 710]/V(Ann Hill)>>' + tick + ']' }, 'The tenant Ann Hill and the landlord ☒', o); } // a real box, and then a real tick beside the paragraph
  { const up = { T: ['Table', 'x0', ['R']], R: ['TR', 'T', ['c1', 'c2']], c1: ['TD', 'R', null, '/K[0]'], c2: ['TD', 'R', null, '/K[0]'], p: ['P', 'c1'], g: ['Figure', 'c2'] }; await say([['p', 'Rent for the'], ['g', 'x', 300], ['p', 'month of May', 72, 688]], 'Rent for the month of May | x', up); } // a sign in the next cell
  { const [p, o] = webForm([tenant, landlord]); await same(form(p[0].c, [[126, 696, 90, 14, 'Ann Hill']], p[0].more), 'The tenant Ann Hill and the landlord', o); } // a real box is read once
  const cells = { T: ['Table', 'x0', ['r0', 'r1']], r0: ['TR', 'T', ['h', 'i', 'j']], r1: ['TR', 'T', ['k', 'l', 'm']], ...Object.fromEntries([...'hijklm'].map(k => [k, [/[hij]/.test(k) ? 'TH' : 'TD', /[hij]/.test(k) ? 'r0' : 'r1', null, '/K[0]']])) }, heads = [['h', 'What'], ['i', 'Status', 200], ['j', 'Checked', 300]];
  const cell = t => ['P', t[0], at(t.slice(1), 676, { x: t[0] === 'k' ? 72 : t[0] === 'l' ? 200 : 300 })], top = heads.map(([id, t, x = 72]) => ['P', id, at(t, 700, { x })]), headed = 'What | Status | Checked', art = c => '/Artifact BMC ' + c + 'EMC ';
  { const [p, o] = tagged([[...top, cell('kRent'), cell('lpaid'), ['P', 'm', '']]], cells); await says({ ...p[0], more: p[0].more + '/Annots[<</Type/Annot/Subtype/Stamp/Rect[72 300 200 314]/AP<</N 90 0 R>>>>]' }, [headed, 'Rent | paid', 'Seen'], 0, { ...o, objects: { ...o.objects, 90: { dict: '/Type/XObject/Subtype/Form/BBox[0 0 128 14]/Resources<</Font<</F1 3 0 R>>>>', data: words('Seen', 2, 2, 10, 'F1') } } }); } // a stamp after an empty cell
  { const [p, o] = tagged([[...top, cell('kRent'), ['P', 'l', at('paid', 676, { x: 200 })], ['P', 'l', at('late', 664, { x: 200 })]]], cells); await says({ ...p[0], c: p[0].c.replace('/P <</MCID 5>>', art(at('Draft', 760)) + '/P <</MCID 5>>') }, ['Draft', headed, 'Rent | paid late'], 0, o); } // page furniture drawn between two lines of a cell
  { const pages = [1, 2, 3].map(n => [['P', 'p' + n, at('Page text ' + 'abc'[n - 1] + '.')], ['P', 'e' + n, '']]), [p, o] = tagged(pages); await says(p.map((x, i) => ({ ...x, c: x.c + art(at('Page ', 40, { x: 300 })) + art(at(String(i + 1), 40, { x: 325 })) })), ['Page text a.', 'Page text b.', 'Page text c.', 'Page #'], 0, o); } // page furniture in two pieces, after an empty paragraph
  for (const [first, text] of [[true, 'Rent | paid'], [false, 'Rent |  | paid']]) { const [p, o] = tagged([[...heads.map(([id, t, x = 72]) => ['P', id, at(t, 700, { x })]), ['P', 'k', at('Rent', 676)], ['P', 'l', first ? 'EMC ' + at('paid', 676, { x: 200 }) + '/Span BMC ' : ''], ['P', 'm', first ? '' : 'EMC ' + at('paid', 676, { x: 300 }) + '/Span BMC ']]], cells); await says(p, ['What | Status | Checked', text], 0, o); } // a choice in the cell of a table
});

test('pdf paragraphs: words drawn last that the file calls a paragraph are no doubt, but a figure beside a list is', async () => {
  const rows = ['Rent', 'Deposit', 'Heating'].map((t, i) => ['P', 'p' + i, at(t, 700 - 24 * i)]), typed = (t, y = 676) => at(t, y, { x: 300 }), says = async (p, o = {}) => (await pdfText(drawn(p, { ...o, fonts }))).warnings.length, named = (...l) => says(...tagged([[...rows, ['P', 'v', typed(...l)]]]));
  assert.equal(await says(rows.map(r => r[2]).join('') + typed('Ann Hill')), 1); assert.equal(await named('Ann Hill'), 0);
  assert.equal(await named('500'), 1); assert.equal(await named('500', 652), 1); assert.equal(await named('500', 700), 0); assert.equal(await named('500', 688), 0); // beside the second or the last, the first, and between two
  assert.equal(await says(...tagged([[['P', 'a', at(g)], ['P', 'v', typed('500', 688).replace(/300 688/, '400 688')]]])), 0); assert.equal(await says(...tagged([[['P', 'a', at('Rent')], ['P', 'b', at('Deposit', 676, { x: 100 })], ['P', 'v', typed('500')]]])), 0); // beside running text, and beside words that start elsewhere than those above
});

// One row of a table that names its cells, each a list of its lines: '' is an empty one, null a line's height without one. word: as Word does it, with a
// space at the end of every line, also an empty one. by: 'line' (a paragraph each), 'cell' (one with line breaks) or 'none' (the lines stand in the cell).
const lineOf = (cells, { word = false, by = 'line', step = 24, x = [72, 300, 400, 480], top = 700 } = {}) => {
  const up = { T: ['Table', 'x0', ['R']], R: ['TR', 'T', cells.map((_, i) => 'c' + i)] }, list = [];
  cells.forEach((l, i) => { up['c' + i] = ['TD', 'R']; l.forEach((t, k) => { if (t === null || (!t && !word)) return; const id = by === 'none' ? 'c' + i : 'p' + i + (by === 'line' ? '-' + k : ''), y = top - step * k; if (by !== 'none') up[id] = ['P', 'c' + i]; list.push([by === 'none' ? 'TD' : 'P', id, (t && at(t, y, { x: x[i] })) + (word ? at(' ', y, { x: x[i] + 5 * t.length }) : '')]); }); });
  return tagged([list], up);
};
const LIST = ['Kitchen, new sink', 'Bathroom, two taps', 'Hallway, paint', 'Garden, fence'], NAMED = LIST.join(' '), says = async (pages, paras, warnings = 0, o = {}) => { const r = await pdfText(drawn(pages, { ...o, fonts: { ...fonts, ...o.fonts } })); assert.equal(r.text, [].concat(paras).join('\n\n') + '\n'); assert.equal(r.warnings.length, warnings); };
test('pdf paragraphs: an empty line that Word states reads as in the Word file', async () => { // the same texts as in cells.test.mjs
  const line = async (cells, text, by) => { const [p, o] = lineOf(cells, { word: true, by }); await says(p, text, 0, o); };
  for (const by of ['line', 'cell']) {
    await line([LIST, ['20', '500', '', '30']], NAMED + ' | 20 500 // 30', by); await line([LIST, ['20', '', '500', '30']], NAMED + ' | 20 // 500 30', by); await line([LIST, ['', '', '500']], NAMED + ' | // // 500', by); await line([['Kitchen', '', 'Hallway'], ['20', '500', '30']], 'Kitchen // Hallway | 20 500 30', by);
    await line([['For the Company:', '', '', 'Name: Ann Hill'], ['For the Contractor:', '', '', 'Name: Bo Baker']], 'For the Company: Name: Ann Hill | For the Contractor: Name: Bo Baker', by); await line([['Payment'], ['The buyer pays in May.', '', 'Late payment costs more.']], 'Payment | The buyer pays in May. Late payment costs more.', by);
    await line([['Kitchen', 'Bathroom'], ['20', '', '', '', '500']], 'Kitchen Bathroom | 20 // // // 500', by); // below the last words beside it
  }
  await line([[null, 'Payment'], ['One.', 'Two.', 'Three.']], 'Payment | One. Two. Three.'); // set to the middle: Word states no empty line
  const gap = (x, y) => at(' ', y, { x }), up = { T: ['Table', 'x0', ['R']], R: ['TR', 'T', ['c0', 'c1']], c0: ['TD', 'R'], c1: ['TD', 'R'], h: ['P', 'c0'], p: ['P', 'c1'], q: ['P', 'c1'] }, [p, o] = tagged([[['P', 'h', at('Payment', 676) + gap(107, 676)], ['P', 'p', at(['Kitchen and/', 'or bathroom'], 700, { x: 300, step: 24 }) + gap(355, 676)], ['P', 'q', at('Garden', 652, { x: 300 }) + gap(330, 652)]]], up); await says(p, 'Payment | Kitchen and/or bathroom Garden', 0, o); // a line cut in the middle of a word ends in none
  const [r, ro] = lineOf([[null, null, 'x'], LIST, ['20', '500', '', '30']], { top: 424 }), side = 'BT /F2 10 Tf 0 -1 1 0 376 500 Tm (Works) Tj ET '; r[0].c = r[0].c.replace(at('x', 376), side); await says(r, 'Works | ' + NAMED + ' | 20 500 // 30', 0, ro); // words turned on their side
});

test('pdf paragraphs: empty lines in two texts side by side, beside a footnote, and in lines read from the right', async () => {
  // the lines of a cell as Word names them, a paragraph each: [element, words or their commands, how far down], with a space at the end
  const up = { T: ['Table', 'x0', ['R']], R: ['TR', 'T', ['c0', 'c1']], c0: ['TD', 'R'], c1: ['TD', 'R'] }, named = (l, more) => tagged([l], { ...up, ...Object.fromEntries(l.map(([, id]) => [id, ['P', id.slice(0, 2)]])), ...more }), space = (x, y) => at(' ', y, { x });
  const column = (cell, x, ...paras) => { let y = 712; return paras.map((t, i) => { const l = broken(t, 36); return ['P', cell + '-' + i, l.map(s => (y -= 12, at(s, y, { x }))).join('') + space(x + 5 * l[l.length - 1].length, y)]; }); };
  const both = [...column('c0', 72, GOODS, '', ASSIGN, '', GOODS), ...column('c1', 310, ASSIGN, GOODS, '', ASSIGN)], want = [GOODS, ASSIGN, GOODS].join(' ') + ' | ' + [ASSIGN, GOODS, ASSIGN].join(' '), [p, o] = named(both);
  await says(p, want, 0, o); await says(bars([60, 300, 560], [440, 720]) + both.map(x => x[2]).join(''), want); // named by the file, and with borders only
  const loud = [GOODS, ASSIGN].map(t => t.toUpperCase()), [c, co] = named([...column('c0', 72, loud[0], '', loud[1], '', loud[0]), ...column('c1', 310, loud[1], loud[0], '', loud[1])]); await says(c, want.toUpperCase(), 0, co); // no line starts in small letters
  const PAY = 'The buyer pays the price within thirty days of the invoice.', SEND = 'The seller sends the goods within ten days of the order.', brief = [column('c0', 72, PAY, '', SEND, '', PAY), column('c1', 310, SEND, PAY, '', SEND)].flat(); await says(bars([60, 300, 560], [440, 720]) + brief.map(x => x[2]).join(''), [PAY, SEND, PAY].join(' ') + ' | ' + [SEND, PAY, SEND].join(' ')); // paragraphs of two lines
  const [d, d0] = named([...both, ...column('c2', 540, '500', '300')], { R: ['TR', 'T', ['c0', 'c1', 'c2']], c2: ['TD', 'R'] }); await says(d, want + ' | 500 300', 0, d0); // beside a short column too
  // the text of a footnote belongs to the cell with its mark, but is no line of it
  const line = (cell, x) => (t, k) => ['P', cell + '-' + k, (t && at(t, 700 - 24 * k, { x })) + space(x + 5 * t.length, 700 - 24 * k)], sums = ['20', '500', '40', '30', ''].map(line('c1', 300)); sums[1][2] = at('500', 676, { x: 300 }) + mark(1, '500', 676, 300) + space(320, 676);
  const [q, qo] = named([...LIST.map(line('c0', 72)), ...sums, ['P', 'no', note(1, 'Without tax.', 60) + space(140, 60)]], { no: ['P', 'N'], N: ['Note', 'c1-1'] }); await says(q, [NAMED + ' | 20 500[1] 40 30', '[1] Without tax.'], 0, qo);
  // Hebrew: the space at the end of a line stands at its left, here with amounts in smaller letters, and a list ends at the right
  const HEB = ['שכירות', 'החזר', 'משכורת'], u = uni(HEB.join('')), heb = (t, y) => words(codes(Array.from(t).reverse().join('')), 500 - 10 * t.length, y, 10, 'F4'), with4 = o => ({ ...o, fonts: u.fonts, objects: { ...o.objects, ...u.objects } });
  const [r, ro] = named([...HEB.map((t, k) => ['P', 'c0-' + k, heb(t, 700 - 24 * k) + space(494 - 10 * t.length, 700 - 24 * k)]), ...['20', '', '500'].map((t, k) => ['P', 'c1-' + k, words(t + ' ', 200, 697 - 24 * k, 7, 'F2')])]); await says(r, HEB.join(' ') + ' | 20 // 500', 0, with4(ro));
  const [s, so] = tagged([[...HEB.map((t, k) => ['P', 'l' + k, heb(t, 700 - 24 * k)]), ['P', 'v', at('500', 676, { x: 200 })]]]); await says(s, [...HEB, '500'], 1, with4(so));
});

test('pdf paragraphs: an empty line that only its place tells of', async () => {
  const named = by => async (cells, text, n) => { const [p, o] = lineOf(cells, { by }); await says(p, text, n, o); }, boxed = async (cells, text, n) => says(bars([60, 290, 390, 470, 550].slice(0, cells.length + 1), [600, 720]) + cells.map((l, i) => l.map((t, k) => t ? at(t, 700 - 24 * k, { x: [72, 300, 400, 480][i] }) : '').join('')).join(''), text, n);
  for (const f of [named('line'), named('none'), boxed]) {
    await f([LIST, ['20', '500', '', '30']], NAMED + ' | 20 500 // 30'); await f([LIST, ['20', '', '500', '30']], NAMED + ' | 20 // 500 30'); await f([LIST, ['20', '', '', '30']], NAMED + ' | 20 // // 30'); await f([LIST, ['20', '', '500', '']], NAMED + ' | 20 // 500'); await f([LIST, ['20', '500', '40', '30']], NAMED + ' | 20 500 40 30');
  }
  for (const f of [named('line'), boxed]) {
    await f([LIST, ['', '500', '', '']], NAMED + ' | // 500'); await f([LIST, ['', '', '500', '']], NAMED + ' | // // 500'); // not in the middle, nor at the bottom
    await f([LIST, ['', '', '', '500']], NAMED + ' | 500', 1); await f([LIST, ['', '500', '20', '']], NAMED + ' | 500 20', 1); await f([LIST, ['', '', '20', '500']], NAMED + ' | 20 500', 1); // it may be set there
    await f([['Kitchen', '', 'Hallway', 'Garden'], ['20', '500', '30', '40']], 'Kitchen // Hallway Garden | 20 500 30 40'); await f([LIST, ['paid', '', 'open', 'late']], NAMED + ' | paid // open late'); // words
    await f([['1 May', '3 May', '9 May'], ['Rent', 'Refund', 'Salary'], ['950', '', ''], ['', '500', '2,100']], '1 May 3 May 9 May | Rent Refund Salary | 950 | // 500 2,100'); // two lists side by side: each line is a row
  }
  const half = (y, ...l) => bars([60, 290, 390], [600, 720]) + at(LIST, 700, { step: 24 }) + at(l, y, { x: 300, step: 24 }); await says(half(664, '500'), NAMED + ' | 500'); await says(half(688, '20', '30'), NAMED + ' | 20 30'); // between two lines
  await named('none')([['Attic', 'Bathroom, two taps', 'Hallway with new paint and carpet', 'Garden, fence, gate and a new path to it'], ['', '500', '', '']], 'Attic Bathroom, two taps Hallway with new paint and carpet Garden, fence, gate and a new path to it | // 500'); await named('none')([['Attic', 'Cellar', 'Garage', 'Garden'], ['', '500', '', '20']], 'Attic Cellar Garage Garden | 500 // 20', 1); // line breaks that can be told, and some that can't
  await says(bars([60, 290, 390], [600, 720]) + [...LIST, '20', '500', '', '30'].map((t, k) => at(t + ' ', 700 - 24 * (k % 4), { x: k < 4 ? 72 : 300 })).join(''), NAMED + ' | 20 500 // 30'); // from Word, but without the names of its cells
  const close = (...l) => bars([60, 290, 390, 470].slice(0, 2 + l.length), [600, 720]) + at(LIST, 700, { step: l.length > 1 ? 24 : 12 }) + l.map((c, i) => c.map(([t, y]) => at(t, y, { x: [300, 400][i] })).join('')).join(''); await says(close([['20', 700], ['500', 670]]), NAMED + ' | 20 500'); // a value between two lines
  await says(close([['Free', 688], ['In May', 664], ['By post', 640]], [['29.90', 664]]), NAMED + ' | Free In May By post | 29.90', 1); // two lists that aren't level
  const firms = ['Ann Hill, roofer, Leeds', 'Bo Baker, painter and decorator, Leeds', 'Cy Dale and Sons, builders, of Example Town', 'Dan Evans, gardener, 12 Example Street, Example Town'], jobs = ['Repair of the roof and gutter', 'New paint for the hall and the stairs', 'Repair of the cracks in the wall of the cellar', 'New trees and a fence for the garden behind the house']; { const [p, o] = lineOf([jobs, [firms[0], '', ...firms.slice(1)]], { by: 'cell', word: true, x: [40, 330] }); await says(p, jobs.join(' ') + ' | ' + [firms[0], '//', ...firms.slice(1)].join(' '), 0, o); } // long items, with line breaks
  await boxed([['new sink', 'two taps', 'paint', 'a fence'], ['paid', '', 'open', 'late']], 'new sink two taps paint a fence | paid // open late'); // lists in small letters
  const long = ['Kitchen with a new sink of steel,', 'with taps, a hose and what else', 'goes with it in a house like this']; await says(bars([60, 290, 390], [600, 720]) + at(long, 700) + at('500', 688, { x: 300 }), long.join(' ') + ' | 500'); // in the middle of one text
  const raised = bars([60, 290, 390], [600, 720]) + at(['The person', 'The owner'], 700, { step: 24 }) + at(['Name', 'Address'], 700, { x: 300, step: 24 }) + words('1', 122, 705.5, 6, 'F2'); const mark1 = await pdfText(drawn([raised], { fonts })); assert.ok(!mark1.text.includes('/') && !mark1.warnings.length); // the mark of a note is no line
});

test('pdf paragraphs: an empty line of a column that is drawn on its own', async () => {
  const names = at(LIST, 700, { step: 24 }), column = (l, x = 300) => l.map((t, k) => t && at(t, 700 - 24 * k, { x })).join(''), end = at(PAGE, 500), f = async (c, ...rest) => assert.deepEqual((await read(names + c + end)).split('\n\n'), [...LIST, ...rest, PAGE]);
  await f(column(['20', '500', '', '30']), '20', '500', '// 30'); await f(column(['20', '', '500', '30']), '20', '// 500', '30'); await f(column(['1 May', '', '3 May', '9 May']), '1 May', '// 3 May', '9 May'); await f(column(['20', '500', '40', '30']), '20', '500', '40', '30');
  await same(at('Invoice', 760) + names + column(['20', '500']) + end, ['Invoice', ...LIST, '20', '500', PAGE]); await f(at('Ann Hill', 700, { x: 300 }) + at('Example Street', 652, { x: 300 }) + at('Leeds', 640, { x: 300 }), 'Ann Hill', 'Example Street', 'Leeds'); // words above the table; an address that isn't level with it
  await f(column(['20', '500', '', '30']) + column(['75', '', '80'], 400), '20', '500', '// 30', '75', '// 80'); await f(column(['20', '500', '40']) + column(['', '75', '80'], 400), '20', '500', '40', '// 75', '80'); // two of them: each is held against the words
  await f(column(['20', '500', '', '30']).replace(/Tj ET/g, 'Tj 90 0 Td (75) Tj ET'), '20\t75', '500\t75', '// 30\t75'); await same(at(LIST, 700, { size: 20, step: 48 }) + ['20', '500', '', '30'].map((t, k) => t && at(t, 702 - 48 * k, { x: 300 })).join('') + end, [...LIST, '20', '500', '// 30', PAGE]); // several figures in a line; words in large letters, not quite level
  const boxes = '/Annots[' + [0, 1, 2, 3, 4].map(i => '<</Type/Annot/Subtype/Widget/FT/Tx/Rect[72 ' + (300 - 30 * i) + ' 200 ' + (314 - 30 * i) + ']>>').join('') + ']', gapped = names + column(['20', '500', '', '30']) + end; await same({ c: gapped, more: boxes }, [...LIST, '20', '500', '// 30', PAGE]); await same({ c: 'q 612 0 0 792 0 0 cm /Im1 Do Q 3 Tr ' + gapped, res: '/XObject<</Im1 50 0 R>>' }, [...LIST, '20', '500', '30', PAGE], { objects: { 50: { dict: '/Subtype/Image', data: 'x' } } }); // a list above a form, and a scan
  const [p, o] = tagged([[['P', 'a', at(LIST, 700, { step: 24 })], ['P', 'b', column(['20', '500', '', '30'])], ['P', 'c', end]]]); assert.ok((await read(p, o)).includes('500\n// 30')); // each column one paragraph, as browsers mark them
  // notes in the margin, and two columns of text with an empty line between their paragraphs
  const three = [GOODS, ASSIGN, GOODS].map(t => broken(t)), body = three.map((l, i) => at(l, 700 - 72 * i)).join(''); await same(body + at('Delivery', 700, { x: 400 }) + at('Rights', 628, { x: 400 }) + at('Goods', 556, { x: 400 }), [GOODS, ASSIGN, GOODS, 'Delivery', 'Rights', 'Goods']); await same(body + at('Delivery', 700, { x: 400 }) + at('Goods', 556, { x: 400 }), [GOODS, ASSIGN, GOODS, 'Delivery', '// Goods']);
  const narrow = broken(GOODS, 30), other = broken(ASSIGN, 30); await same(at([...narrow, ...narrow]) + at(other, 700, { x: 320 }) + at(other, 688 - 12 * other.length, { x: 320 }), [GOODS, GOODS, ASSIGN, ASSIGN]);
});

test('pdf paragraphs: struck words and links are one over several lines', async () => {
  const link = (rects, u = 'https://example.org/a') => ({ more: '/Annots[' + rects.map((_, i) => 70 + i + ' 0 R').join(' ') + ']', o: { objects: Object.fromEntries(rects.map((r, i) => [70 + i, '<</Type/Annot/Subtype/Link/Rect[' + r + ']/A<</S/URI/URI(' + u + ')>>>>'])) } }), say = async (c, rects, t, u) => { const { more, o } = link(rects, u); await same({ c, more }, t, o); };
  await say(at(['The full and complete terms of this agreement are set out in', 'the annex, which is part of it.']), ['322 695 372 710', '72 683 117 698'], 'The full and complete terms of this agreement are [set out in the annex](https://example.org/a), which is part of it.');
  const s = 'See (our terms), for details.'; for (const [r, t] of [['97 695 142 712', 'See ([our terms](https://example.org/a)), for details.'], ['92 695 152 712', 'See ([our terms](https://example.org/a)), for details.'], ['92 695 142 712', 'See ([our terms](https://example.org/a)), for details.']]) await say(at(s), [r], t);
  await say(at('See A/57/24 (Part I), which'), ['92 695 172 712'], 'See [A/57/24 (Part I)](https://example.org/a), which'); await say(at('Write to (info@example.org).'), ['117 695 207 712'], 'Write to (info@example.org).', 'mailto:info@example.org'); // the address is the text
  const struck = '122 702.5 m 377 702.5 l S 72 690.5 m 112 690.5 l S '; await same(at(['The buyer may not cancel the order within the first two whole', 'weeks of it.']) + struck, 'The buyer ~~may not cancel the order within the first two whole weeks of~~ it.');
});

test('pdf forms: clearing a deposit overrides the old drawing when fields must be redrawn', async () => {
  const deposit = (value, redraw = true) => read({ c: words('Deposit'), more: '/Annots[50 0 R]' }, {
    root: '/AcroForm<</Fields[50 0 R]/NeedAppearances ' + redraw + '>>',
    objects: {
      50: '<</Type/Annot/Subtype/Widget/FT/Tx/T(Deposit)/Rect[160 695 230 712]/V(' + value + ')/AP<</N 51 0 R>>>>',
      51: { dict: '/Subtype/Form/BBox[0 0 70 17]/Resources<</Font<</F1 3 0 R>>>>', data: words('500', 2, 5) },
    },
  });
  const a = await deposit('500'), b = await deposit('');
  assert.equal(a, 'Deposit | 500'); assert.equal(b, 'Deposit');
  assert.equal(await deposit('  '), b);
  assert.equal(await deposit('700'), 'Deposit | 700');
  assert.equal(await deposit('', false), a); // otherwise the drawing is what the reader sees
  const M = E.compare(a, b);
  assert.ok(M.order.some(id => M.hunks[id].flags.includes('number')));
  assert.equal(E.merge(M, () => true), b);
});

test('pdf forms: a tick belongs to its row even when the boxes are stored in reverse order', async () => {
  const renewal = (checked, reverse, x = 250, key = 'AS') => {
    const boxes = [700, 680].map((y, i) => '<</Type/Annot/Subtype/Widget/FT/Btn/Rect[' + [x, y - 2, x + 12, y + 10].join(' ') + ']/' + key + '/' + (checked === i ? 'Yes' : 'Off') + '>>');
    return read({ c: words('Renewal', 72, 733, 14) + words('Approve') + words('Decline', 72, 680), more: '/Annots[' + (reverse ? boxes.reverse() : boxes).join('') + ']' });
  };
  const a = await renewal(0, false), b = await renewal(1, true);
  assert.notEqual(a, b);
  assert.equal(a, await renewal(0, true));
  assert.equal(b, await renewal(1, false));
  assert.equal(a, await renewal(0, true, 250, 'V'));
  assert.match(a, /Approve[ \t|]+☒\s+Decline[ \t|]+☐/);
  assert.match(b, /Approve[ \t|]+☐\s+Decline[ \t|]+☒/);
  assert.match(await renewal(1, true, 20), /☐\s+Approve\n\n☒\s+Decline/);
  const M = E.compare(a, b);
  assert.ok(M.order.some(id => M.hunks[id].flags.includes('polarity')));
  assert.equal(E.merge(M, () => true), b); assert.equal(E.merge(M, () => false, false), a);
});

test('pdf forms: detached boxes with no clear label are ordered by position and get a warning', async () => {
  const boxes = ['Off', 'Yes'].map((s, i) => '<</Subtype/Widget/FT/Btn/Rect[' + [200 + i * 60, 600, 212 + i * 60, 612].join(' ') + ']/AS/' + s + '>>');
  const file = () => pdfText(drawn({ c: words('Choices'), more: '/Annots[' + boxes.join('') + ']' }));
  const first = await file(); boxes.reverse();
  assert.deepEqual(await file(), first);
  assert.match(first.text, /☐\s+☒/);
  assert.match(first.warnings.join(' '), /which row, column or label.*page 1/);
});

test('pdf forms: selected list labels and their stored codes are both compared', async () => {
  const choice = (label, code = 'A', selected = '/V(' + code + ')') => read({
    c: words('Renewal', 72, 750), more: '/Annots[<</Subtype/Widget/Rect[72 600 240 690]/Parent 50 0 R>>]',
  }, { objects: {
    50: '<</FT/Ch/Opt[51 0 R [(D)(Defer)] (Other)]' + selected + '>>',
    51: '[(' + code + ')(' + label + ')]',
  } });
  const a = await choice('Accept'), b = await choice('Reject');
  assert.equal(a, 'Renewal\n\nAccept (A)'); assert.equal(b, 'Renewal\n\nReject (A)');
  assert.ok(E.compare(a, b).order.length);
  assert.equal(await choice('Accept', 'B'), 'Renewal\n\nAccept (B)');
  assert.equal(await choice('Accept', 'A', '/V[(A)(D)(Other)]/I[0 1 2]/Ff 2097152'), 'Renewal\n\nAccept (A), Defer (D), Other');
  assert.equal(await choice('Accept', 'A', '/I[1]'), 'Renewal\n\nDefer (D)');
  assert.equal(await choice('Decide', 'D', '/V(D)/I[1]'), 'Renewal\n\nDefer (D)'); // two labels share a code
  assert.equal(await choice('Decide', 'D', '/V(D)/I[0]'), 'Renewal\n\nDecide (D)');
  assert.equal(await choice('Accept', 'A', '/V(Unknown)'), 'Renewal\n\nUnknown');
});

// A page of a form: what is printed, and its boxes, [left, bottom, width, height, words typed].
const form = (c, boxes, more = '') => ({ c, more: '/Annots[' + boxes.map(([x, y, w, h, t]) => '<</Type/Annot/Subtype/Widget/FT/Tx/Rect[' + [x, y, x + w, y + h].join(' ') + ']' + (t ? '/V(' + t + ')' : '') + '>>').join('') + ']' + more });
test('pdf paragraphs: what is typed into a form stands with the words of its box', async () => {
  const labels = at(['Rent for the month', 'Deposit', 'Heating'], 700, { step: 30 }), column = (...t) => t.map((t, i) => [300, 696 - 30 * i, 120, 16, t]);
  await same(form(labels, column('500')), ['Rent for the month | 500', 'Deposit', 'Heating']); await same(form(labels, column('', '500')), ['Rent for the month', 'Deposit | 500', 'Heating']);
  await same(form(labels, [[114, 666, 60, 16, '500']]), ['Rent for the month', 'Deposit 500', 'Heating']); // right beside the word
  await same(form(labels, column()), ['Rent for the month', 'Deposit', 'Heating']); await same(form(labels, column('', '', '')), ['Rent for the month', 'Deposit', 'Heating']); // an empty form reads like one without boxes
  // small print above the box, also where the next column starts right after it, or has words at the same height
  const small = (t, x, y) => at(t, y, { x, size: 7 }), next = at('and other words of the form', 688, { x: 432 }), two = (p, q, names = small('First name', 74, 702) + next + small('Last name', 254, 702)) => form(names, [[72, 684, 178, 14, p], [252, 684, 178, 14, q]]);
  await same(two('Ann', 'Hill'), ['First name', 'Ann', 'and other words of the form', 'Last name', 'Hill']); await same(two('', 'Ann'), ['First name', 'and other words of the form', 'Last name', 'Ann']);
  await same(two('', 'Hill', small('First name', 74, 702) + small('Last name', 254, 702) + next), ['First name\tLast name', ' | Hill', 'and other words of the form']); // both labels in one line
  await same(form(at('Amount', 730, { x: 300 }) + labels, column('', '500')), ['Amount', 'Rent for the month', 'Deposit | 500', 'Heating']); await same(form(small('Deceased', 330, 713) + at('Other'), [[200, 696, 200, 14, 'typed']]), ['Deceased', 'Other | typed']); // words above, but not right above, or not at its left edge
  await same(form(labels + at('in euros', 700, { x: 425 }), column('500')), ['Rent for the month | 500', 'Deposit', 'Heating', 'in euros']); await same(form(at('Remark on the side', 700, { x: 300 }), [[72, 696, 60, 14, 'typed']]), ['typed', 'Remark on the side']); // words after the box that are not its own
  await same(form(small('Number', 300, 702) + at('Some words of the form', 688), [[300, 684, 40, 14, '123'], [345, 684, 30, 14, '45'], [380, 684, 60, 14, '6789']]), ['Number', '123 | 45 | 6789', 'Some words of the form']); // the boxes after it go with the first
  // below: after the whole row above, after the box above and its words, or after what stands higher elsewhere
  await same(form(at('Languages') + ['Java', 'Rust'].map((t, i) => at(t, 680, { x: 90 + 100 * i })).join(''), [[72, 640, 200, 14, 'typed']]), ['Languages', 'Java\tRust', 'typed']); await same({ c: at('Languages') + at('Java', 680, { x: 96 }), more: '/Annots[' + [72, 196].map(x => '<</Type/Annot/Subtype/Widget/FT/Btn/AS/Off/Rect[' + x + ' 678 ' + (x + 10) + ' 688]>>').join('') + '<</Type/Annot/Subtype/Widget/FT/Tx/Rect[72 640 272 654]/V(typed)>>]' }, ['Languages', 'Java', '☐', '☐', 'typed']);
  await same(form(at('The form', 740, { x: 150 }) + at('Remarks') + at('The end.', 600), [696, 676, 656].map((y, i) => [150, y, 200, 14, ['one', 'two', 'three'][i]])), ['The form', 'Remarks | one', 'two', 'three', 'The end.']);
  await same(form(at('Name') + at('Where the goods are kept', 660, { x: 100 }) + at('The end.', 600), [[120, 696, 100, 14, ''], [72, 640, 200, 14, 'typed']]), ['Name', 'Where the goods are kept', 'typed', 'The end.']); await same(form(at('The form', 740, { x: 300 }) + at('The end.', 600), [[72, 690, 100, 14, 'typed']]), ['The form', 'typed', 'The end.']);
  await same(form(at('The form', 330) + 'BT /F2 10 Tf 0 -1 1 0 300 400 Tm (Along the side) Tj ET ' + at('The end.', 200), [[72, 296, 100, 14, 'typed']]), ['The form', 'typed', 'Along the side', 'The end.']); // words that are turned are no label
  // in the gap of a line, over a printed line to write on, and before the words it counts
  const gap = (p, q) => form(at('This is agreed between') + at('and', 700, { x: 300 }) + at(', who both sign it.', 700, { x: 430 }), [[185, 696, 112, 14, p], [318, 696, 110, 14, q]]); await same(gap('Ann Hill', 'Bo Baker'), 'This is agreed between Ann Hill and Bo Baker , who both sign it.'); await same(gap('', 'Ann Hill'), 'This is agreed between\tand Ann Hill , who both sign it.');
  await same(form(at('Full name: ' + '_'.repeat(40)), [[127, 698, 200, 14, 'Ann Hill']]), 'Full name: ' + '_'.repeat(40) + ' Ann Hill'); await same(form(['Name:', '_'.repeat(20), 'Date:', '_'.repeat(20)].map((t, i) => at(t, 700, { x: [72, 100, 210, 240][i] })).join(''), [[100, 698, 100, 14, 'Ann'], [240, 698, 100, 14, '1 May']]), 'Name: ' + '_'.repeat(20) + ' Ann Date: ' + '_'.repeat(20) + ' 1 May');
  await same(form(at('The invoice is to be paid by the buyer without any deduction') + at('days after it has come.', 688, { x: 102 }), [[72, 685, 28, 12, '30']]), 'The invoice is to be paid by the buyer without any deduction 30 days after it has come.');
  await same(form(at('Remarks') + at('The end.', 560), [[72, 600, 300, 90, 'one line\\rand one more']]), ['Remarks', 'one line and one more', 'The end.']); await same(form(at('Remarks', 680) + at('The end.', 560), [[150, 600, 300, 90, 'All is well.']]), ['Remarks | All is well.', 'The end.']); // a tall box: its label stands at its top
  // two lines with a box each are two rows, a label over two lines is one
  await same(form(at(['Password:', 'and again:']), [[122, 696, 100, 11, 'one'], [127, 684, 100, 11, 'two']]), ['Password: one', 'and again: two']); const long = ['Everything that the tenant has paid to the landlord until the', 'end of the month']; await same(form(at(long), [[400, 684, 100, 11, '500']]), long.join(' ') + ' | 500'); await same(form(at(long), [[400, 696, 100, 11, '500']]), long.join(' ') + ' | 500');
  await same({ c: at('Name:'), more: '/Annots[<</Type/Annot/Subtype/FreeText/Rect[150 696 300 710]/Contents(Ann Hill)>>]' }, 'Name: | Ann Hill'); // typed over a page that is no form
  await same({ c: 'BT /F2 10 Tf 0 1 -1 0 100 72 Tm (Rent) Tj ET BT /F2 10 Tf 0 1 -1 0 130 72 Tm (Deposit) Tj ET', more: '/Annots[<</Type/Annot/Subtype/Widget/FT/Tx/Rect[118 200 134 320]/V(500)>>]' }, ['Rent', 'Deposit | 500']); // a page that is turned
  // in a table: the cell it stands in, with the words of that cell
  const cell = (t, x, y) => at(t, y, { x });
  await same(form(bars([60, 210, 360, 510], [600, 640, 680]) + cell('Item', 70, 655) + cell('Price', 220, 655) + cell('Days', 370, 655) + cell('Goods', 70, 615), [[220, 610, 100, 14, ''], [370, 610, 100, 14, '30']]), ['Item | Price | Days', 'Goods |  | 30']);
  await same(form(bars([60, 210, 360], [600, 680]) + cell('Goods', 70, 625) + cell('Age', 220, 665), [[300, 621, 40, 14, '7']]), ['Goods | Age', '7']); await same(form(bars([60, 210, 360], [600, 680]) + cell('Signature', 70, 605) + cell('Date', 220, 605), [[70, 640, 100, 14, 'Ann'], [220, 640, 100, 14, '1 May']]), ['Signature | Date', 'Ann | 1 May']);
});

test('pdf paragraphs: no two boxes of a form read the same', async () => {
  const b = (x, y, w = 40) => [x, y, w, 14], row = (y, ...xs) => xs.map(x => b(x, y));
  const forms = {
    'three boxes for one label': [[at('Number') + at('The end.', 600), row(696, 200, 260, 320)]], 'rows without a label': [[at('Names of the children') + at('The end.', 500), [670, 650, 630].flatMap(y => row(y, 72, 132))]],
    'boxes in one gap': [[at('Born on') + at('in Paris', 700, { x: 260 }), row(696, 112, 157, 202)]], 'a box over the first words': [[at('The form', 600), row(700, 72, 132)]], 'pages of boxes only': [['', row(700, 72, 132)], ['', row(700, 72, 132)], [at('The end.'), []]],
    'cells of a table': [[bars([60, 210, 360, 510], [600, 640, 680]) + at('Item', 655, { x: 70 }) + at('Goods', 615, { x: 70 }), [...row(650, 220, 265, 370), ...row(610, 220, 370)]]], 'under the cells of a table': [[bars([60, 210, 360, 510], [640, 680]) + at('State', 655, { x: 70 }) + at('Code', 655, { x: 220 }) + at('Country', 655, { x: 370 }) + at('The end.', 500), row(620, 70, 220, 370)]],
    'a cell with a label and one without': [[bars([60, 310, 510], [640, 680]) + at('Goods', 655, { x: 70 }), row(650, 200, 320)]],
    'cells and labels': [[bars([60, 210, 360, 510], [600, 680]) + at('Name', 665, { x: 70 }) + at('Age', 665, { x: 220 }), [...row(645, 70, 220), ...row(620, 70, 220)]]],
  };
  for (const [name, pages] of Object.entries(forms)) {
    const count = pages.reduce((n, [, l]) => n + l.length, 0), filled = async k => { let i = 0; return read(pages.map(([c, l]) => form(c, l.map(b => [...b, i++ === k ? 'typed' : ''])))); }, texts = []; for (let k = 0; k < count; k++) texts.push(await filled(k));
    assert.equal(new Set(texts).size, count, name + ': ' + JSON.stringify(texts)); assert.ok(texts.every(t => t.split('typed').length === 2), name); assert.equal(await filled(-1), await read(pages.map(([c]) => c)), name); // and empty boxes leave no trace
  }
  await same(form(at('Number') + at('The end.', 600), [[200, 696, 40, 14, ''], [260, 696, 40, 14, '5'], [320, 696, 40, 14, '']]), ['Number |  | 5', 'The end.']); await same(form(at('Names of the children') + at('The end.', 500), [[72, 670, 40, 14, ''], [72, 650, 40, 14, 'Ann']]), ['Names of the children', '|', 'Ann', 'The end.']);
});

test('pdf paragraphs: Hebrew and Arabic are drawn from the right', async () => {
  const turned = (s, theirs = true) => readingOrder(s, theirs).map(i => s[i]).join(''); assert.equal(turned('.םילקש 250 אוה ריחמה'), 'המחיר הוא 250 שקלים.'); assert.equal(turned('המתח Example Works Ltd תרבח'), 'חברת Example Works Ltd חתמה'); assert.equal(turned('Signed by יול דוד in Haifa.', false), 'Signed by דוד לוי in Haifa.'); assert.equal(turned('12/05/2026 םויב'), 'ביום 12/05/2026'); assert.equal(turned('لاير ١٬٥٠٠ غلبملا'), 'المبلغ ١٬٥٠٠ ريال'); assert.equal(turned('تسا ۱۴۰۳/۰۵/۱۲ خیرات'), 'تاریخ ۱۴۰۳/۰۵/۱۲ است');
  for (const s of ['אב' + String.fromCodePoint(0xF0123) + 'גד', 'no such word', '', 'א']) for (const theirs of [true, false]) assert.deepEqual(readingOrder(s, theirs).sort((p, q) => p - q), [...s.split('').keys()]); // every character once, those of two halves too
  const v = '.םילקש 250 אוה ריחמה'; await same(words(codes(v), 72, 700, 10, 'F4'), 'המחיר הוא 250 שקלים.', uni(v)); const k = 'مـــلاس'; await same(words(codes(k), 72, 700, 10, 'F4'), 'سالم', uni(k)); // strokes that stretch a word say nothing
  const l = ['המוכר יספק את הסחורה', 'לקונה במקום ובמועד', 'שנקבעו', 'הקונה ישלם את המחיר', 'בתוך שלושים'], turnedLine = t => Array.from(t).reverse().join(''); await same(l.map((t, i) => words(codes(turnedLine(t)), 372 - 10 * t.length, 700 - 12 * i, 10, 'F4')).join(''), [l.slice(0, 3).join(' '), l.slice(3).join(' ')], uni(l.join(''))); // lines that begin at the right
});

test('pdf paragraphs: Chinese and Japanese lines have no spaces between them', async () => {
  const s = '本协议自年起生效一方不得转让其权利', w = (t, x, y) => words(codes(t), x, y, 10, 'F4'); await same(w('本协议自', 72, 700) + w('2030', 114.5, 700) + w('年起生效', 157, 700) + w('一方不得转让其权利', 72, 688), '本协议自2030年起生效一方不得转让其权利', uni(s + '0123')); // a small gap beside figures is no space
  await same(w(s, 72, 700) + w('本协议自', 72, 688) + w(s, 72, 676), [s + '本协议自', s], uni(s)); // one more sign would have fitted
});

test('pdf paragraphs: a large first letter, words from a scan, fields', async () => {
  await same(words('E IT ENACTED by the authority of the', 92, 700, 10, 'F2') + words('B', 72, 686, 36, 'F2') + words('same, and of others, that this', 92, 688, 10, 'F2') + at('is a law.', 676), 'BE IT ENACTED by the authority of the same, and of others, that this is a law.');
  const apart = ['Words', 'far', 'apart'].map((t, i) => words(t, 72 + 50 * i, 700, 10, 'F2')).join(''); await same({ c: 'q 612 0 0 792 0 0 cm /Im1 Do Q 3 Tr ' + apart, res: '/XObject<</Im1 50 0 R>>' }, 'Words far apart', { objects: { 50: { dict: '/Subtype/Image', data: 'x' } } }); await same(apart, 'Words\tfar\tapart');
  await same({ c: at(['Name of the buyer', 'and of the supplier']), more: '/Annots[70 0 R]' }, ['Name of the buyer and of the supplier', 'ann@example.org'], { objects: { 70: '<</Type/Annot/Subtype/Widget/FT/Tx/Rect[72 671.3 200 684.7]/V(ann@example.org)>>' } });
});

test('pdf paragraphs: random texts come back word for word', async () => {
  const rnd = random(7), any = rnd.pick, some = (a, b) => a + (rnd() * (b - a + 1) | 0);
  const WORDS = 'the of and to in a is that for it as was with be by on not he his but at are this have from or had an they which one you were all her she there would their we him been has when who will no more if out so up said what its about than into them can only other time new some could these two may first then do any like my now over such our man me even most made after also did many off before must well back through years much where your way down should because long each just state those people too little good world make very still see own work men day get here between both life being under never same another know while last might us great old year come since against go came right used take three'.split(' ');
  for (let run = 0; run < 150; run++) {
    const paras = Array.from({ length: some(4, 25) }, () => { const t = Array.from({ length: some(3, 90) }, () => any(WORDS)).join(' '); return t[0].toUpperCase() + t.slice(1) + '.'; }), way = any(['gap', 'indent', 'hang']), width = some(38, 80), step = any([12, 13, 14, 20]), head = rnd() < 0.5, foot = rnd() < 0.5, columns = width < 44 && rnd() < 0.7 ? 2 : 1, high = some(20, 45), gap = way === 'gap' ? some(Math.ceil(step * 0.4), step) : 0;
    const pages = []; let col = columns, y = 0, c = '', count = 0; const flush = () => { if (c) pages.push(c); c = ''; count = 0; }, turn = () => { if (++col >= columns) { flush(); col = 0; } y = 730; };
    // A paragraph of one full line could be anything without a gap, so there are none.
    for (const [i, t] of paras.entries()) { let l = broken(t, width - (way === 'gap' ? 0 : 3)); if (way !== 'gap' && l.length < 2 && t.length > width - 15) l = [paras[i] = 'Short.']; y -= gap; l.forEach((s, k) => { if (y < 730 - high * step + 1 || y < 120 || !pages.length && !c && !k && !i) turn(); const set = way === 'indent' ? !k : way === 'hang' ? !!k : false; c += at(s, y, { x: 60 + 250 * col + (set ? 15 : 0) }); y -= step; }); }
    flush(); const n = pages.length, sheets = pages.map((p, i) => (head ? at('Agreement of the parties', 770) : '') + p + (foot ? at('Page ' + (i + 1), 40, { x: 280 }) : '')), top = head && n > 1 ? ['Agreement of the parties'] : [], end = foot && n > 1 ? ['Page #'] : [];
    const want = [...(head && n < 2 ? ['Agreement of the parties'] : top), ...paras, ...(foot && n < 2 ? ['Page 1'] : end)]; assert.deepEqual((await read(sheets)).split('\n\n'), want, 'run ' + run + ' ' + [way, 'width ' + width, 'step ' + step, 'columns ' + columns, 'pages ' + n].join(', '));
  }
});

test('pdf paragraphs: nothing makes it slow', async () => {
  await quick(9000, () => read(at('x' + '.'.repeat(60000) + 'y'))); await quick(9000, () => read(at(Array.from({ length: 4000 }, () => 'a line'), 80000, { step: 13 }))); await quick(9000, async () => { const t = await read(Array.from({ length: 400 }, (_, i) => at('Agreement of the parties', 760) + at(['Text of ' + 'abcdefghij'[i % 10] + i + 'x', ...a]) + at('Page ' + (i + 1), 40))); assert.equal(t.split('Agreement of the parties').length, 2); });
  await quick(9000, () => read(Array.from({ length: 165 }, (_, i) => Array.from({ length: 24 }, (_, k) => (7 * i + 3 * k) % 5 ? at(String(100 + i), 6000 - 14 * i, { x: 40 + 40 * k }) : '').join('')).join(''))); // a table of thousands of figures
  await quick(9000, () => read(Array.from({ length: 3000 }, (_, i) => i % 600 + ' ' + (i * 7) % 790 + ' m ' + (i % 600 + 80) + ' ' + (i * 7) % 790 + ' l S ' + i % 600 + ' 0 m ' + i % 600 + ' 790 l S ').join('') + at([...g, ...a], 700))); // a drawing of thousands of lines
});

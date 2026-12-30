// Table separators across file types, and empty lines in Word and LibreOffice cells. Empty lines in PDFs are in pdf-paras.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, zip, Engine as E } from './diffy.mjs';
import { drawn, words } from './pdf-make.mjs';

// A table of one row. A cell is a list of its lines, each a paragraph, or one string with line breaks; a line can be { t: its words, end: 'del' } too.
const run = (s, more = '') => s ? '<w:r>' + more + '<w:t xml:space="preserve">' + s + '</w:t></w:r>' : '', lines = (s, f, br) => s.split('\n').map(f).join(br);
const para = l => typeof l === 'string' ? '<w:p>' + lines(l, s => run(s), '<w:r><w:br/></w:r>') + '</w:p>' : '<w:p><w:pPr><w:rPr><w:' + l.end + '/></w:rPr></w:pPr>' + (l.gone ? '<w:del><w:r><w:delText>' + l.gone + '</w:delText></w:r></w:del>' : run(l.t || '', l.end === 'vanish' ? '<w:rPr><w:vanish/></w:rPr>' : '')) + '</w:p>';
const word = async (...cells) => (await readFile('a.docx', zip({ 'word/document.xml': '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tr>' + cells.map(c => '<w:tc>' + [].concat(c).map(para).join('') + '</w:tc>').join('') + '</w:tr></w:tbl></w:body></w:document>' }))).trim();
const NS = ['office', 'text', 'table', 'style'].map(n => 'xmlns:' + n + '="urn:oasis:names:tc:opendocument:xmlns:' + n + ':1.0"').join(' '), HIDDEN = '<office:automatic-styles><style:style style:name="H" style:family="paragraph"><style:text-properties text:display="none"/></style:style></office:automatic-styles>';
const odt = async (...cells) => (await readFile('a.odt', zip({ mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml': '<office:document-content ' + NS + '>' + HIDDEN + '<office:body><office:text><table:table><table:table-row>' + cells.map(c => '<table:table-cell>' + [].concat(c).map(l => l.t ? '<text:p text:style-name="H">' + l.t + '</text:p>' : '<text:p>' + lines(l, s => s, '<text:line-break/>') + '</text:p>').join('') + '</table:table-cell>').join('') + '</table:table-row></table:table></office:text></office:body></office:document-content>' }))).trim();

test('cells: a tally at the end of a row is text, even before empty cells', async () => {
  const pdf = async (...cells) => (await readFile('tally.pdf', drawn(cells.map((s, i) => {
    const x = 50 + 140 * i;
    return x + ' 650 140 70 re S ' + (s ? words(s, x + 10, 690) : '');
  }).join('')))).trim();
  for (const read of [word, odt, pdf]) {
    const a = await read('Votes', '|', ''), b = await read('Votes', '||', '');
    assert.equal(a, 'Votes | |'); assert.equal(b, 'Votes | ||');
    assert.equal(await read('Votes', '', ''), 'Votes');
    assert.equal(await read('Votes', '', 'Yes |'), 'Votes |  | Yes |');
    const M = E.compare(a, b);
    assert.ok(M.order.length);
    assert.equal(E.merge(M, () => true), b); assert.equal(E.merge(M, () => false, false), a);
  }
});

test('Word: a merged label keeps the answer under its heading, regardless of what the answer says', async () => {
  const cell = (t, span = 1) => '<w:tc><w:tcPr><w:gridSpan w:val="' + span + '"/></w:tcPr>' + para(t) + '</w:tc>';
  const row = cells => '<w:tr>' + cells + '</w:tr>';
  const head = row(['Amount', 'Item', 'Approved', 'Denied'].map(t => cell(t)).join(''));
  const read = (cells, labels = head) => readFile('approval.docx', zip({ 'word/document.xml':
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tblGrid>' +
    '<w:gridCol/>'.repeat(4) + '</w:tblGrid>' + labels + row(cell('500') + cells) + '</w:tbl></w:body></w:document>' }));
  for (const answer of ['X', '✓', '☑', 'Yes', 'Pending']) {
    const yes = await read(cell('Rent') + cell(answer) + cell(''));
    const no = await read(cell('Rent', 2) + cell(answer));
    assert.equal(no, await read(cell('Rent') + cell('') + cell(answer)));
    assert.ok(E.compare(yes, no).order.length);
  }
  assert.equal(await read(cell('Rent', 2) + cell('X'), ''), '500 | Rent |  | X\n');
});

test('Word: column positions follow the grid through grouped headings, multiple spans and skipped cells', async () => {
  const row = (list, skip = 0) => '<w:tr><w:trPr><w:gridBefore w:val="' + skip + '"/></w:trPr>' + list.map(([s, n = 1]) =>
    '<w:tc><w:tcPr><w:gridSpan w:val="' + n + '"/></w:tcPr>' + para(s) + '</w:tc>').join('') + '</w:tr>';
  const head = row([['Item', 2], ['Approved', 2], ['Denied', 2]]);
  const read = data => readFile('form.docx', zip({ 'word/document.xml':
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tblGrid>' +
    '<w:gridCol/>'.repeat(6) + '</w:tblGrid>' + head + data + '</w:tbl></w:body></w:document>' }));
  const top = 'Item |  | Approved |  | Denied\n\n';
  for (const mark of ['X', 'Yes', '☑', '500']) {
    const a = await read(row([['Rent', 2], [mark], [''], [''], ['']]));
    const b = await read(row([['Rent', 2], ['', 2], [mark, 2]]));
    assert.equal(a, top + 'Rent |  | ' + mark + '\n');
    assert.equal(b, top + 'Rent |  |  |  | ' + mark + '\n');
    assert.equal(b, await read(row([['Rent'], [''], [''], [''], [mark], ['']])));
    assert.equal(await read(row([['', 2], [mark, 2]], 2)), top + ' |  |  |  | ' + mark + '\n');
    assert.ok(E.compare(a, b).order.length);
  }
});

test('Word: a descending rating scale is a grid unless it labels bits or bytes', async () => {
  const cell = (text, width = 1) => '<w:tc><w:tcPr><w:gridSpan w:val="' + width + '"/></w:tcPr>' + para(text) + '</w:tc>';
  const read = async (heading, label, gap, count = 8) => {
    const top = cell(heading) + Array.from({ length: count }, (_, i) => cell(String(count - i - 1))).join('');
    const data = cell(label) + cell('', gap) + cell('X') + cell('').repeat(count - gap - 1);
    const rows = [top, data].map(r => '<w:tr>' + r + '</w:tr>').join('');
    const grid = '<w:tblGrid>' + '<w:gridCol/>'.repeat(count + 1) + '</w:tblGrid>';
    return readFile('scale.docx', zip({ 'word/document.xml': '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl>' +
      grid + rows + '</w:tbl></w:body></w:document>' }));
  };
  for (const count of [8, 11]) {
    const a = await read('Days per week', 'Home care', 2, count), b = await read('Days per week', 'Home care', 3, count);
    assert.match(a, /Home care \|  \|  \| X\n$/); assert.match(b, /Home care \|  \|  \|  \| X\n$/);
    assert.ok(E.compare(a, b).order.length);
  }
  assert.match(await read('Bit', 'Flags', 2), /Flags \|  \| X\n$/);
  assert.match(await read('Description', 'Byte 1', 2), /Byte 1 \|  \| X\n$/);
});

test('LibreOffice: repeated cells count just like separately written cells, including beside a span', async () => {
  const cell = (t, n = 1) => '<table:table-cell table:number-columns-repeated="' + n + '"><text:p>' + t + '</text:p></table:table-cell>';
  const read = cells => readFile('schedule.odt', zip({ mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml':
    '<office:document-content ' + NS + '><office:body><office:text><table:table><table:table-row>' +
    cells + '</table:table-row></table:table></office:text></office:body></office:document-content>' }));
  const rent = cell('Rent'), covered = '<table:table-cell table:number-columns-spanned="2"><text:p>Rent</text:p></table:table-cell><table:covered-table-cell/>';
  assert.equal(await read(rent + cell('', 2) + cell('500')), 'Rent |  |  | 500\n');
  assert.equal(await read(covered + cell('500') + cell('', 2)), 'Rent |  | 500\n');
  for (const t of ['', 'Yes', '20']) assert.equal(await read(covered + cell(t, 3) + cell('500')), await read(covered + cell(t).repeat(3) + cell('500')));
  await assert.rejects(read(cell('', 1000000000) + cell('500')), /damaged/);
  await assert.rejects(read(cell('', 10000) + cell('', 10000) + cell('500')), /damaged/);
  await assert.rejects(read(cell('a'.repeat(5000), 10000)), /damaged/);
});

test('LibreOffice: a cell spanning rows and columns occupies each position once', async () => {
  const cell = (s, attr = '') => '<table:table-cell' + attr + '><text:p>' + s + '</text:p></table:table-cell>';
  const row = s => '<table:table-row>' + s + '</table:table-row>', cover = '<table:covered-table-cell/>';
  const read = rows => readFile('payments.odt', zip({ mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml':
    '<office:document-content ' + NS + '><office:body><office:text><table:table>' + rows + '</table:table></office:text></office:body></office:document-content>' }));
  const blanks = cell('', ' table:number-columns-repeated="2"'), rent = cell('Rent'), price = cell('500');
  const waived = cell('Waived', ' table:number-rows-spanned="2"');
  const a = await read(row(cell('Service') + cell('Waived')) + row(rent + blanks + price + cell('')));
  const b = await read(row(cell('Service') + waived) + row(rent + cover + blanks + price));
  assert.equal(a, 'Service | Waived\n\nRent |  |  | 500\n');
  assert.equal(b, 'Service | Waived\n\nRent |  |  |  | 500\n');
  assert.equal(b, await read(row(cell('Service') + waived) + row(rent + cover + cell('').repeat(2) + price)));
  const area = cell('Free', ' table:number-rows-spanned="3" table:number-columns-spanned="2"');
  const below = row(rent + cover.repeat(2) + price);
  assert.equal(await read(row(cell('Item') + area + cover + price) + below.repeat(2) + row(rent + price)),
    'Item | Free |  | 500\n\nRent |  |  | 500\n\nRent |  |  | 500\n\nRent | 500\n');
  await assert.rejects(read(row(waived) + row(cover + cell('', ' table:number-columns-repeated="16384"'))), /damaged/);
});

test('PDF: unrelated fields around an untagged table leave its columns intact', async () => {
  const field = (x, y) => '<</Type/Annot/Subtype/Widget/FT/Tx/Rect[' + [x, y, x + 90, y + 14].join(' ') + ']>>';
  const below = [320, 290, 260, 230].map(y => field(72, y)).join('');
  const read = (value, x, extra) => {
    const price = Array.isArray(value) ? words(value[0], x, 588) + words(value[1], x + 26, 588) : words(value, x, 588);
    const c = words('Item', 72, 620) + words('Debit', 224, 620) + words('Credit', 355, 620) + words('Rent', 72, 588) + price;
    return readFile('statement.pdf', drawn({ c, more: '/Annots[' + below + extra + ']' }));
  };
  for (const value of ['500 USD', 'USD 500', ['500', 'USD'], '500', 'X']) {
    for (const extra of ['', field(72, 350), field(72, 700), field(72, 638), field(450, 620), field(72, 560)]) {
      const head = 'Item\tDebit\tCredit\n\nRent\t', price = [].concat(value).join(' ');
      assert.equal(await read(value, 224, extra), head + price + '\n');
      assert.equal(await read(value, 355, extra), head + '|\t' + price + '\n');
    }
  }
});

test('PDF: attaching a checkbox to a printed label preserves the amount’s column', async () => {
  const fields = Array.from({ length: 7 }, (_, i) => '<</Type/Annot/Subtype/Widget/FT/Tx/Rect[72 ' + (350 - i * 30) + ' 190 ' + (364 - i * 30) + ']>>');
  const read = (amount, x, state, count, box) => {
    const tick = '<</Type/Annot/Subtype/Widget/FT/Btn/AS/' + state + '/Rect[' + box + ' 586 ' + (box + 12) + ' 598]>>';
    const c = words('Item', 72, 620) + words('Debit', 224, 620) + words('Credit', 355, 620) + words('Rent', 72, 588) + words(amount, x, 588);
    return readFile('form.pdf', drawn({ c, more: '/Annots[' + fields.slice(0, count).join('') + tick + ']' }));
  };
  for (const count of [4, 5, 7]) for (const box of [34, 45, 52, 440]) for (const state of ['Off', 'Yes']) {
    const a = await read('500', 224, state, count, box), b = await read('500', 355, state, count, box);
    assert.match(a, state === 'Off' ? /☐/ : /☒/);
    assert.match(a, /Rent\t500/);
    assert.match(b, /Rent\t\|\t500/);
    assert.ok(E.compare(a, b).order.length);
  }
});

const WORK = ['Kitchen, new sink', 'Bathroom, two taps', 'Hallway, paint', 'Garden, fence'], SAID = WORK.join(' ');
test('cells: an amount that moves to another line of its cell shows', async () => {
  for (const read of [word, odt]) for (const join of [l => l, l => l.join('\n')]) { // with Enter after each line, and with Shift+Enter
    const row = l => read(join(WORK), join(l)), [p, q] = [await row(['20', '500', '', '30']), await row(['20', '', '500', '30'])]; assert.equal(p, SAID + ' | 20 500 // 30'); assert.equal(q, SAID + ' | 20 // 500 30');
    const M = E.compare(p, q); assert.ok(M.order.length > 0 && M.order.every(id => !['space', 'typo'].includes(M.hunks[id].cat))); // and not as a kind that the normal view hides
    assert.equal(await row(['', '20', '500', '30']), SAID + ' | // 20 500 30'); assert.equal(await row(['', '', '500']), SAID + ' | // // 500'); assert.equal(await row(['20', '', '', '30']), SAID + ' | 20 // // 30');
    assert.equal(await read(join(['Kitchen', '', 'Hallway']), join(['20', '500', '30'])), 'Kitchen // Hallway | 20 500 30'); // the words can be the ones that move
    assert.equal(await row(['20', '/', '30']), SAID + ' | 20 / 30'); assert.notEqual(await row(['20', '', '30']), await row(['20', '/', '30'])); // a stroke that somebody typed is no empty line
  }
});

test('cells: no slash where an empty line tells nothing', async () => {
  for (const read of [word, odt]) {
    assert.equal(await read(WORK, ['20', '500', '40', '30']), SAID + ' | 20 500 40 30'); assert.equal(await read(WORK, ['20', '500', '', '']), SAID + ' | 20 500'); assert.equal(await read(WORK, ['', '']), SAID); // none, or only below the last value
    assert.equal(await read(['For the Company:', '', '', 'Name: Ann Hill'], '', ['For the Contractor:', '', '', 'Name: Bo Baker']), 'For the Company: Name: Ann Hill |  | For the Contractor: Name: Bo Baker'); // room to sign, in both
    assert.equal(await read('Payment', ['The buyer pays in May.', '', 'Late payment costs more.']), 'Payment | The buyer pays in May. Late payment costs more.'); assert.equal(await read(['One.', '', 'Two.']), 'One. Two.'); // paragraphs set apart, beside a heading or nothing
  }
});

test('cells: a line still counts below the last words beside it, for those may have wrapped', async () => {
  for (const read of [word, odt]) { const row = l => read(['Kitchen, with a new sink of steel and taps', 'Bathroom'], l); assert.equal(await row(['20', '', '', '500']), 'Kitchen, with a new sink of steel and taps Bathroom | 20 // // 500'); assert.notEqual(await row(['20', '', '500']), await row(['20', '', '', '500'])); }
});

// A contract in two languages, side by side in one row: a heading, a paragraph and an empty line for each clause.
const ENGLISH = 'The buyer pays the price within thirty days of the date of the invoice, without any deduction.', GERMAN = 'Der Käufer zahlt den Preis ohne Abzug innerhalb von dreißig Tagen ab Rechnungsdatum.', clauses = (heads, text, apart = () => true) => heads.flatMap((t, i) => [...(i && apart(i) ? [''] : []), t, text]);
test('cells: empty lines between the paragraphs of two texts say nothing, but those between values beside a text do', async () => {
  const en = ['Delivery', 'Payment', 'Rights', 'Term'], de = ['Lieferung', 'Zahlung', 'Rechte', 'Dauer'], said = en.flatMap(t => [t, ENGLISH]).join(' ') + ' | ' + de.flatMap(t => [t, GERMAN]).join(' ');
  for (const read of [word, odt]) {
    assert.equal(await read(clauses(en, ENGLISH), clauses(de, GERMAN)), said); assert.equal(await read(clauses(en, ENGLISH, i => i !== 1), clauses(de, GERMAN)), said); // one empty line less
    assert.equal(await read([...clauses(en, ENGLISH, i => i !== 1), '2027'], [...clauses(de, GERMAN), '2027']), said.replace(' | ', ' 2027 | ') + ' 2027'); // a figure by itself makes no column
    const CHINESE = '买方应在发票开具之日起三十日内支付全部价款，不得作任何扣减。', zh = ['交付', '付款', '权利', '期限']; assert.ok(!(await read(clauses(en, ENGLISH, i => i !== 1), clauses(zh, CHINESE))).includes('/')); // where a sentence has few characters
    assert.equal(await read([ENGLISH, GERMAN], ['500', '', '', '300']), ENGLISH + ' ' + GERMAN + ' | 500 // // 300'); assert.equal(await read(ENGLISH, ['500', '', '300']), ENGLISH + ' | 500 // 300'); // a paragraph can take several lines
    assert.equal(await read(clauses(en, ENGLISH), clauses(de, GERMAN), ['500', '300']), said + ' | 500 300'); // nor do they beside a short column that has ended
    const REMARK = 'All prices are without tax, which is added on the day on which the invoice is sent out.'; assert.equal(await read([ENGLISH, GERMAN], ['500', '', '300', REMARK]), ENGLISH + ' ' + GERMAN + ' | 500 // 300 ' + REMARK); assert.equal(await read([ENGLISH, GERMAN], [...WORK, ...WORK, '', 'Attic', ENGLISH]), ENGLISH + ' ' + GERMAN + ' | ' + SAID + ' ' + SAID + ' // Attic ' + ENGLISH); // amounts, or a list, with one long remark
  }
});

test('cells: a line that is deleted or hidden whole is no empty line', async () => {
  const row = (...l) => word(WORK, l), kept = SAID + ' | 20 500 30', slash = SAID + ' | 20 // 500 30';
  for (const end of ['del', 'moveFrom', 'vanish']) assert.equal(await row('20', { end, gone: '75' }, '500', '30'), kept); // selected and deleted, or moved away
  assert.equal(await row({ t: '20', end: 'del' }, '', '500', '30'), kept); assert.equal(await row({ t: '20', end: 'del' }, { end: 'del', gone: '75' }, '', '500', '30'), kept); // erased backwards, into the line above
  assert.equal(await row('20', { end: 'del', gone: '75' }, '', '500', '30'), slash); assert.equal(await row('20', { end: 'ins' }, '500', '30'), slash); // an empty line below a deleted one stays
  assert.equal(await word([...WORK.slice(0, 3), { t: 'Garden, fence', end: 'del' }], ['', '20']), SAID + ' | // 20'); // the next cell starts anew
  assert.equal(await odt(WORK, ['20', { t: '75' }, '500']), SAID + ' | 20 500');
});

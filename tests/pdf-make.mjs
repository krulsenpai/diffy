// Builds PDF files for the tests, as zip() in diffy.mjs builds Word files. The locks are made with Node's own
// cryptography, so a mistake in the reader can't hide behind the same mistake here.
import { createHash, createCipheriv, randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
const bin = b => Buffer.from(b).toString('latin1'), buf = s => Buffer.from(s, 'latin1'), hex = b => '<' + Buffer.from(b).toString('hex') + '>', num = (n, w) => String(n).padStart(w, '0');
export const flate = (s, o) => bin(deflateSync(typeof s === 'string' ? buf(s) : s, o));

// Each glyph is half as wide as it is tall. Draw a one-pixel image at any size.
export const EVEN = '<</Type/Font/Subtype/Type1/BaseFont/Even/Encoding/WinAnsiEncoding/FirstChar 32/Widths[' + Array(224).fill(500).join(' ') + ']>>';
export const picture = { dict: '/Type/XObject/Subtype/Image/Width 1/Height 1/ColorSpace/DeviceGray/BitsPerComponent 8', data: 'x' };
export const IMG = '/XObject<</Im1 50 0 R>>';
export const pic = (w, h, x = 0, y = 0) => 'q ' + w + ' 0 0 ' + h + ' ' + x + ' ' + y + ' cm /Im1 Do Q\n';
export function bars(xs, ys) {
  const rule = (x, y, a, b) => x + ' ' + y + ' m ' + a + ' ' + b + ' l S ';
  return xs.map(x => rule(x, ys[0], x, ys.at(-1))).join('') + ys.map(y => rule(xs[0], y, xs.at(-1), y)).join('');
}

const md5 = (...l) => createHash('md5').update(Buffer.concat(l.map(x => Buffer.from(x)))).digest();
export function rc4(key, data) {
  const s = Array.from({ length: 256 }, (_, i) => i), out = Buffer.alloc(data.length); let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) % 256; [s[i], s[j]] = [s[j], s[i]]; }
  for (let k = 0, i = 0, q = 0; k < data.length; k++) { i = (i + 1) % 256; q = (q + s[i]) % 256; [s[i], s[q]] = [s[q], s[i]]; out[k] = data[k] ^ s[(s[i] + s[q]) % 256]; }
  return out;
}
const cbc = (key, data, iv, pad) => { const c = createCipheriv('aes-' + key.length * 8 + '-cbc', key, iv); c.setAutoPadding(pad); return Buffer.concat([c.update(data), c.final()]); };
const PAD = buf('(\xBFN^Nu\x8AAd\x00NV\xFF\xFA\x01\x08..\x00\xB6\xD0h>\x80/\x0C\xA9\xFEdSiz'), padded = p => Buffer.concat([buf(p), PAD]).subarray(0, 32);
// The hash of the newest files (ISO 32000-2, algorithm 2.B); u: the user's entry, for the owner's password.
function hash6(pass, salt, u = Buffer.alloc(0)) {
  let k = createHash('sha256').update(Buffer.concat([pass, salt, u])).digest();
  for (let i = 0, last = 0; i < 64 || last > i - 32; i++) {
    const e = cbc(k.subarray(0, 16), Buffer.concat(Array(64).fill(Buffer.concat([pass, k, u]))), k.subarray(16, 32), false);
    k = createHash(['sha256', 'sha384', 'sha512'][Number(BigInt('0x' + e.subarray(0, 16).toString('hex')) % 3n)]).update(e).digest(); last = e[e.length - 1];
  }
  return k.subarray(0, 32);
}
// o: V, R, bits (key length), cfm ('V2', 'AESV2', 'AESV3'), user (the password, '' for none), meta (EncryptMetadata),
// words and streams (whether each is encrypted), more (further text for the dictionary), said (a wrong Length to state)
export function lock({ V, R, bits = 40, cfm, user = '', owner = 'the owner', meta = true, words = true, streams = true, more = '', said, filter = 'Standard' }) {
  const id = randomBytes(16), P = -3392, p4 = Buffer.alloc(4); p4.writeInt32LE(P); const n = bits / 8; let key, entries;
  if (V < 5) {
    const strong = (k, rounds = 50) => { for (let i = 0; R > 2 && i < rounds; i++) k = md5(k.subarray(0, n)); return k.subarray(0, n); }, passes = (k, d) => { for (let i = 0; i < (R > 2 ? 20 : 1); i++) d = rc4(k.map(x => x ^ i), d); return d; };
    const O = passes(strong(md5(padded(owner))), padded(user));
    key = strong(md5(padded(user), O, p4, id, R > 3 && !meta ? Buffer.alloc(4, 255) : Buffer.alloc(0)));
    const U = R > 2 ? Buffer.concat([passes(key, md5(PAD, id)), Buffer.alloc(16)]) : rc4(key, PAD);
    entries = '/O ' + hex(O) + '/U ' + hex(U); if (V === 4 && n < 16) key = Buffer.concat([key, Buffer.alloc(16 - n)]);
  } else {
    key = randomBytes(32); const hash = R > 5 ? hash6 : (p, s, u = Buffer.alloc(0)) => createHash('sha256').update(Buffer.concat([p, s, u])).digest(), z = Buffer.alloc(16);
    const make = (pass, u) => { const a = randomBytes(8), b = randomBytes(8); return [Buffer.concat([hash(buf(pass), a, u), a, b]), cbc(hash(buf(pass), b, u), key, z, false)]; };
    const [U, UE] = make(user), [O, OE] = make(owner, U); entries = '/O ' + hex(O) + '/U ' + hex(U) + '/OE ' + hex(OE) + '/UE ' + hex(UE);
  }
  const filters = V > 3 ? '/CF<</StdCF<</CFM/' + cfm + '/AuthEvent/DocOpen/Length ' + n + '>>>>/StmF/' + (streams ? 'StdCF' : 'Identity') + '/StrF/' + (words ? 'StdCF' : 'Identity') : '';
  const own = (n, aes) => md5(key, [n & 255, n >> 8 & 255, n >> 16 & 255, 0, 0], aes ? buf('sAlT') : []).subarray(0, Math.min(16, key.length + 5));
  const hide = (n, s) => { const d = buf(s); if (V < 4 || cfm === 'V2') return bin(rc4(own(n, false), d)); const iv = randomBytes(16); return bin(Buffer.concat([iv, cbc(V > 4 ? key : own(n, true), d, iv, true)])); };
  return { id, dict: '<</Filter/' + filter + '/V ' + V + '/R ' + R + '/P ' + P + (said !== null ? '/Length ' + (said ?? bits) : '') + entries + filters + (meta ? '' : '/EncryptMetadata false') + more + '>>', word: (n, s) => words ? hide(n, s) : s, stream: (n, s) => streams ? hide(n, s) : s };
}
// objects: { number: 'its text' or { dict: '/Key value', data: 'bytes' } }. o: root (1), table ('old', 'new', 'both' as Word
// writes it, or 'none'), inside (numbers of the objects to keep in a stream), lock (from lock()), before (junk ahead of the
// header), updates ([{ objects, free, inside }], saved after the rest as an editor does)
export function pdf(objects, o = {}) {
  const before = o.before || '', key = o.lock, table = o.table || 'old'; let out = '%PDF-1.7\n%\xE2\xE3\xCF\xD3\n', prev = null, size = 0, extra = 100;
  const hidden = (n, s) => key ? s.replace(/\(([^()\\]*)\)/g, (m, t) => hex(buf(key.word(n, t)))) : s;
  for (const part of [{ objects, inside: o.inside }, ...(o.updates || [])]) {
    const at = new Map(), inside = part.inside || [], put = (n, s) => { at.set(n, out.length); out += n + ' 0 obj\n' + s + '\nendobj\n'; };
    const stream = (n, dict, data, plain) => { const d = key && !plain ? key.stream(n, data) : data; put(n, '<<' + hidden(n, dict) + (/\/Length\b/.test(dict) ? '' : '/Length ' + d.length) + '>>stream\n' + d + '\nendstream'); };
    for (const [k, x] of Object.entries(part.objects)) if (!inside.includes(+k)) { if (typeof x === 'string') put(+k, hidden(+k, x)); else stream(+k, x.dict || '', x.data); }
    if (inside.length) {
      const pack = extra++, bodies = inside.map(k => part.objects[k]), heads = inside.map((k, i) => k + ' ' + bodies.slice(0, i).reduce((s, b) => s + b.length + 1, 0)).join(' ') + ' ';
      stream(pack, '/Type/ObjStm/N ' + inside.length + '/First ' + heads.length + '/Filter/FlateDecode', flate(heads + bodies.join(' '))); inside.forEach((k, i) => at.set(k, [pack, i]));
    }
    const lockAt = 99; if (key && prev === null) put(lockAt, key.dict);
    size = Math.max(size, ...at.keys(), ...(part.free || [])) + 1;
    const root = '/Root ' + (o.root || 1) + ' 0 R' + (key ? '/Encrypt ' + lockAt + ' 0 R/ID[' + hex(key.id) + hex(key.id) + ']' : ''), older = p => p === null ? '' : '/Prev ' + p;
    // Rows of the new table: kind, place, index; packed as differences from the row above, as every program does.
    const asStream = (list, more) => {
      const n = extra++, here = out.length, rows = [...list, [n, here]].map(([k, a]) => [k, a === null ? [0, 0, 0] : Array.isArray(a) ? [2, ...a] : [1, a, 0]]).sort((a, b) => a[0] - b[0]); size = Math.max(size, n + 1);
      let above = Buffer.alloc(7); const data = Buffer.concat(rows.map(([, [t, a, b]]) => { const r = Buffer.alloc(7); r[0] = t; r.writeUInt32BE(a, 1); r.writeUInt16BE(b, 5); const d = Buffer.concat([Buffer.of(2), r.map((x, i) => x - above[i])]); above = r; return d; }));
      stream(n, '/Type/XRef/Size ' + size + '/W[1 4 2]/Index[' + rows.map(([k]) => k + ' 1').join(' ') + ']' + root + more + '/Filter/FlateDecode/DecodeParms<</Predictor 12/Columns 7>>', flate(data), true); return here;
    };
    const asText = (list, more) => { const here = out.length; out += 'xref\n' + list.map(([k, a]) => k + ' 1\n' + (typeof a === 'number' ? num(a, 10) + ' 00000 n \n' : num(0, 10) + ' 65535 f \n')).join('') + 'trailer\n<</Size ' + size + root + more + '>>\n'; return here; };
    const all = [[0, null], ...at, ...(part.free || []).map(k => [k, null])];
    if (table === 'none') continue;
    if (table === 'new') prev = asStream(all, older(prev));
    else { prev = asText(all, older(prev)); if (table === 'both') { const s = asStream([...at].filter(([, a]) => Array.isArray(a)), ''), p = out.length; out += 'xref\n0 0\ntrailer\n<</Size ' + size + root + older(prev) + '/XRefStm ' + s + '>>\n'; prev = p; } }
    out += 'startxref\n' + prev + '\n%%EOF\n';
  }
  return new Uint8Array(buf(before + out));
}
// One line of text on each page: 1 catalog, 2 page tree, 3 font, then a page and its content for each line (4 and 5, 6 and 7, …).
export const pagesOf = lines => ({ 1: '<</Type/Catalog/Pages 2 0 R/Note(top of the file)>>', 2: '<</Type/Pages/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Kids[' + lines.map((_, i) => 4 + i * 2 + ' 0 R').join(' ') + ']/Count ' + lines.length + '>>', 3: '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
  ...Object.fromEntries(lines.flatMap((s, i) => [[4 + i * 2, '<</Type/Page/Parent 2 0 R/Contents ' + (5 + i * 2) + ' 0 R>>'], [5 + i * 2, { dict: '/Filter/FlateDecode', data: flate('BT /F1 12 Tf 72 700 Td (' + s + ') Tj ET') }]])) });
// Pages that draw what they are told: each is its commands, or { c: commands, res: 'more resources', more: 'more of the page' }.
// o: fonts ({ F2: 'its dictionary' } beside F1, Helvetica), objects (numbered from 50), root ('more of the catalog'), and pdf()'s own.
export const drawn = (pages, o = {}) => {
  const list = [].concat(pages).map(p => typeof p === 'string' ? { c: p } : p), at = i => 10 + 2 * i, fonts = Object.entries(o.fonts || {}).map(([k, v]) => '/' + k + ' ' + v).join('');
  return pdf({ 1: '<</Type/Catalog/Pages 2 0 R' + (o.root || '') + '>>', 2: '<</Type/Pages/MediaBox[0 0 612 792]/Kids[' + list.map((_, i) => at(i) + ' 0 R').join(' ') + ']/Count ' + list.length + '>>', 3: '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
    ...Object.fromEntries(list.flatMap((p, i) => [[at(i), '<</Type/Page/Parent 2 0 R/Contents ' + (at(i) + 1) + ' 0 R/Resources<</Font<</F1 3 0 R' + fonts + '>>' + (p.res || '') + '>>' + (p.more || '') + '>>'], [at(i) + 1, p.raw || { data: p.c }]])), ...o.objects }, { ...o, root: 1 }); // o.root extends the catalog above. The trailer needs its object number.
};
export const words = (s, x = 72, y = 700, size = 12, font = 'F1') => 'BT /' + font + ' ' + size + ' Tf ' + x + ' ' + y + ' Td ' + (Array.isArray(s) ? '<' + s.map(c => num(c.toString(16), 4)).join('') + '>' : '(' + s.replace(/[\\()]/g, '\\$&') + ')') + ' Tj ET\n';
// A file's table for copying: { code: 'its text' }, w bytes a code.
export const copyTable = (map, w = 1) => { const h = (n, k) => num(n.toString(16), k), l = Object.entries(map); return { data: 'begincmap\n1 begincodespacerange <' + '00'.repeat(w) + '> <' + 'FF'.repeat(w) + '> endcodespacerange\n' + l.length + ' beginbfchar\n' + l.map(([c, t]) => '<' + h(+c, 2 * w) + '> <' + Array.from({ length: t.length }, (_, i) => h(t.charCodeAt(i), 4)).join('') + '>').join('\n') + '\nendbfchar\nendcmap' }; };
// A TrueType font with nothing in it but its own tables: [[platform, kind, { character code: number of its shape }, form]].
export function ttf(tables) {
  const u16 = (...l) => { const b = Buffer.alloc(l.length * 2); l.forEach((v, i) => b.writeUInt16BE(v & 0xFFFF, i * 2)); return b; }, u32 = (...l) => { const b = Buffer.alloc(l.length * 4); l.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b; };
  const made = tables.map(([, , map, form = 4]) => {
    const l = Object.entries(map).map(([c, g]) => [+c, g]).sort((a, b) => a[0] - b[0]);
    if (form === 0) { const b = Buffer.alloc(256); for (const [c, g] of l) b[c] = g; return Buffer.concat([u16(0, 262, 0), b]); }
    if (form === 6) return Buffer.concat([u16(6, 0, 0, l[0][0], l[l.length - 1][0] - l[0][0] + 1), u16(...Array.from({ length: l[l.length - 1][0] - l[0][0] + 1 }, (_, i) => map[l[0][0] + i] || 0))]);
    if (form === 12) return Buffer.concat([u16(12, 0), u32(0, 0, l.length), ...l.map(([c, g]) => u32(c, c, g))]);
    const s = [...l, [0xFFFF, 0]]; return Buffer.concat([u16(4, 0, 0, s.length * 2, 0, 0, 0), u16(...s.map(x => x[0])), u16(0), u16(...s.map(x => x[0])), u16(...s.map(([c, g]) => g - c)), u16(...s.map(() => 0))]);
  });
  let at = 4 + 8 * tables.length; const heads = tables.map(([p, k], i) => { const b = Buffer.concat([u16(p, k), u32(at)]); at += made[i].length; return b; }), cmap = Buffer.concat([u16(0, tables.length), ...heads, ...made]);
  return bin(Buffer.concat([u32(0x10000), u16(1, 0, 0, 0), buf('cmap'), u32(0, 28, cmap.length), cmap]));
}

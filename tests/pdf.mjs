// The PDF reader, cut out of diffy.html with the other file readers, so the tests run the code that ships.
import { filesPart } from './diffy.mjs';
import assert from 'node:assert/strict';

// A generous limit to catch hangs.
export async function quick(ms, run) {
  const start = performance.now();
  await run();
  const took = performance.now() - start;
  assert.ok(took < ms, 'took ' + Math.round(took) + ' ms');
}

const from = filesPart.indexOf('/* ---------- PDF: the file ---------- */'), letters = filesPart.indexOf('/* ---------- PDF: letters ---------- */');
if (from < 0 || letters < from) throw new Error('diffy.html: the PDF reader was not found');
export const source = filesPart.slice(from), fileSource = filesPart.slice(from, letters); // all of it, and its first layer
const NAMES = 'openPdf, Lexer, Ref, Op, inflate, ascii85, unpredict, md5, rc4, aes, glyphText, codesOf, readCMap, makeFont, typedWords, pageReader, readingOrder, pdfText, readPdf, namePages';
export const { openPdf, Lexer, Ref, Op, inflate, ascii85, unpredict, md5, rc4, aes, glyphText, codesOf, readCMap, makeFont, typedWords, pageReader, readingOrder, pdfText, readPdf, namePages } = new Function(filesPart + '\nreturn { ' + NAMES + ' };')();

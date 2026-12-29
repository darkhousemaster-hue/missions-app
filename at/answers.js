// Is a typed answer right? A part says how strict it is (answer_match):
//   exact     letter by letter; only capitals do not matter, and even those do
//             with answer_case_sensitive
//   spelling  accents, umlauts, spaces, signs of every kind and an article at
//             the front do not matter
//   typos     the same, and small slips pass
// It is always the whole answer, never a part of it: a part once let "eiter"
// through for "Heitere Fahne" in Rail Adventure.
'use strict';

const MATCHES = ['exact', 'spelling', 'typos'];

const ARTICLES = new Set(('der die das den dem des ein eine einen einem einer eines the a an '
  + 'le la les l un une il lo gli i uno una el los las unos unas').split(' '));
// Letters that are not another one with a sign on it.
const LETTERS = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ð: 'd', ł: 'l', ı: 'i', þ: 'th' };

// Only letters and digits count. words: one by one. all: everything that was
// written. core: the same without an article at the front, if something remains.
// One letter is an article only where a word follows ("a 1" is not "1", and "l 3"
// is not "3"). firm: what has to be there as it is, a Roman figure or a letter
// at the end, both in capitals ("XVIe siècle", "Karl V", "Vitamin C").
function read(text) {
  const plain = String(text).normalize('NFKD').replace(/\p{M}/gu, '');
  const words = plain.toLowerCase().replace(/[ßæœøđðłıþ]/g, c => LETTERS[c]).split(/[^\p{Lu}\p{Ll}\p{Lt}\p{Lo}\p{N}]+/u).filter(Boolean);
  const [first, next] = words, all = words.join('');
  const article = words.length > 1 && ARTICLES.has(first) && (first.length > 1 || (first === 'l' ? /^[aeiouyh]/ : /^\p{L}/u).test(next));
  return { words, all, core: article ? words.slice(1).join('') : all, firm: (plain.match(FIRM) || []).map(w => w.toLowerCase()) };
}
// ä, ae and a are the same, and so are ö and ü. Also in "Brüel", where an e
// follows of its own.
const loose = s => s.replace(/([aou])e+/g, '$1');

// Numbers stay exact. One in digits has no slips at all, and one in words is
// never a slip for another, alone or in a sentence: "drei Tore" is not "vier
// Tore", "seizième" is not "treizième", and "setenta" is not "sesenta". So a word
// is read for the numbers it is made of. Here are the beginnings of the number
// words in five languages, 0 to 20, then the tens, a hundred and a thousand, and
// what may stand between and after them. A dash: made of the others, or not one word.
const COUNT = [
  ['null ein|eins|erst zwei|zwo drei|drit vier funf|fuenf sechs|sech sieben|sieb acht|ach neun zehn elf zwolf|zwoelf - - - - - - - zwanzig', 'dreissig vierzig funfzig|fuenfzig sechzig siebzig achtzig neunzig', 'hundert', 'tausend', 'und|e|er|en|es|te|ter|ten|tes|ste|ster|sten|stes'],
  ['zero one|first two|second three|third four five|fif six seven eight|eigh nine|nin ten eleven twelve|twelf thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty|twentie', 'thirty|thirtie forty|fortie fifty|fiftie sixty|sixtie seventy|seventie eighty|eightie ninety|ninetie', 'hundred', 'thousand', 'and|th|ths'],
  ['zero un|premier deux|second trois quatr cinq|cinqu six sept huit neuf|neuv dix onz douz treiz quatorz quinz seiz - - - vingt', 'trent quarant cinquant soixant septant huitant|octant nonant', 'cent', 'mill|mil', 'et|e|s|iem'],
  ['zero un|prim du|second tre|terz quattr|quart cinqu|quint sei|sest sett|settim ott|ottav nov|non diec|decim undic dodic tredic quattordic quindic sedic diciassett diciott diciannov vent', 'trent quarant cinquant sessant settant ottant novant', 'cent', 'mill|mil', 'e|i|a|o|esim'],
  ['cero un|primer dos|segund tres|tercer cuatr|cuart cinc|quin|quint seis|sext siet|set|septim och|octav nuev|nov|noven diez|decim onc|undecim doc|duodecim trec catorc quinc dieciseis diecisiet diecioch diecinuev veint|vigesim', 'treint|trigesim cuarent|cuadragesim cincuent|quincuagesim sesent|sexagesim setent|septuagesim ochent|octogesim novent|nonagesim', 'cien|cient|ient|centesim', 'mil', 'y|e|i|a|o|as|os'],
].map(([ones, tens, hundred, thousand, between]) => {
  const worth = new Map(), put = (words, n) => words.split('|').forEach(w => { if (w !== '-') worth.set(w, n); });
  ones.split(' ').forEach((w, i) => put(w, i)); tens.split(' ').forEach((w, i) => put(w, 30 + i * 10)); put(hundred, 100); put(thousand, 1000); put(between, null);
  return { worth, parts: [...worth.keys()].sort((a, b) => b.length - a.length) };
});
// What the number words in a text add up to in one language, null if it only has
// what stands between them, undefined if it is no number. It is taken apart from
// the end, so that a long text takes no longer than it should. A plain sum will
// do, it only tells neighbours apart: "fiftenth" is five and ten, and still 15.
function sumOf({ worth, parts }, s) {
  const step = [], found = []; step[s.length] = '-';
  for (let i = s.length - 1; i >= 0; i--) step[i] = parts.find(w => step[i + w.length] && s.startsWith(w, i));
  for (let i = 0; i < s.length; i += step[i].length) { if (!step[i]) return undefined; found.push(worth.get(step[i])); }
  return found.every(v => v === null) ? null : found[0] === null ? undefined : found.reduce((sum, v) => sum + v, 0);
}
// The numbers in an answer, in one language. Number words side by side are one:
// "eighty-one", "vingt et un".
function numbersIn(language, words) {
  const found = []; let run = [], end = 0;
  for (const w of [...words, '#']) {
    const v = sumOf(language, w);
    if (v || v === 0 || (v === null && run.length)) { run.push(w); if (v !== null) end = run.length; continue; }
    if (end) found.push({ v: sumOf(language, run.slice(0, end).join('')), run: run.slice(0, end) });
    run = []; end = 0;
  }
  return found;
}
// Roman figures stay as they are, also with a French ending. Nobody asks for
// capitals in what is typed.
const FIRM = /(?<![\p{L}\p{N}])(?:[IVXLCDM]{2,}(?![\p{L}\p{N}])|(?:[IVXLCDM]{2,}|[IVX])(?:e|er|re|ere|eme)(?![\p{L}\p{N}])|[A-Z](?=[^\p{L}\p{N}]*$|\.))/gu;
const FIGURE = /^(m*(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3}))(?:e|er|re|ere|eme)?$/;
const figure = w => (FIGURE.exec(w) || [])[1] || w;
// Written small they could be another word too, so they only count against
// each other.
const small = words => words.filter(w => w.length > 1 && figure(w) === w && FIGURE.test(w) && COUNT.every(k => sumOf(k, w) == null));
// Does the typed answer name another number than the accepted one? Each number
// in it has to be one that belongs there. In "twexty-one" the "one" does too:
// no word is missing, the other one is misspelt. The language that can read most
// of the answer decides: half of "trente et un" is Italian as well.
function otherNumber(a, t) {
  if (!a.firm.every(f => t.words.some(w => figure(w) === figure(f)))) return true;
  const right = small(a.words); if (right.length && small(t.words).some(w => !right.includes(w))) return true;
  const partOf = (run, whole) => a.words.length === t.words.length && run.length < whole.length && run.every(w => whole.includes(w));
  const all = COUNT.map(language => { const ok = numbersIn(language, a.words); return { language, ok, reads: ok.flatMap(x => x.run).length }; }), most = Math.max(...all.map(x => x.reads));
  return most > 0 && all.some(({ language, ok, reads }) => reads === most && numbersIn(language, t.words).some(x => !ok.some(y => y.v === x.v || partOf(x.run, y.run))));
}

// How many slips lie between two words: a letter too many, too few, wrong, or
// two swapped. More than most is not counted out.
function slips(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? before[j - 2] + 1 : Infinity);
    }
    [before, last] = [last, row];
  }
  return last[b.length];
}
// By the letters of the answer as it was written, without its article.
const allowed = letters => letters < 5 ? 0 : letters < 9 ? 1 : 2;

// { result: 'right' | 'close' | 'wrong' }. close is one slip more than allowed.
// The studio also hears which of the accepted answers it was, and how many
// slips were overlooked.
function checkAnswer(accepted, typed, { match = 'exact', caps = false } = {}) {
  const plain = s => { const t = String(s).trim().replace(/\s+/g, ' '); return caps ? t : t.toLowerCase(); };
  const list = accepted.filter(Boolean), same = list.find(a => plain(a) === plain(typed));
  if (same !== undefined) return { result: 'right', as: String(same), slips: 0 };
  const t = caps || match === 'exact' ? {} : read(typed);
  // Made of signs only, there is nothing to fold, and it stays exact.
  if (!t.all) return { result: 'wrong' };
  const pairs = list.map(a => ({ a: String(a), ...read(a) }));
  const folded = pairs.find(r => [r.all, r.core].some(x => [t.all, t.core].some(y => loose(x) === loose(y))));
  if (folded) return { result: 'right', as: folded.a, slips: 0 };
  let best = { result: 'wrong' };
  for (const r of pairs) {
    // In three letters one wrong letter makes another word.
    if (r.core.length < 4 || /\p{N}/u.test(r.all + t.all)) continue;
    const may = match === 'typos' ? allowed(r.core.length) : 0;
    const n = Math.min(...['all', 'core'].flatMap(k => [slips(r[k], t[k], may + 1), slips(loose(r[k]), loose(t[k]), may + 1)]));
    if (n > may + 1 || (best.result === 'right' && best.slips <= n) || otherNumber(r, t)) continue;
    if (n <= may) best = { result: 'right', as: r.a, slips: n };
    else if (best.result === 'wrong') best = { result: 'close', as: r.a, slips: n };
  }
  return best;
}

// What a typed answer comes down to: the same thing written in two ways is one
// try, not two.
const sense = typed => { const s = String(typed).slice(0, 400); return (loose(read(s).core) || s.trim().toLowerCase()).slice(0, 80); };

module.exports = { MATCHES, checkAnswer, sense };

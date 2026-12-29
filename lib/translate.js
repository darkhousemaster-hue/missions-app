'use strict';
// Machine translation through MyMemory, shared by the GM page's auto-translate
// (/api/translate) and the editor at its own address (lib/editor-server.js).
//
// Resolves { out } with one text per language that worked, or { error } when
// none did. Never rejects.

// MyMemory wants a region for Chinese; ours is Simplified.
const mm = l => l === 'zh' ? 'zh-CN' : l;

// Machine translation only (onlyprivate=1). Otherwise MyMemory answers short
// texts such as a mission title from its shared translation memory, where
// anyone's entry can win: "Brunnen" came back as "Wells", an emoji went
// missing, and "Foto & Video" in French as a line of someone's code.
async function one(text, fromLang, toLang) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(mm(fromLang))}|${encodeURIComponent(mm(toLang))}&onlyprivate=1&mt=1`;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const data = await r.json();
  // A refusal (daily limit, text too long) also arrives as text: never hand
  // it out as a translation.
  if (Number(data.responseStatus) !== 200) throw new Error(String(data.responseDetails || data.responseStatus));
  return String((data.responseData && data.responseData.translatedText) || '');
}

// What the GM page may ask for in one go. A code is only checked for its shape,
// so that a language can be added without a change here.
const CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/, MAX_TEXT = 5000, MAX_LANGS = 12;
const isCode = l => typeof l === 'string' && CODE.test(l);
function askable({ text, fromLang, toLangs } = {}) {
  return typeof text === 'string' && !!text.trim() && text.length <= MAX_TEXT && isCode(fromLang)
    && Array.isArray(toLangs) && toLangs.length > 0 && toLangs.length <= MAX_LANGS && toLangs.every(isCode);
}

async function translate({ text, fromLang, toLangs }) {
  // One language failing does not lose the others.
  const results = await Promise.allSettled(toLangs.map(l => one(text, fromLang, l)));
  const out = {};
  results.forEach((r, i) => { if (r.status === 'fulfilled' && r.value) out[toLangs[i]] = r.value; });
  if (!Object.keys(out).length) {
    const why = results.find(r => r.status === 'rejected');
    return { error: 'Translation failed' + (why ? ': ' + String((why.reason && why.reason.message) || why.reason) : '') };
  }
  return { out };
}

module.exports = { translate, askable };

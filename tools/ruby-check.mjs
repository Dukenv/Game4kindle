// Validates easy-news summaries against Duke's furigana rule (2026-12-07):
// every kanji NOT taught by the end of elementary grade 5 (学年別漢字配当表,
// grades 1-5 = 835 kanji, tools/kanji-g1-5.txt) must carry furigana, written
// in the summary as <ruby>漢字<rt>よみ</rt></ruby>.
// Usage: node tools/ruby-check.mjs [path-to-easy-news.json]
// Exit 1 and lists violations when a bare kanji beyond grade 5 is found.
import { readFile } from 'node:fs/promises';

const set = new Set((await readFile(new URL('./kanji-g1-5.txt', import.meta.url), 'utf8')).trim().split(''));
const path = process.argv[2] || new URL('../assets/easy-news.json', import.meta.url).pathname;
const data = JSON.parse(await readFile(path, 'utf8'));
const isKanji = (c) => /[\u4e00-\u9fff]/.test(c);
let bad = 0;
for (const a of data.articles) {
  if (!a.summary) continue;
  const bare = a.summary.replace(/<ruby>[\s\S]*?<\/ruby>/g, '');
  const missing = [...new Set([...bare].filter((c) => isKanji(c) && !set.has(c)))];
  if (missing.length) {
    bad++;
    console.log('MISSING FURIGANA:', a.title, '->', missing.join(' '));
  }
  if (a.titleRuby != null) {
    const stripped = a.titleRuby.replace(/<ruby>([\s\S]*?)<rt>[\s\S]*?<\/rt><\/ruby>/g, '$1');
    if (stripped !== a.title) { bad++; console.log('TITLE MISMATCH:', a.title); }
    const tBare = a.titleRuby.replace(/<ruby>[\s\S]*?<\/ruby>/g, '');
    const tMiss = [...new Set([...tBare].filter((c) => isKanji(c) && !set.has(c)))];
    if (tMiss.length) { bad++; console.log('TITLE MISSING FURIGANA:', a.title, '->', tMiss.join(' ')); }
  }
}
if (Array.isArray(data.quiz)) {
  for (const [i, q] of data.quiz.entries()) {
    const texts = [q.q, ...(q.choices || []), q.explain || ''];
    for (const t of texts) {
      // Reading questions wrap the target word in <span class="noread">…</span>
      // so its reading is not given away; exempt that span from the check.
      const bare = String(t).replace(/<span class="noread">[\s\S]*?<\/span>/g, '').replace(/<ruby>[\s\S]*?<\/ruby>/g, '');
      const missing = [...new Set([...bare].filter((c) => isKanji(c) && !set.has(c)))];
      if (missing.length) {
        bad++;
        console.log('QUIZ MISSING FURIGANA:', 'Q' + (i + 1), '->', missing.join(' '));
      }
    }
    if (!Array.isArray(q.choices) || q.choices.length !== 4 || !(q.answer >= 0 && q.answer < 4)) {
      bad++;
      console.log('QUIZ FORMAT ERROR:', 'Q' + (i + 1));
    }
  }
}
if (bad) { console.log(bad + ' article(s) violate the furigana rule'); process.exit(1); }
console.log('OK: all summaries follow the grade-5 furigana rule');

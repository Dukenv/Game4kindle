// NHK news fetcher for the Kindle Scribe kids-news page (nhk.html).
// Runs in GitHub Actions (hourly) and locally:  node tools/fetch-nhk.mjs
// Writes assets/nhk-news.json. Never overwrites good data with an empty result:
// if every source fails, it exits non-zero and leaves the old JSON in place.
//
// Sources (all official NHK feeds first):
//   latest  : NHK RSS cat0  (new n-data endpoint, legacy www3 mirror as fallback)
//   sports  : NHK RSS cat7  (cat5/cat6 changed: NHK reorganised feeds Dec 2026 —
//             cat5 is now 経済, cat6 is now 国際; verified 2026-12-04)
//   science : NHK RSS cat3  (科学・文化)
//   kodomo  : the "こどもニュース" topic page HTML when NHK lets us read it,
//             then Google News search results for NHK kids news,
//             then tools/kodomo-seed.json (hand-verified article URLs).
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'assets', 'nhk-news.json');
const SEED = join(root, 'tools', 'kodomo-seed.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const TOPIC_URL = 'https://news.web.nhk/newsweb/pl/news-nwa-topic-nationwide-E0000000520';

async function fetchText(url, ms = 25000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': '*/*' }, signal: ctl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

function decodeEntities(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}
function cleanText(s) {
  return decodeEntities(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}
function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? m[1] : '';
}
function parseRSS(xml, limit) {
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = re.exec(xml)) && items.length < limit) {
    const b = m[1];
    const title = cleanText(tag(b, 'title'));
    const link = cleanText(tag(b, 'link'));
    const date = cleanText(tag(b, 'pubDate'));
    const desc = cleanText(tag(b, 'description'));
    if (title && link) items.push({ title, url: link, date: date ? new Date(date).toISOString() : '', description: desc });
  }
  return items;
}
async function rssFirst(urls, limit) {
  for (const u of urls) {
    try {
      const xml = await fetchText(u);
      if (!xml.includes('<rss')) throw new Error('not rss');
      const items = parseRSS(xml, limit);
      if (items.length) { console.log('OK', u, items.length); return items; }
    } catch (e) { console.log('NG', u, e.message); }
  }
  return [];
}
const rssUrls = (cat) => [
  `https://news.web.nhk/n-data/conf/na/rss/cat${cat}.xml`,
  `https://www3.nhk.or.jp/rss/news/cat${cat}.xml`,
];

async function kodomoFromTopic() {
  try {
    const html = await fetchText(TOPIC_URL);
    if (html.includes('403 Forbidden') || !html.includes('nd-')) throw new Error('blocked');
    const seen = new Map();
    const re = /href="(?:https:\/\/news\.web\.nhk)?(\/newsweb\/na\/(nd-[a-z0-9]+))"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html))) {
      const title = cleanText(m[3]).replace(/\s*\d{1,2}月\d{1,2}日\s*\d{1,2}:\d{2}\s*$/, '').trim();
      if (title.length < 8 || seen.has(m[2])) continue;
      seen.set(m[2], { title, url: 'https://news.web.nhk/newsweb/na/' + m[2], date: '', section: 'こどもニュース' });
    }
    const list = [...seen.values()];
    console.log('topic page items:', list.length);
    return list;
  } catch (e) { console.log('topic page NG:', e.message); return []; }
}

async function kodomoFromGoogleNews() {  const q = encodeURIComponent('site:news.web.nhk "こどもニュース"');
  const url = `https://news.google.com/rss/search?q=${q}&hl=ja&gl=JP&ceid=JP:ja`;
  try {
    const items = parseRSS(await fetchText(url), 20);
    const deny = ['こどもニュース', 'オトナも気になる！こどもニュース', 'ニュース一覧', '関連リンク', '速報・最新情報', 'NHK ONE'];
    return items
      .map(it => ({ title: it.title.replace(/\s*[-|]\s*NHK.*$/, '').trim(), url: it.url, date: it.date, description: '', section: 'こどもニュース' }))
      .filter(it => it.title.length >= 8 && !deny.some(d => it.title.includes(d)));
  } catch (e) { console.log('google news NG:', e.message); return []; }
}

const BAD_PARA = ['関連リンク', 'プライバシー', '利用規約', 'NHKについて', '受信料', 'ご意見・お問い合わせ',
  'Copyright', 'All rights reserved', '天気予報・防災情報', '新着ニュース', '深掘りコンテンツ', '動画を見る',
  'ご利用意向の確認', 'ご利用にあたって', 'このページを見るには', 'ニュース一覧', 'matchMedia', '(() =>', 'const ', 'function('];
function goodBodyPara(p, title) {
  if (p.length < 40 || p.length > 600) return false;
  if (p === title) return false;
  if (BAD_PARA.some(b => p.includes(b))) return false;
  if (!p.includes('。')) return false;
  return true;
}
function extractBody(html, title) {
  const out = [];
  const seen = new Set();
  const re = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let m, total = 0;
  while ((m = re.exec(html))) {
    const p = cleanText(m[1]);
    if (!goodBodyPara(p, title) || seen.has(p)) continue;
    seen.add(p); out.push(p); total += p.length;
    if (out.length >= 14) break;
  }
  return total >= 200 ? out : null;
}
async function attachBodies(items, max) {
  let done = 0;
  for (const it of items) {
    if (done >= max) break;
    if (!/news\.web\.nhk\/newsweb\/na\/nd-/.test(it.url) && !/www3\.nhk\.or\.jp\/news\/html\//.test(it.url)) continue;
    try {
      const html = await fetchText(it.url, 20000);
      if (html.includes('403 Forbidden')) throw new Error('403');
      const body = extractBody(html, it.title);
      if (body) { it.body = body; done++; console.log('body OK', it.title.slice(0, 24), body.length + '段落'); }
      else console.log('body empty', it.title.slice(0, 24));
    } catch (e) { console.log('body NG', it.title.slice(0, 24), e.message); }
  }
}

async function main() {
  // No general "latest news" section: Duke asked to keep the page kids-focused
  // (2026-12-06), so cat0 is no longer fetched. Sports / science stay.
  const latest = [];
  const [sports, science, topicItems, googleItems, seedRaw] = await Promise.all([
    rssFirst(rssUrls(7), 6),
    rssFirst(rssUrls(3), 6),
    kodomoFromTopic(),
    kodomoFromGoogleNews(),
    readFile(SEED, 'utf8').catch(() => '[]'),
  ]);
  const seed = JSON.parse(seedRaw);

  // Merge kodomo: seed (verified NHK URLs) first, then topic, then Google News; dedupe by title.
  const byTitle = new Map();
  for (const it of [...seed, ...topicItems, ...googleItems]) {
    const key = it.title.replace(/\s+/g, '');
    if (!byTitle.has(key)) byTitle.set(key, it);
  }
  // Newest first; undated items (topic-page finds) keep their order at the end.
  const kodomo = [...byTitle.values()]
    .sort((a, b) => (b.date ? Date.parse(b.date) : 0) - (a.date ? Date.parse(a.date) : 0))
    .slice(0, 20);

  // Best-effort full text so the Scribe page can show articles in its reader
  // without sending the reader to NHK. NHK blocks many automated requests,
  // so whatever succeeds is stored; the page falls back to summaries + the
  // official link for the rest.
  await attachBodies(kodomo, 14);
  await attachBodies(sports, 4);
  await attachBodies(science, 4);

  if (!kodomo.length && !sports.length && !science.length) {
    console.error('All sources failed; keeping previous nhk-news.json');
    process.exit(1);
  }
  const data = { updatedAt: new Date().toISOString(), topicUrl: TOPIC_URL, kodomo, latest, sports, science };
  await writeFile(OUT, JSON.stringify(data, null, 1) + '\n', 'utf8');
  console.log('wrote', OUT, 'kodomo:', kodomo.length, 'latest:', latest.length, 'sports:', sports.length, 'science:', science.length);
}
main().catch(e => { console.error(e); process.exit(1); });

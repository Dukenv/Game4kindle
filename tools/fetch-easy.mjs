// NHKやさしいことばニュース (NEWS WEB EASY) -> assets/easy-news.json
// Discovery: NHK's own sitemap for the easy section (article URLs + dates).
// Per article: fetch the static .html page server-side and take the title
// (og:title) and the lead (meta description). Full article text sits behind
// NHK ONE's authenticated API, so the stored lead is the opening of the
// article; the reader page tries public mirrors for more and always links
// to the official article.
// Run: node tools/fetch-easy.mjs
import { readFile, writeFile } from 'node:fs/promises';

const SITEMAP = 'https://news.web.nhk/news/easy/sitemap/sitemap.xml';
const OUT = new URL('../assets/easy-news.json', import.meta.url);
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36' };

async function fetchText(url, ms = 25000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { headers: UA, signal: ctl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } finally { clearTimeout(timer); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function decodeEntities(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

function parseSitemap(xml) {
  const out = [];
  const re = /<url>\s*<loc>(https:\/\/news\.web\.nhk\/news\/easy\/(\d{4})(\d{2})(\d{2})de(\d+)\/[^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g;
  let m;
  while ((m = re.exec(xml))) {
    out.push({
      link: m[1],
      date: `${m[2]}-${m[3]}-${m[4]}T00:00:00+09:00`,
      key: m[2] + m[3] + m[4] + m[5].padStart(8, '0'),
    });
  }
  out.sort((a, b) => (a.key < b.key ? 1 : -1));
  return out;
}

async function fetchArticle(item) {
  const html = await fetchText(item.link);
  const tm = html.match(/<meta property="og:title" content="([^"]*)"/);
  const title = tm ? decodeEntities(tm[1]).replace(/\s*\|\s*NHKやさしいことばニュース\s*$/, '').trim() : '';
  if (!title) return null;
  const dm = html.match(/<meta name="description" content="([\s\S]*?)"/);
  const im = html.match(/<meta property="og:image" content="([^"]*)"/);
  const image = im ? im[1] : '';
  let body = [];
  if (dm) {
    body = decodeEntities(dm[1])
      .replace(/\.\.\.$/, '').replace(/…$/, '')
      .split('\n').map(s => s.trim()).filter(s => s.length >= 15);
    // NHK truncates the description mid-sentence; drop a dangling final fragment.
    while (body.length > 1 && !/[。！？」）]$/.test(body[body.length - 1])) body.pop();
  }
  return { title, url: item.link, date: item.date, image, body };
}

async function main() {
  const xml = await fetchText(SITEMAP);
  const found = parseSitemap(xml);
  console.log('sitemap articles:', found.length);
  const articles = [];
  for (const item of found.slice(0, 15)) {
    try {
      const a = await fetchArticle(item);
      if (a) { articles.push(a); console.log('OK', a.date.slice(0, 10), a.title.slice(0, 30), '| lead paras:', a.body.length); }
    } catch (e) { console.log('skip', item.link, e.message); }
    await sleep(300);
  }
  if (articles.length < 5) {
    console.log('Too few articles; keeping the previous file.');
    return;
  }
  const data = { updatedAt: new Date().toISOString(), articles };
  let prev = null;
  try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch {}
  // Carry over hand-written summaries (matched by URL) so a refresh keeps them.
  if (prev && prev.articles) {
    const byUrl = new Map(prev.articles.map(a => [a.url, a.summary || '']));
    for (const a of articles) a.summary = byUrl.get(a.url) || '';
  } else {
    for (const a of articles) a.summary = '';
  }
  if (prev && prev.articles && prev.articles[0] && prev.articles[0].url === articles[0].url
      && prev.articles.length === articles.length
      && prev.articles.every(a => a.image)) {
    console.log('No change in the article list; file left untouched.');
    return;
  }
  await writeFile(OUT, JSON.stringify(data, null, 1) + '\n');
  console.log('Wrote', OUT.pathname, 'articles:', articles.length);
}

main().catch(e => { console.error('fetch-easy failed:', e.message); process.exit(1); });

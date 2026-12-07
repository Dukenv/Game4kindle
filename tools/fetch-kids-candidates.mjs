// Collects today's news candidates for news-for-kids.html from several
// Japanese news RSS feeds. Output: JSON on stdout — { fetchedAt, candidates}
// with title / source / url / published / description, newest first, deduped.
// The selecting/rewriting is done by the Muse cron agent (see cron job
// news-for-kids-update), not by this script.
const FEEDS = [
{ name: 'NHK', url: 'https://news.web.nhk/n-data/conf/na/rss/cat0.xml'},
{ name: 'NHK社会', url: 'https://news.web.nhk/n-data/conf/na/rss/cat1.xml'},
{ name: 'Googleニュース', url: 'https://news.google.com/rss?hl=ja&gl=JP&ceid=JP:ja'},
{ name: 'Yahoo!ニュース', url: 'https://news.yahoo.co.jp/rss/topics/top-picks.xml'},
{ name: '朝日新聞', url: 'https://www.asahi.com/rss/asahi/newsheadlines.rdf'},
{ name: '毎日新聞', url: 'https://mainichi.jp/rss/etc/mainichi-flash.rss'},
{ name: 'Googleニュース', corner: 'baseball', url: 'https://news.google.com/rss/search?q=%E9%87%8E%E7%90%83&hl=ja&gl=JP&ceid=JP:ja'},
{ name: 'Googleニュース', corner: 'insect', url: 'https://news.google.com/rss/search?q=%E6%98%86%E8%99%AB&hl=ja&gl=JP&ceid=JP:ja'},
];
const UA = { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'}};

function decode(s) {
return String(s || '')
.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
.replace(/&#39;/g, "'").replace(/&amp;/g, '&')
.replace(/<[^>]+>/g, '').trim();
}
function tag(block, name) {
const m = block.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>'));
return m? decode(m[1]): '';
}
function parseFeed(xml, feedName) {
const items = [];
const blocks = xml.split(/<item[\s>]/).slice(1);
for (const b of blocks) {
const title = tag(b, 'title');
let link = tag(b, 'link');
if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/); if (m) link = m[1];}
const date = tag(b, 'pubDate') || tag(b, 'dc:date');
const desc = tag(b, 'description');
let source = feedName;
const sm = b.match(/<source[^>]*>([\s\S]*?)<\/source>/);
if (sm) source = decode(sm[1]);
// Google News titles end with " - 媒体名"; strip it, the source is separate.
const cleanTitle = title.replace(/\s+-\s+[^-]+$/, (m) => (source && title.endsWith(source)? '': m));
if (title && link) items.push({ title: cleanTitle || title, source, url: link, published: date? new Date(date).toISOString(): '', description: desc.slice(0, 300)});
}
return items;
}
async function resolveUrl(u) {
try {
const r = await fetch(u, {...UA, redirect: 'follow', signal: AbortSignal.timeout(8000)});
return r.url || u;
} catch { return u;}
}

const all = [];
for (const f of FEEDS) {
try {
const r = await fetch(f.url, {...UA, signal: AbortSignal.timeout(12000)});
if (!r.ok) { console.error('feed failed', f.name, r.status); continue;}
const items = parseFeed(await r.text(), f.name);
if (f.corner) for (const it of items) it.corner = f.corner;
console.error('feed ok', f.name, items.length);
all.push(...items);
} catch (e) { console.error('feed error', f.name, e.message);}
}
// Dedupe by normalized title (first 18 chars) and by URL.
const seen = new Set(); const out = [];
for (const it of all.sort((a, b) => (b.published || '').localeCompare(a.published || ''))) {
const key = it.title.replace(/[\s　「」『』・:：]/g, '').slice(0, 18);
if (seen.has(key) || seen.has(it.url)) continue;
seen.add(key); seen.add(it.url);
out.push(it);
}
// Keep a balanced pool: newest 70 general + up to 40 per special corner.
const general = out.filter((x) => !x.corner).slice(0, 70);
const corners = ['baseball', 'insect'].flatMap((c) => out.filter((x) => x.corner === c).slice(0, 40));
const pool = [...general, ...corners].sort((a, b) => (b.published || '').localeCompare(a.published || ''));
// Resolve Google News redirect URLs to the publisher's article URL.
for (const it of pool) {
if (it.url.includes('news.google.com')) it.url = await resolveUrl(it.url);
}
console.log(JSON.stringify({ fetchedAt: new Date().toISOString(), candidates: out}, null, 1));

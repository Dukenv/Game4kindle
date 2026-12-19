/* News for Kids (news-for-kids.html) — daily 10 articles from several news
   sites, rewritten for grades 4-6. Data: assets/news-for-kids.json, produced
   twice a day by the Muse cron agent (selection + rewrite + furigana).
   The reader shows only the rewritten text (no fetching of originals). */
(function () {
  var DATA_URL = 'assets/news-for-kids.json';
  var listWrap = document.getElementById('list-wrap');
  var readerEl = document.getElementById('reader');
  var updatedEl = document.getElementById('updated');
  var refreshBtn = document.getElementById('refresh-btn');
  var rootEl = document.getElementById('news-root');
  var FLAT = [];
  var savedScroll = 0;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  // Rewritten text may carry furigana as <ruby>kanji<rt>yomi</rt></ruby>; escape everything else.
  function richText(s) { return esc(s).replace(/&lt;ruby&gt;/g, '<ruby>').replace(/&lt;\/ruby&gt;/g, '</ruby>').replace(/&lt;rt&gt;/g, '<rt>').replace(/&lt;\/rt&gt;/g, '</rt>'); }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function fmtUpdated(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  // The list lead is the first sentence of the summary's first paragraph,
  // shown with the summary's furigana (the stored plain "lead" is its text).
  function leadHtml(it) {
    var s = (it.summary || '').split('\n')[0];
    var cut = s.indexOf('。');
    var first = cut >= 0 ? s.slice(0, cut + 1) : s;
    return richText(first);
  }
  function itemHtml(it, idx) {
    var h = '<a class="item' + (it.image ? ' hasimg' : '') + '" href="#" data-idx="' + idx + '">';
    h += '<div class="date">' + esc(fmtDate(it.date)) + (it.source ? '<span class="src">' + esc(it.source) + '</span>' : '') + '</div>';
    h += '<div class="title">' + richText(it.titleRuby || it.title) + '</div>';
    if (it.lead || it.summary) h += '<div class="desc">' + leadHtml(it) + '</div>';
    if (it.image) h += '<img class="thumb" src="' + esc(it.image) + '" alt="">';
    h += '</a>';
    return h;
  }
  function miniHtml(it, idx) {
    var h = '<a class="mini" href="#" data-idx="' + idx + '">';
    if (it.image) h += '<img src="' + esc(it.image) + '" alt="">';
    h += '<div class="mtitle">' + richText(it.titleRuby || it.title) + '</div>';
    h += '</a>';
    return h;
  }
  function render(data) {
    FLAT = (data && data.articles) || [];
    updatedEl.innerHTML = '一覧の更新： ' + esc(fmtUpdated(data && data.updatedAt)) + '（日本時間）';
    if (!FLAT.length) { rootEl.innerHTML = '<p class="empty">ニュースがまだありません。</p>'; return; }
    var h = '<h2 class="sechead">一般記事</h2>';
    var i;
    for (i = 0; i < FLAT.length; i++) if ((FLAT[i].corner || 'general') === 'general') h += itemHtml(FLAT[i], i);
    if (data.quiz && data.quiz.length >= 5) {
      h += '<a class="quizlink" href="news-quiz.html">ニュースクイズに挑戦！<span>一般記事の内容から5問出題されます。全問正解を目指そう</span></a>';
    }
    h += '<h2 class="sechead">特別コーナー</h2><div class="corners">';
    h += '<div class="corner"><h3>野球についてのニュース</h3>';
    for (i = 0; i < FLAT.length; i++) if (FLAT[i].corner === 'baseball') h += miniHtml(FLAT[i], i);
    h += '</div><div class="corner"><h3>昆虫についての記事</h3>';
    for (i = 0; i < FLAT.length; i++) if (FLAT[i].corner === 'insect') h += miniHtml(FLAT[i], i);
    h += '</div></div>';
    rootEl.innerHTML = h;
    var links = rootEl.querySelectorAll('a.item, a.mini');
    for (var j = 0; j < links.length; j++) {
      links[j].addEventListener('click', function (ev) {
        ev.preventDefault();
        openReader(FLAT[parseInt(this.getAttribute('data-idx'), 10)]);
      });
    }
  }
  function openReader(it) {
    if (!it) return;
    savedScroll = window.scrollY || document.documentElement.scrollTop || 0;
    var h = '<a class="backbtn" href="#" id="reader-back">← 一覧にもどる</a>';
    h += '<div class="rdate">' + esc(fmtDate(it.date)) + (it.source ? '　出典：' + esc(it.source) : '') + '</div>';
    h += '<h2 class="rtitle">' + richText(it.titleRuby || it.title) + '</h2>';
    var paras = String(it.summary || '').split('\n');
    h += '<div class="rbody">';
    if (it.image) h += '<figure class="rfig"><img src="' + esc(it.image) + '" alt=""><figcaption>写真：' + esc(it.source || '') + '</figcaption></figure>';
    for (var i = 0; i < paras.length; i++) if (paras[i]) h += '<p>' + richText(paras[i]) + '</p>';
    h += '</div>';
    if (it.words && it.words.length) {
      h += '<div class="words"><div class="wt">ことばの説明</div>';
      for (var k = 0; k < it.words.length; k++) {
        var w = it.words[k];
        h += '<p class="w"><b>' + esc(w.t) + '（' + esc(w.r) + '）</b>：' + esc(w.m) + '</p>';
      }
      h += '</div>';
    }
    h += '<a class="backbtn" href="#" id="reader-back2">← 一覧にもどる</a>';
    readerEl.innerHTML = h;
    listWrap.style.display = 'none';
    document.getElementById('page-head').style.display = 'none';
    updatedEl.style.display = 'none';
    refreshBtn.style.display = 'none';
    readerEl.style.display = 'block';
    window.scrollTo(0, 0);
    var back = function (ev) {
      ev.preventDefault();
      readerEl.style.display = 'none';
      readerEl.innerHTML = '';
      listWrap.style.display = 'block';
      document.getElementById('page-head').style.display = '';
      updatedEl.style.display = '';
      refreshBtn.style.display = '';
      window.scrollTo(0, savedScroll);
    };
    document.getElementById('reader-back').addEventListener('click', back);
    document.getElementById('reader-back2').addEventListener('click', back);
  }
  function load() {
    updatedEl.innerHTML = '読み込み中…';
    rootEl.innerHTML = '<p class="note">ニュースを読み込んでいます…</p>';
    fetch(DATA_URL + '?t=' + new Date().getTime())
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function () { rootEl.innerHTML = '<p class="empty">ニュースを読み込めませんでした。通信の状態を確認して、もう一度開いてください。</p>'; updatedEl.innerHTML = ''; });
  }
  refreshBtn.addEventListener('click', function () { load(); });
  // If the browser restores the previous rendered page from its page cache
  // (common on the Scribe browser), reload once so stale articles never flash.
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) { window.location.reload(); }
  });
  load();
})();

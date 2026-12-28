/* News for Kids (news-for-kids.html) — 25 articles from several news sites,
   rewritten for grades 4-6, plus a news quiz (5 questions picked at random
   from the 30 in the data). Data: assets/news-for-kids.json, produced three
   times a day by the Muse cron agent (selection + rewrite + furigana + quiz).
   The reader shows only the rewritten text (no fetching of originals). */
(function () {
  var DATA_URL = 'assets/news-for-kids.json';
  var listWrap = document.getElementById('list-wrap');
  var readerEl = document.getElementById('reader');
  var quizEl = document.getElementById('quiz');
  var updatedEl = document.getElementById('updated');
  var refreshBtn = document.getElementById('refresh-btn');
  var rootEl = document.getElementById('news-root');
  var FLAT = [];
  var QUIZ = [];
  var UPDATED_AT = '';
  var savedScroll = 0;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  // Rewritten text may carry furigana as <ruby>kanji<rt>yomi</rt></ruby>; escape
  // everything else. Quiz reading questions wrap the target word in
  // <span class="noread">…</span> so its reading is not given away.
  function richText(s) { return esc(s).replace(/&lt;ruby&gt;/g, '<ruby>').replace(/&lt;\/ruby&gt;/g, '</ruby>').replace(/&lt;rt&gt;/g, '<rt>').replace(/&lt;\/rt&gt;/g, '</rt>').replace(/&lt;span class=&quot;noread&quot;&gt;/g, '<span class="noread">').replace(/&lt;\/span&gt;/g, '</span>'); }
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
    var cutJ = s.indexOf('。');
    var cutE = s.indexOf('. ');
    var cut = -1;
    if (cutJ >= 0 && cutE >= 0) cut = Math.min(cutJ, cutE);
    else cut = Math.max(cutJ, cutE);
    var first = cut >= 0 ? s.slice(0, cut + 1) : s;
    return richText(first);
  }
  // Route photos through a resizing proxy: some og:images are tens of MB
  // (a 23MB NASA photo white-screened the Kindle browser on scroll,
  // 2026-12-28). Thumbnails only need ~216px, reader photos ~900px.
  function imgUrl(url, w, h) {
    if (!url) return '';
    var u = 'https://images.weserv.nl/?url=' + encodeURIComponent(url) + '&w=' + w + '&output=jpg&q=72';
    if (h) u += '&h=' + h + '&fit=cover';
    return u;
  }
  function imgTag(cls, url, w, h) {
    return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="' + esc(imgUrl(url, w, h)) +
      '" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=\'' +
      esc(url).replace(/'/g, '%27') + '\'">';
  }
  function itemHtml(it, idx) {
    var h = '<a class="item' + (it.image ? ' hasimg' : '') + '" href="#" data-idx="' + idx + '">';
    h += '<div class="date">' + esc(fmtDate(it.date)) + (it.source ? '<span class="src">' + esc(it.source) + '</span>' : '') + '</div>';
    h += '<div class="title">' + richText(it.titleRuby || it.title) + '</div>';
    if (it.lead || it.summary) h += '<div class="desc">' + leadHtml(it) + '</div>';
    if (it.image) h += imgTag('thumb', it.image, 216, 152);
    h += '</a>';
    return h;
  }
  function miniHtml(it, idx) {
    var h = '<a class="mini" href="#" data-idx="' + idx + '">';
    if (it.image) h += imgTag('', it.image, 168, 128);
    h += '<div class="mtitle">' + richText(it.titleRuby || it.title) + '</div>';
    h += '</a>';
    return h;
  }
  function render(data) {
    FLAT = (data && data.articles) || [];
    QUIZ = (data && data.quiz) || [];
    UPDATED_AT = (data && data.updatedAt) || '';
    updatedEl.innerHTML = '一覧の更新： ' + esc(fmtUpdated(UPDATED_AT)) + '（日本時間）';
    if (!FLAT.length) { rootEl.innerHTML = '<p class="empty">ニュースがまだありません。</p>'; return; }
    var h = '<h2 class="sechead">一般記事</h2>';
    var i;
    for (i = 0; i < FLAT.length; i++) if ((FLAT[i].corner || 'general') === 'general') h += itemHtml(FLAT[i], i);
    if (QUIZ.length >= 5) {
      h += '<a class="quizlink" href="#" id="quiz-link">ニュースクイズに挑戦！<span>一般記事の内容から5問出題されます。全問正解を目指そう</span></a>';
    }
    var hasWorld = false;
    for (i = 0; i < FLAT.length; i++) if (FLAT[i].corner === 'world') hasWorld = true;
    if (hasWorld) {
      h += '<h2 class="sechead">World News</h2>';
      for (i = 0; i < FLAT.length; i++) if (FLAT[i].corner === 'world') h += itemHtml(FLAT[i], i);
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
    var ql = document.getElementById('quiz-link');
    if (ql) ql.addEventListener('click', function (ev) { ev.preventDefault(); openQuiz(); });
  }
  function showList() {
    readerEl.style.display = 'none';
    readerEl.innerHTML = '';
    quizEl.style.display = 'none';
    quizEl.innerHTML = '';
    listWrap.style.display = 'block';
    document.getElementById('page-head').style.display = '';
    updatedEl.style.display = '';
    refreshBtn.style.display = '';
    window.scrollTo(0, savedScroll);
  }
  function hideList() {
    savedScroll = window.scrollY || document.documentElement.scrollTop || 0;
    listWrap.style.display = 'none';
    document.getElementById('page-head').style.display = 'none';
    updatedEl.style.display = 'none';
    refreshBtn.style.display = 'none';
    window.scrollTo(0, 0);
  }
  function openReader(it) {
    if (!it) return;
    hideList();
    var h = '<a class="backbtn" href="#" id="reader-back">← 一覧にもどる</a>';
    h += '<div class="rdate">' + esc(fmtDate(it.date)) + (it.source ? '　出典：' + esc(it.source) : '') + '</div>';
    h += '<h2 class="rtitle">' + richText(it.titleRuby || it.title) + '</h2>';
    var paras = String(it.summary || '').split('\n');
    h += '<div class="rbody">';
    if (it.image) h += '<figure class="rfig">' + imgTag('', it.image, 900, 0) + '<figcaption>写真：' + esc(it.source || '') + '</figcaption></figure>';
    for (var i = 0; i < paras.length; i++) if (paras[i]) h += '<p>' + richText(paras[i]) + '</p>';
    h += '</div>';
    if (it.words && it.words.length) {
      h += '<div class="words"><div class="wt">' + (it.corner === 'world' ? 'Word Help' : 'ことばの説明') + '</div>';
      for (var k = 0; k < it.words.length; k++) {
        var w = it.words[k];
        h += '<p class="w"><b>' + esc(w.t) + (w.r ? '（' + esc(w.r) + '）' : '') + '</b>：' + esc(w.m) + '</p>';
      }
      h += '</div>';
    }
    h += '<a class="backbtn" href="#" id="reader-back2">← 一覧にもどる</a>';
    readerEl.innerHTML = h;
    readerEl.style.display = 'block';
    var back = function (ev) { ev.preventDefault(); showList(); };
    document.getElementById('reader-back').addEventListener('click', back);
    document.getElementById('reader-back2').addEventListener('click', back);
  }

  // ---- News quiz (same page) ----
  var quizQuestions = [];
  var quizIdx = 0;
  var quizScore = 0;
  // Consecutive perfect runs, kept for today only (localStorage when available).
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function loadStreak() {
    try {
      var s = JSON.parse(window.localStorage.getItem('newsQuizStreak') || 'null');
      if (s && s.d === todayKey() && s.n > 0) return s.n;
    } catch (e) { /* storage unavailable: streak lives in memory only */ }
    return 0;
  }
  function saveStreak(n) {
    try { window.localStorage.setItem('newsQuizStreak', JSON.stringify({ d: todayKey(), n: n })); } catch (e) { /* ignore */ }
  }
  var quizStreak = loadStreak();
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function openQuiz() {
    hideList();
    var h = '<a class="backbtn" href="#" id="quiz-back">← ニュース一覧にもどる</a>';
    h += '<h1>ニュースクイズ</h1>';
    h += '<p class="lede">今日の一般記事の内容から5問出題されます。全問正解を目指そう！</p>';
    h += '<p class="updated">一覧の更新： ' + esc(fmtUpdated(UPDATED_AT)) + '（日本時間）</p>';
    h += '<div id="quiz-root"></div>';
    quizEl.innerHTML = h;
    quizEl.style.display = 'block';
    document.getElementById('quiz-back').addEventListener('click', function (ev) { ev.preventDefault(); showList(); });
    startQuiz();
  }
  function startQuiz() {
    quizQuestions = shuffle(QUIZ).slice(0, 5);
    quizIdx = 0;
    quizScore = 0;
    showQuestion();
  }
  function showQuestion() {
    var root = document.getElementById('quiz-root');
    var q = quizQuestions[quizIdx];
    var order = shuffle([0, 1, 2, 3]);
    var h = '<div class="qhead">第' + (quizIdx + 1) + '問 / 5問</div>';
    h += '<div class="qtext">' + richText(q.q) + '</div>';
    for (var i = 0; i < order.length; i++) {
      h += '<button class="choice" type="button" data-choice="' + order[i] + '">' + richText(q.choices[order[i]]) + '</button>';
    }
    h += '<div id="quiz-feedback"></div>';
    root.innerHTML = h;
    window.scrollTo(0, 0);
    var btns = root.querySelectorAll('button.choice');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () { answerQuiz(parseInt(this.getAttribute('data-choice'), 10)); });
    }
  }
  function answerQuiz(picked) {
    var root = document.getElementById('quiz-root');
    var q = quizQuestions[quizIdx];
    var correct = picked === q.answer;
    if (correct) quizScore++;
    var btns = root.querySelectorAll('button.choice');
    for (var j = 0; j < btns.length; j++) {
      var c = parseInt(btns[j].getAttribute('data-choice'), 10);
      btns[j].disabled = true;
      if (c === q.answer) {
        btns[j].className = 'choice correct';
        btns[j].innerHTML = '<span class="mark">○</span>' + btns[j].innerHTML;
      } else if (c === picked) {
        btns[j].className = 'choice wrong';
        btns[j].innerHTML = '<span class="mark">✕</span>' + btns[j].innerHTML;
      }
    }
    var fb = document.getElementById('quiz-feedback');
    var h = '<div class="feedback">' + (correct ? '正解！' : 'ざんねん…') + '</div>';
    if (q.explain) h += '<p class="explain">' + richText(q.explain) + '</p>';
    h += '<button class="nextbtn" type="button" id="quiz-next">' + (quizIdx < 4 ? 'つぎの問題へ' : '結果を見る') + '</button>';
    fb.innerHTML = h;
    document.getElementById('quiz-next').addEventListener('click', function () {
      quizIdx++;
      if (quizIdx < 5) showQuestion(); else showQuizResult();
    });
  }
  function showQuizResult() {
    var root = document.getElementById('quiz-root');
    var h = '<div class="qhead">結果</div>';
    h += '<div class="score">5問中 ' + quizScore + '問 正解！</div>';
    if (quizScore === 5) {
      quizStreak++;
      saveStreak(quizStreak);
      if (quizStreak >= 2) {
        h += '<div class="congrats">おめでとうございます！<br>' + quizStreak + '回連続全問正解です！<br>今日は追加で15分ゲームできます！</div>';
      } else {
        h += '<div class="congrats">おめでとうございます！<br>この画面をお父さんお母さんに見せると<br>今日は追加で10分ゲームできます！</div>';
      }
    } else {
      quizStreak = 0;
      saveStreak(0);
      h += '<p class="note" style="text-align:center">全問正解まであと少し。ニュースを読み直して、もう一度挑戦してみよう。</p>';
    }
    h += '<button class="nextbtn" type="button" id="quiz-retry">もう一度挑戦する</button>';
    h += '<button class="nextbtn sub" type="button" id="quiz-home">ニュース一覧にもどる</button>';
    root.innerHTML = h;
    window.scrollTo(0, 0);
    document.getElementById('quiz-retry').addEventListener('click', startQuiz);
    document.getElementById('quiz-home').addEventListener('click', showList);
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

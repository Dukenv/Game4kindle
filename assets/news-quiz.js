/* News Quiz (news-quiz.html) — 5 multiple-choice questions picked at random
   from the ~20 in assets/news-for-kids.json ("quiz"), generated with each
   edition from that edition's general articles. */
(function () {
  var DATA_URL = 'assets/news-for-kids.json';
  var rootEl = document.getElementById('quiz-root');
  var updatedEl = document.getElementById('updated');
  var POOL = [];
  var questions = [];
  var idx = 0;
  var score = 0;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function richText(s) { return esc(s).replace(/&lt;ruby&gt;/g, '<ruby>').replace(/&lt;\/ruby&gt;/g, '</ruby>').replace(/&lt;rt&gt;/g, '<rt>').replace(/&lt;\/rt&gt;/g, '</rt>').replace(/&lt;span class=&quot;noread&quot;&gt;/g, '<span class="noread">').replace(/&lt;\/span&gt;/g, '</span>'); }
  function fmtUpdated(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function start() {
    questions = shuffle(POOL).slice(0, 5);
    idx = 0;
    score = 0;
    showQuestion();
  }

  function showQuestion() {
    var q = questions[idx];
    var order = shuffle([0, 1, 2, 3]);
    var h = '<div class="qhead">第' + (idx + 1) + '問 / 5問</div>';
    h += '<div class="qtext">' + richText(q.q) + '</div>';
    for (var i = 0; i < order.length; i++) {
      h += '<button class="choice" type="button" data-choice="' + order[i] + '">' + richText(q.choices[order[i]]) + '</button>';
    }
    h += '<div id="feedback"></div>';
    rootEl.innerHTML = h;
    window.scrollTo(0, 0);
    var btns = rootEl.querySelectorAll('button.choice');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () { answer(parseInt(this.getAttribute('data-choice'), 10)); });
    }
  }

  function answer(picked) {
    var q = questions[idx];
    var correct = picked === q.answer;
    if (correct) score++;
    var btns = rootEl.querySelectorAll('button.choice');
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
    var fb = document.getElementById('feedback');
    var h = '<div class="feedback">' + (correct ? '正解！' : 'ざんねん…') + '</div>';
    if (q.explain) h += '<p class="explain">' + richText(q.explain) + '</p>';
    h += '<button class="nextbtn" type="button" id="next-btn">' + (idx < 4 ? 'つぎの問題へ' : '結果を見る') + '</button>';
    fb.innerHTML = h;
    document.getElementById('next-btn').addEventListener('click', function () {
      idx++;
      if (idx < 5) showQuestion(); else showResult();
    });
  }

  function showResult() {
    var h = '<div class="qhead">結果</div>';
    h += '<div class="score">5問中 ' + score + '問 正解！</div>';
    if (score === 5) {
      h += '<div class="congrats">おめでとうございます！<br>この画面をお父さんお母さんに見せると<br>今日は追加で10分ゲームできます！</div>';
    } else {
      h += '<p class="note" style="text-align:center">全問正解まであと少し。ニュースを読み直して、もう一度挑戦してみよう。</p>';
    }
    h += '<button class="nextbtn" type="button" id="retry-btn">もう一度挑戦する</button>';
    h += '<a class="nextbtn sub" href="news-for-kids.html">ニュース一覧にもどる</a>';
    rootEl.innerHTML = h;
    window.scrollTo(0, 0);
    document.getElementById('retry-btn').addEventListener('click', start);
  }

  function load() {
    fetch(DATA_URL + '?t=' + new Date().getTime())
      .then(function (r) { return r.json(); })
      .then(function (data) {
        POOL = (data && data.quiz) || [];
        updatedEl.innerHTML = '一覧の更新： ' + esc(fmtUpdated(data && data.updatedAt)) + '（日本時間）';
        if (POOL.length < 5) {
          rootEl.innerHTML = '<p class="note">クイズはまだ用意できていません。次の更新のあとで挑戦してください。</p>';
          return;
        }
        start();
      })
      .catch(function () {
        rootEl.innerHTML = '<p class="note">クイズを読み込めませんでした。通信の状態を確認して、もう一度開いてください。</p>';
        updatedEl.innerHTML = '';
      });
  }
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) { window.location.reload(); }
  });
  load();
})();

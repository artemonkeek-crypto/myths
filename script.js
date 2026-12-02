/* ==========================================================
   «Проверено!» — клиентская логика
   Ни одного innerHTML / eval: вывод только textContent.
   Нет постоянных rAF-циклов; скролл passive + один троттлинг.
   Каждый модуль автономен и проверяет наличие своих узлов.
   ========================================================== */
   'use strict';

   (function () {
   
     /* ---------- Конфигурация ---------- */
     var CONFIG = Object.freeze({
       TOAST_MS: 4200,
       TOAST_MAX: 3,
       REVEAL_THRESHOLD: 0.14,
       NAV_MARGIN: '-45% 0px -50% 0px',
       UP_SHOW_PX: 620,
       STAGGER_MS: 60,
       STAGGER_GROUP: 3,
       KEYS: Object.freeze({
         checks: 'provereno.checks.v1',
         best: 'provereno.best.v1'
       })
     });
   
     /* Данные викторины */
     var QUIZ = Object.freeze([
       { text: 'Чтобы похудеть, нужно полностью убрать углеводы.', answer: 'myth',
         why: 'Значение имеет общий баланс рациона, а не запрет целой группы нутриентов. Цельные злаки, овощи и бобовые ВОЗ относит к основе здорового питания.',
         source: 'ВОЗ · Healthy diet' },
       { text: 'Подростку 15 лет достаточно шести часов сна.', answer: 'myth',
         why: 'CDC указывает для возраста 13–17 лет норму 8–10 часов в сутки. Шесть часов её не покрывают.',
         source: 'CDC · About Sleep' },
       { text: 'Прогулка быстрым шагом считается физической активностью.', answer: 'fact',
         why: 'ВОЗ: любая активность лучше её отсутствия. Ходьба, велосипед и бытовое движение тоже учитываются.',
         source: 'ВОЗ · Physical activity' },
       { text: 'Детокс-программы доказанно выводят шлаки из организма.', answer: 'myth',
         why: 'NCCIH отмечает нехватку доказательств пользы и возможные риски. Выведением продуктов обмена занимаются печень и почки.',
         source: 'NIH · NCCIH' },
       { text: 'Отказ от экрана перед сном помогает засыпать.', answer: 'fact',
         why: 'CDC включает отказ от гаджетов перед сном в гигиену сна наряду с регулярным режимом и тёмной прохладной спальней.',
         source: 'CDC · About Sleep' }
     ]);
   
     var $ = function (s, r) { return (r || document).querySelector(s); };
     var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
     var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
     var calm = function () { return motion.matches; };
     var hasIO = 'IntersectionObserver' in window;
     var behavior = function () { return calm() ? 'auto' : 'smooth'; };
   
     /* ---------- Хранилище ---------- */
     var store = {
       read: function (key, fallback) {
         try {
           var raw = window.localStorage.getItem(key);
           return raw === null ? fallback : JSON.parse(raw);
         } catch (err) { return fallback; }
       },
       write: function (key, value) {
         try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
         catch (err) { return false; }
       }
     };
   
     /* ---------- Картинки: автоподбор расширения ----------
        Windows иногда прячет настоящее расширение (.webp.png),
        поэтому при ошибке загрузки пробуем запасные имена. */
     function initImages() {
       $$('img[data-fallback]').forEach(function (img) {
         var variants = (img.getAttribute('data-fallback') || '').split('|');
         var idx = 0;
         var loaded = false;
   
         img.addEventListener('load', function () { loaded = true; });
   
         function advance() {
           if (loaded) return;
           if (img.complete && img.naturalWidth > 0) return;
           if (idx >= variants.length) {
             var frame = img.parentElement;
             if (frame && frame.classList.contains('img-frame')) frame.classList.add('is-missing');
             else img.classList.add('is-hidden');
             return;
           }
           img.setAttribute('src', variants[idx]);
           idx += 1;
         }
   
         img.addEventListener('error', advance);
         /* Если ошибка случилась до запуска отложенного скрипта */
         if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) advance();
       });
     }
   
     /* ---------- Уведомления ---------- */
     var toastBox = $('#toasts');
   
     function toast(text, kind, action) {
       if (!toastBox) return;
       while (toastBox.children.length >= CONFIG.TOAST_MAX) toastBox.removeChild(toastBox.firstElementChild);
   
       var el = document.createElement('div');
       el.className = 'toast ' + (kind || 'info');
       var span = document.createElement('span');
       span.textContent = text;
       el.appendChild(span);
   
       var timer;
       function close() {
         window.clearTimeout(timer);
         el.classList.add('out');
         el.addEventListener('animationend', function () {
           if (el.parentNode) el.parentNode.removeChild(el);
         }, { once: true });
       }
   
       if (action) {
         var btn = document.createElement('button');
         btn.type = 'button';
         btn.className = 'toast-btn';
         btn.textContent = action.label;
         btn.addEventListener('click', function () { action.run(); close(); });
         el.appendChild(btn);
       }
   
       toastBox.appendChild(el);
       timer = window.setTimeout(close, CONFIG.TOAST_MS);
     }
   
     /* ---------- Появление блоков при скролле ---------- */
     function initReveal() {
       var items = $$('.reveal');
       if (!items.length) return;
       if (!hasIO || calm()) { items.forEach(function (el) { el.classList.add('is-in'); }); return; }
   
       $$('.cards, .values, .sources').forEach(function (group) {
         Array.prototype.forEach.call(group.children, function (child, i) {
           child.style.setProperty('--d', (i % CONFIG.STAGGER_GROUP) * CONFIG.STAGGER_MS + 'ms');
         });
       });
   
       var io = new IntersectionObserver(function (entries) {
         entries.forEach(function (e) {
           if (!e.isIntersecting) return;
           e.target.classList.add('is-in');
           io.unobserve(e.target);
         });
       }, { threshold: CONFIG.REVEAL_THRESHOLD });
   
       items.forEach(function (el) { io.observe(el); });
     }
   
     /* ---------- Мобильное меню ---------- */
     function initMenu() {
       var burger = $('#burger');
       var nav = $('#nav');
       if (!burger || !nav) return;
   
       function setOpen(open) {
         nav.classList.toggle('is-open', open);
         burger.setAttribute('aria-expanded', String(open));
         burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
       }
   
       burger.addEventListener('click', function () { setOpen(burger.getAttribute('aria-expanded') !== 'true'); });
       nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
       document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
       document.addEventListener('click', function (e) {
         if (!nav.classList.contains('is-open')) return;
         if (nav.contains(e.target) || burger.contains(e.target)) return;
         setOpen(false);
       });
     }
   
     /* ---------- Прогресс чтения и кнопка «наверх» ---------- */
     function initScrollUI() {
       var bar = $('#readbar');
       var up = $('#up');
       var queued = false;
   
       function paint() {
         queued = false;
         var doc = document.documentElement;
         var max = doc.scrollHeight - window.innerHeight;
         var ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
         if (bar) bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
         if (up) up.hidden = window.scrollY < CONFIG.UP_SHOW_PX;
       }
   
       window.addEventListener('scroll', function () {
         if (queued) return;
         queued = true;
         window.requestAnimationFrame(paint);
       }, { passive: true });
       window.addEventListener('resize', paint, { passive: true });
   
       if (up) up.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: behavior() }); });
       paint();
     }
   
     /* ---------- Подсветка активного раздела ---------- */
     function initActiveNav() {
       var links = $$('.nav-a');
       if (!links.length || !hasIO) return;
       var pairs = [];
       links.forEach(function (link) {
         var sec = document.getElementById(link.getAttribute('href').slice(1));
         if (sec) pairs.push({ sec: sec, link: link });
       });
       var io = new IntersectionObserver(function (entries) {
         entries.forEach(function (e) {
           if (!e.isIntersecting) return;
           links.forEach(function (l) { l.classList.remove('is-on'); });
           pairs.forEach(function (p) { if (p.sec === e.target) p.link.classList.add('is-on'); });
         });
       }, { rootMargin: CONFIG.NAV_MARGIN });
       pairs.forEach(function (p) { io.observe(p.sec); });
     }
   
     /* ---------- Парение лампочки гаснет вне экрана ---------- */
     function initHeroMotion() {
       var art = $('#heroArt');
       if (!art || !hasIO || calm()) return;
       var io = new IntersectionObserver(function (entries) {
         art.classList.toggle('is-paused', !entries[0].isIntersecting);
       }, { threshold: 0 });
       io.observe(art);
     }
   
     /* ---------- Разборы: раскрытие и фильтр ---------- */
     function initMyths() {
       var cards = $$('.card');
       if (!cards.length) return;
       var chips = $$('.chip');
       var counter = $('#mythCount');
   
       cards.forEach(function (card) {
         var btn = $('.more', card);
         var ans = $('.answer', card);
         if (!btn || !ans) return;
         ans.hidden = true;
         btn.addEventListener('click', function () {
           var open = ans.hidden;
           ans.hidden = !open;
           ans.classList.toggle('is-open', open);
           btn.setAttribute('aria-expanded', String(open));
           btn.textContent = open ? 'Свернуть разбор' : 'Читать разбор';
         });
       });
   
       function renderCount(visible) {
         if (counter) counter.textContent = 'Показано ' + visible + ' из ' + cards.length + ' разборов';
       }
   
       chips.forEach(function (chip) {
         chip.addEventListener('click', function () {
           var filter = chip.dataset.filter;
           chips.forEach(function (c) {
             var on = c === chip;
             c.classList.toggle('is-on', on);
             c.setAttribute('aria-pressed', String(on));
           });
           var visible = 0;
           cards.forEach(function (card) {
             var show = filter === 'all' || card.dataset.cat === filter;
             card.hidden = !show;
             if (!show) return;
             visible += 1;
             if (!calm()) {
               card.classList.remove('is-pop');
               void card.offsetWidth;
               card.classList.add('is-pop');
             }
           });
           renderCount(visible);
         });
       });
   
       renderCount(cards.length);
     }
   
     /* ---------- Викторина ---------- */
     function initQuiz() {
       var start = $('#quizStart');
       var run = $('#quizRun');
       var end = $('#quizEnd');
       var begin = $('#quizBegin');
       if (!start || !run || !end || !begin) return;
   
       var stepEl = $('#qStep'), scoreEl = $('#qScore'), fillEl = $('#qFill'), textEl = $('#qText');
       var picks = $$('.pick');
       var feedback = $('#qFeedback'), verdictEl = $('#qVerdict'), explainEl = $('#qExplain'), sourceEl = $('#qSource');
       var nextBtn = $('#qNext'), againBtn = $('#quizAgain');
       var endScore = $('#endScore'), endLevel = $('#endLevel'), endAdvice = $('#endAdvice');
   
       var index = 0, correct = 0, locked = false;
   
       function showQuestion() {
         locked = false;
         feedback.hidden = true;
         stepEl.textContent = 'Вопрос ' + (index + 1) + ' из ' + QUIZ.length;
         scoreEl.textContent = 'Верно: ' + correct;
         fillEl.style.transform = 'scaleX(' + (index / QUIZ.length).toFixed(4) + ')';
         textEl.textContent = QUIZ[index].text;
         picks.forEach(function (b) { b.disabled = false; b.classList.remove('is-right', 'is-wrong'); });
       }
   
       function finish() {
         run.hidden = true;
         end.hidden = false;
         endScore.textContent = correct + ' / ' + QUIZ.length;
   
         var best = store.read(CONFIG.KEYS.best, 0);
         if (correct > best) { store.write(CONFIG.KEYS.best, correct); best = correct; }
   
         if (correct <= 2) {
           endLevel.textContent = 'Мифы пока побеждают';
           endAdvice.textContent = 'Загляни в разборы: там коротко объяснено, что говорят ВОЗ и CDC, и есть ссылки на оригиналы.';
         } else if (correct <= 4) {
           endLevel.textContent = 'Хорошая база';
           endAdvice.textContent = 'Большинство утверждений ты раскусил. Пройди чек-лист надёжной публикации — он закрепит навык.';
         } else {
           endLevel.textContent = 'Фактчекер уровня «профи»';
           endAdvice.textContent = 'Все пять верно. Лучший рекорд сохранён в этом браузере: ' + best + ' из ' + QUIZ.length + '.';
         }
         toast('Викторина пройдена: ' + correct + ' из ' + QUIZ.length, correct > 2 ? 'ok' : 'info');
       }
   
       picks.forEach(function (btn) {
         btn.addEventListener('click', function () {
           if (locked) return;
           locked = true;
           var item = QUIZ[index];
           var right = btn.dataset.answer === item.answer;
           if (right) correct += 1;
   
           picks.forEach(function (b) {
             b.disabled = true;
             if (b.dataset.answer === item.answer) b.classList.add('is-right');
             else if (b === btn) b.classList.add('is-wrong');
           });
   
           verdictEl.textContent = right ? 'Верно!' : 'Не совсем.';
           verdictEl.className = 'q-verdict ' + (right ? 'ok' : 'no');
           explainEl.textContent = item.why;
           sourceEl.textContent = 'Источник: ' + item.source;
           scoreEl.textContent = 'Верно: ' + correct;
           fillEl.style.transform = 'scaleX(' + ((index + 1) / QUIZ.length).toFixed(4) + ')';
           nextBtn.textContent = index === QUIZ.length - 1 ? 'Показать результат' : 'Дальше';
           feedback.hidden = false;
         });
       });
   
       nextBtn.addEventListener('click', function () {
         index += 1;
         if (index >= QUIZ.length) finish(); else showQuestion();
       });
   
       function restart() {
         index = 0; correct = 0;
         start.hidden = true; end.hidden = true; run.hidden = false;
         showQuestion();
       }
   
       begin.addEventListener('click', restart);
       againBtn.addEventListener('click', restart);
     }
   
     /* ---------- Чек-лист с отменой сброса ---------- */
     function initChecklist() {
       var list = $('#checks');
       if (!list) return;
       var boxes = $$('input[type="checkbox"]', list);
       var num = $('#checkNum'), fill = $('#checkFill'), verdict = $('#checkVerdict');
       var reset = $('#checkReset');
       var saved = store.read(CONFIG.KEYS.checks, {});
   
       function persist() {
         var state = {};
         boxes.forEach(function (b, i) { state[i] = b.checked; });
         store.write(CONFIG.KEYS.checks, state);
       }
   
       function render(announce) {
         var done = boxes.filter(function (b) { return b.checked; }).length;
         if (num) num.textContent = String(done);
         if (fill) fill.style.transform = 'scaleX(' + (done / boxes.length).toFixed(4) + ')';
         if (verdict) {
           verdict.classList.remove('good', 'mid', 'bad');
           if (done === 0) verdict.textContent = 'Отмечай то, что есть в публикации.';
           else if (done <= 2) { verdict.textContent = 'Слабые признаки: доверять рано, ищи подтверждения.'; verdict.classList.add('bad'); }
           else if (done <= 4) { verdict.textContent = 'Уже лучше, но проверка не закончена.'; verdict.classList.add('mid'); }
           else { verdict.textContent = 'Похоже на надёжный материал. Всё равно открой первоисточник.'; verdict.classList.add('good'); }
         }
         if (announce && done === boxes.length) toast('Все пять признаков на месте. Отличная привычка.', 'ok');
       }
   
       boxes.forEach(function (box, i) {
         box.checked = saved && saved[i] === true;
         box.addEventListener('change', function () { persist(); render(true); });
       });
   
       if (reset) {
         reset.addEventListener('click', function () {
           var backup = boxes.map(function (b) { return b.checked; });
           if (!backup.some(Boolean)) { toast('Отметок пока нет — сбрасывать нечего.', 'warn'); return; }
           boxes.forEach(function (b) { b.checked = false; });
           persist();
           render(false);
           toast('Чек-лист очищен.', 'info', {
             label: 'Вернуть',
             run: function () {
               boxes.forEach(function (b, i) { b.checked = backup[i]; });
               persist();
               render(false);
             }
           });
         });
       }
   
       render(false);
     }
   
     /* ---------- Политика: делегирование событий ----------
        Один слушатель на document — работает при любом порядке
        инициализации и не зависит от конкретных узлов. */
     function initPolicy() {
       var dialog = $('#policy');
       if (!dialog) return;
       var supported = typeof dialog.showModal === 'function';
   
       function open() {
         if (supported) { if (!dialog.open) dialog.showModal(); }
         else dialog.setAttribute('open', '');
       }
       function close() {
         if (supported) { if (dialog.open) dialog.close(); }
         else dialog.removeAttribute('open');
       }
   
       document.addEventListener('click', function (e) {
         var t = e.target;
         if (!t || !t.closest) return;
         if (t.closest('[data-open-policy]')) { e.preventDefault(); open(); return; }
         if (t.closest('[data-close-policy]')) { e.preventDefault(); close(); }
       });
   
       /* Клик по затемнённой области закрывает окно */
       dialog.addEventListener('click', function (e) {
         if (e.target === dialog) close();
       });
     }
   
     /* ---------- Запуск ---------- */
     initImages();
     initReveal();
     initMenu();
     initScrollUI();
     initActiveNav();
     initHeroMotion();
     initMyths();
     initQuiz();
     initChecklist();
     initPolicy();
   
   })();
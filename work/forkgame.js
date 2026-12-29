(() => {
  'use strict';

  const rounds = [
    ['Как заходим на <i>вебинар?</i>', 'С камерой', 'Без камеры', 9, 'Кто без камеры, помашите!'],
    ['Что <i>страшнее</i> услышать?', '«Вас не слышно!»', '«Мы всё слышали!»', 7, 'На «три» скажите свой вариант хором!'],
    ['Делюсь экраном. <i>Что закрыть?</i>', 'Рабочий чат', 'Историю поиска', 9.5, 'Скорее! Я уже в эфире!']
  ];

  const box = (name, inner = '') => '<div class="fg-' + name + '">' + inner + '</div>';
  const picture = key => '<img alt="" draggable="false" src="' + media[key] + '">';
  const group = (n, fn) => Array.from({length:n}, (_, i) => fn(i)).join('');
  const stamp = word => box('ribbon', '<span>' + word + '</span>');
  const star = '<svg class="fg-star" viewBox="-20 -20 40 40" aria-hidden="true">' +
    '<path fill="currentColor" d="M0-20Q1-5 3-4L11-10 5-2Q7-1 20 0Q5 1 4 3L11 10 3 5Q1 6 0 20Q-1 6-3 5L-11 10-5 3Q-6 1-20 0Q-6-1-5-3L-11-10-3-4Q-1-5 0-20Z"/></svg>';

  // Each ornament swings from its own suspension point. The labels stay still.
  function ornament(n, label) {
    return box('side fg-side' + n,
      box('pendulum', box('chain') + box('clasp') +
        box('globe', box('rays') + box('glass') + box('digit', n) + box('glint', star))) +
      box('label', label));
  }

  function payoff(k) {
    if (k === 1) {
      return box('print', picture('P03') + box('finder') + box('wave', star)) +
        box('line', 'Я вас <i>всех</i> вижу!');
    }
    if (k === 2) {
      const levels = group(45, () => '<span></span>');
      return box('sign', box('signal') + (variant==='host'?'Идёт запись':'<span class="fg-counter">00:00</span>')) +
        box('meter', levels) + box('line', variant==='host'?'«Диас, <i>это вырезать?</i>»':'А запись-то <i>идёт!</i>');
    }
    return box('browser',
      box('rail', '<span>Ноутбук Диаса &nbsp; / &nbsp; История поиска</span>' + box('close', '×')) +
      box('search', '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" aria-hidden="true">' +
        '<circle cx="19" cy="19" r="14"/><path d="M30 30l13 13"/></svg>' +
        box('query', 'Как узнать,<br>чей день рождения,' + box('finish', 'если уже ешь торт?'))) +
      box('cake', picture('P27')) +
      box('result', variant==='cat'?'Найден рецепт «Селёдка под шубой»':'Найден рецепт торта «Наполеон»'));
  }

  function art(k) {
    const [heading, first, second] = rounds[k - 1];
    const pointer = '<svg viewBox="0 0 42 55" aria-hidden="true">' +
      '<path stroke="#1d1414" stroke-width="2.7" stroke-linejoin="round" fill="#fffcee" d="M3 2L4 45 15 34 23 52 32 48 24 31 40 31Z"/></svg>';
    return box('scenery', picture('stage') + box('beam fg-left') + box('beam fg-right')) +
      box('poll',
        stamp('Одна из двух &nbsp; • &nbsp; ' + k + ' / 3') +
        box('question', heading) +
        ornament(1, first) + ornament(2, second) +
        box('invite', star + '<span></span>' + star)) +
      box('reveal fg-r' + k, payoff(k)) +
      (k === 3 ? box('mouse', pointer) : '') + box('flare');
  }

  const clamp = x => Math.max(0, Math.min(x, 1));
  const out = t => 1 - (1 - clamp(t)) ** 3;
  const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const set = (el, key, value) => {
    if (el.style[key] !== value) el.style[key] = value;
  };
  const move = (el, value) => set(el, 'transform', value);
  const opacity = (el, n) => set(el, 'opacity', String(clamp(n)));
  const pulse = (t, at, width) => Math.exp(-(((t - at) / width) ** 2));
  let frame = 0;

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function start(el, k, getSeconds) {
    stop();
    const host = el.querySelector('.decision') || el;
    host.classList.add('decision');
    host.dataset.fork = k;
    host.innerHTML = art(k);
    const one = cls => host.querySelector('.fg-' + cls);
    const all = cls => Array.from(host.querySelectorAll('.fg-' + cls));
    const poll = one('poll'), reveal = one('reveal'), flare = one('flare');
    const beams = all('beam'), balls = all('pendulum'), glints = all('glint');
    const invitation = one('invite'), text = invitation.querySelector('span');
    const line = one('line'), print = one('print'), wave = one('wave');
    const signal = one('signal'), levels = all('meter span'), counter=one('counter');
    const result = one('result'), mouse = one('mouse'), finish = one('finish'), cake = one('cake');
    const [, , , change, instruction] = rounds[k - 1];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let previous = -1;

    // The show clock is the sole time source, including replay and seeking.
    function draw(t) {
      const since = t - 13;
      const cut = still ? Number(since >= 0) : smooth(since / .33);
      const entry = still ? cut : out(since / .58);
      const swing = still ? 0 : Math.sin(t * .73) * 2;
      beams.forEach((b, i) => {
        const angle = (i ? 1 : -1) * (41 + swing + 11 * cut);
        move(b, 'rotate(' + angle + 'deg)');
      });
      opacity(poll, 1 - cut);
      opacity(reveal, cut);
      opacity(flare, still ? 0 : .38 * pulse(t, 13.18, .127));
      if (cut < 1) {
        const words = t < change ? 'Покажите один или два пальца' : instruction;
        if (text.textContent !== words) text.textContent = words;
        if (!still) {
          const scale = 1 + .055 * pulse(t, change + .18, .16);
          move(invitation, 'scale(' + scale + ')');
          balls.forEach((ball, i) => {
            const u = Math.max(0, t - .13 * i);
            const angle = (i ? 1 : -1) * (10 * Math.exp(-1.08 * u) * Math.cos(u * 4.1) +
              1.32 * Math.sin(u * 1.65 + i * .65) + cut * 17);
            move(ball, 'translateY(' + (-1.3 * (1 - out(u / .65)) - 14 * cut) +
              'cqw) rotate(' + angle + 'deg)');
            const twinkle = pulse(u % 4.6, 1.25 + i * 1.85, .3);
            move(glints[i], 'rotate(' + (u * 26) + 'deg) scale(' + (.36 + 1.1 * twinkle) + ')');
            opacity(glints[i], .42 + twinkle);
          });
        }
      }

      if (cut > 0) {
        if (k === 1) {
          move(print, 'scale(' + (.82 + .18 * entry) + ') rotate(' + (4 * (1 - entry) - 1.25) + 'deg)');
          const mark = still ? 1 : out((since - 2.3) / .35);
          opacity(wave, mark);
          move(wave, 'scale(' + (mark * (still ? 1 : 1 + .16 * Math.sin(t * 6))) + ')');
        } else if (k === 2) {
          move(reveal, 'translateY(' + (-10 * (1 - entry)) + 'cqw)');
          opacity(signal, still ? 1 : .77 + .23 * Math.cos(since * 5));
          if(counter){const stamp='00:'+String(Math.max(0,Math.floor(since))).padStart(2,'0');if(counter.textContent!==stamp)counter.textContent=stamp}
          levels.forEach((bar, i) => {
            const u = still ? 0 : since;
            const level = .15 + .85 * Math.abs(Math.sin(i * .62 + 4 * u) * Math.cos(i * .24 - 3 * u));
            move(bar, 'scaleY(' + (level * Math.sin(Math.PI * (i + 1) / (levels.length + 1))) + ')');
          });
        } else {
          move(reveal, 'translateY(' + ((1 - entry) * 16) + 'cqw) rotateX(' + ((1 - entry) * 22) + 'deg)');
          const beat = still ? Number(t >= 15.5) : out((t - 15.42) / .36);
          opacity(finish, beat);
          move(finish, 'translateY(' + (1 - beat) + 'cqw)');
          move(cake, 'rotate(' + (2.5 + (1 - beat) * 3) + 'deg) translateX(' + ((1 - beat) * 2) + 'cqw)');
        }
        if (line) {
          const begin = k === 1 ? 13.88 : (k===2 && variant!=='host' ? 16 : 15.43);
          const show = still ? Number(t >= begin) : out((t - begin) / .4);
          opacity(line, show);
          move(line, 'translateY(' + (3 * (1 - show)) + 'cqw)');
        }
      }

      if (result) {
        const fade = still ? Number(t>=17) : smooth((t-16.89)/.32);
        opacity(result,fade);
        move(result,'translateY('+(1-fade)*1.45+'cqw)');
      }
      if (mouse) {
        const s = smooth((t - 13) / .7);
        const side = smooth((t - 8.2) / 1.17) - smooth((t - 10.7) / .83);
        const x = (1 - s) * (34 + 44 * side) + s * (85 - 7 * pulse(t, 14.3, .47));
        const y = (1 - s) * (29.2 - 1.42 * Math.sin(t * 2.54)) + s * (14 + 3 * pulse(t, 14.3, .35));
        opacity(mouse, still ? 0 : smooth((t - 7.15) / .26) * (1 - smooth((t - 15.5) / .45)));
        move(mouse, 'translate(' + x + 'cqw,' + y + 'cqw)');
      }
    }

    function tick() {
      const now = Math.min(20, Math.max(0, getSeconds()));
      if (now !== previous) draw(now);
      previous = now;
      frame = now < 20 ? requestAnimationFrame(tick) : 0;
    }
    tick();
  }

  window.ZFork = {start, stop};
})();

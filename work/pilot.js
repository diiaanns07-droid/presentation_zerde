(() => {
  'use strict';
  const box = (cls, inside = '') => '<div class="pl-' + cls + '">' + inside + '</div>';
  const pic = key => '<img draggable="false" alt="" src="' + media[key] + '">';
  const star = '<svg class="pl-star" viewBox="-18 -18 36 36" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.45">' +
    [0,60,120,180,240,300].map(a => '<path transform="rotate(' + a + ')" d="M0 0V-17 M-5-13L0-8 5-13 M-4-6L4-6"/>').join('') + '</g></svg>';
  const paperclip = box('clip', '<span></span>');
  const polaroid = (key, caption, style = '') =>
    '<div class="pl-print" style="' + style + '">' + box('photo', pic(key)) +
    '<span>' + caption + '</span></div>';
  const desk = () => box('wood', pic('desk')) + box('dust',
    Array.from({length:14}, (_, i) => '<span style="--n:' + i + ';left:' +
      (3 + (i * 79) % 92) + '%;top:' + (7 + (i * 41) % 88) + '%"></span>').join(''));

  function opening(el, cat) {
    el.querySelector('.paperbody').innerHTML =
      box('cover', '<strong>Годовой отчёт</strong><div>Итоги работы учебного центра<br>за 2026 год</div>' +
        '<small>Докладчик — Диас</small>') +
      box('pile', box('pages') + box('top',
        box('year', '2026') + box('edition', '<b>184</b><span>слайда</span>') +
        paperclip + box('seal', 'Краткая версия')));
    el.style.setProperty('--pl-hit', cat ? '1.1s' : '6s');
  }

  // Burn samples its canvas at ignition. Put the ballot on that very sheet
  // when it is prepared so the vote itself burns with no intervening frame.
  function ballot(el, cat) {
    const burn = el.querySelector('.burn');
    const paint = () => {
      const page = burn.querySelector('canvas');
      if (!page || burn.dataset.burn !== 'ready') return;
      const c = page.getContext('2d');
      c.save();
      c.setTransform(page.width / 1600, 0, 0, page.height / 900, 0, 0);
      const ink = '#193657', blue = '#1b416f', red = '#a02e25';
      const text = (value, x, y, font, color = ink, align = 'left') => {
        c.font = font + 'px Arial,sans-serif';
        c.textAlign = align; c.fillStyle = color; c.fillText(value, x, y);
      };
      c.fillStyle = '#fff'; c.fillRect(0, 160, 1600, 635);
      text('Вопрос на голосование', 100, 266, 'bold 73');
      const row = (n, y, left, right, col, tint) => {
        c.fillStyle = tint; c.fillRect(100, y, 1400, 153);
        c.fillStyle = col; c.fillRect(100, y, 10, 153);
        text(n, 143, y + 96, 'bold 50', col);
        text(left, 252, y + 97, 'bold 54', col);
        text(right, 1450, y + 96, '50', col, 'right');
      };
      row('01', 330, 'Слушать все 184 слайда?', 'Поднимите руку', blue, '#edf2f8');
      row('02', 508, 'Сжечь отчёт?', cat ? 'Хлопните два раза!' : 'Хлопните!', red, '#fff0e9');
      c.strokeStyle = red; c.lineCap = 'round'; c.lineWidth = 4.5;
      c.beginPath(); c.moveTo(253, 637); c.quadraticCurveTo(398, 619, 621, 633);
      c.quadraticCurveTo(481, 627, 306, 645); c.stroke();
      c.fillStyle = blue; c.fillRect(0, 805, 1600, 95);
      text('Пункт 2. Судьба отчёта', 102, 864, '31', '#fff');
      text('2 из 184', 1497, 864, '31', '#fff', 'right');
      page.setAttribute('aria-label', 'Слушать все 184 слайда? Поднимите руку. Сжечь отчёт? ' +
        (cat ? 'Хлопните два раза!' : 'Хлопните!'));
      c.restore();
    };
    new MutationObserver(paint).observe(burn, {childList:true, attributes:true, attributeFilter:['data-burn']});
    paint();
    el.insertAdjacentHTML('beforeend', box('coverrow') + box('undersign'));
  }

  function birthday() {
    return box('story',
      box('backup', 'Резервная копия') +
      box('opening', 'В первые дни<br>в <i>«Зерде»</i>') +
      box('punch', 'А кого мы<br><i>поздравляем?</i>')) +
      box('birthday', box('wallet') +
        polaroid('P31', 'Праздники в офисе', '--n:0;--delay:.45s;--angle:-4deg') +
        polaroid('P32', 'Зерде &nbsp; · &nbsp; 2026', '--n:1;--delay:6.45s;--angle:3deg'));
  }

  function toast() {
    return box('postcard', box('paperedge') + box('mail', star + '<b>2026</b>') +
      box('greeting', 'Тост &nbsp; • &nbsp; Черновик') +
      '<div class="typing"><span></span><b></b></div>' +
      box('chorus', 'Все вместе!') + paperclip);
  }

  function ledger() {
    const sheet = (period, caption, photo, side) =>
      box('leaf pl-' + side,
        box('months', period) + box('witness', caption) +
        box('contact', pic(photo)) + box('tape'));
    return box('journal',
      sheet('Январь — сентябрь', 'Со слов очевидцев', 'P03', 'first') +
      sheet('Октябрь — декабрь', 'Лично за столом', 'P27', 'second') +
      box('spine') + box('bookmark'));
  }

  function staircase(cat) {
    const labels = ['Кадр первый', 'Ещё один', 'И ещё…', 'Вдвоём', 'Втроём', 'Все в сборе!'];
    const cards = ['T1','T2','T5','T4','T3','P30'].map((key, i) => {
      const rot = [-8,5.3,-3.5,8.2,-5.6,1.8][i], dx = [-2.3,3,0,4,-3,0][i];
      return polaroid(key, labels[i], '--n:' + i + ';--delay:' + (i * 2.6).toFixed(1) +
        's;--angle:' + rot + 'deg;--dx:' + dx + 'cqw');
    }).join('');
    return box('story', box('archive', 'Фотоархив &nbsp; / &nbsp; Зерде') +
      box('singular', cat ? 'Одно фото<br><i>на пропуск</i>' : 'Давайте<br>только <i>одну</i><br>фотографию') +
      box('plural', cat ? 'Расширяем<br><i>турникет!</i>' : 'Проще сразу<br><i>звать всех!</i>')) +
      box('stairs', cards) + box('exposure');
  }

  function mount(el, s) {
    const id = s.orig;
    if (![0,4,2,3,1,5].includes(id) || el.classList.contains('pl-pilot')) return;
    const cat = typeof variant !== 'undefined' && variant === 'cat';
    el.classList.add('pl-pilot', 'pl-scene' + id);
    if (cat) el.classList.add('pl-cat');
    if (id === 0) return opening(el, cat);
    if (id === 4) return ballot(el, cat);
    el.classList.add('pl-archive');
    const scene = {2:birthday,3:toast,1:ledger,5:staircase}[id];
    el.innerHTML = desk() + scene(cat);
  }

  window.ZPilot = {mount};
})();

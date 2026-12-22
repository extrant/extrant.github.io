/* Posegraph 更新日志 */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LOCAL = 'changelog.json';                                  // 随页面一起放的副本：GitHub 连不上时用
  const REMOTE = 'https://raw.githubusercontent.com/extrant/Posegraph/main/Posegraph/Changelog/changelog.json';   // 发版后自动是最新的
  const TUTORIAL = 'https://github.com/extrant/Posegraph/blob/main/docs/tutorial/';
  const T = {
    zh: { log: '更新日志', get: 'GitHub 下载', guide: '使用教程', qq: 'QQ 群', open: '全部展开', close: '全部收起', other: 'English', doc: 'Posegraph 更新日志', cut: '重新切一次', fail: '日志没有加载出来，可以直接看 GitHub 发布页。', book: 'README.zh-CN.md' },
    en: { log: 'Changelog', get: 'Download on GitHub', guide: 'Tutorial', qq: 'QQ group', open: 'Expand all', close: 'Collapse all', other: '中文', doc: 'Posegraph changelog', cut: 'Cut it again', fail: 'The changelog could not be loaded. See the releases on GitHub instead.', book: 'README.md' },
  };
  let store = null; try { store = localStorage.getItem('posegraph-log-lang'); } catch { /* 隐私模式 */ }
  let lang = T[store] ? store : /^zh/i.test(navigator.language) ? 'zh' : 'en';

  /* ---------- 数字字形：自己画的，高 140；[宽, 路径] ---------- */
  const SIX = 'M106 36L69 40C67 32 63 28 57 28C46 28 41 38 40 58C46 51 54 47 65 47C92 47 109 65 109 92C109 121 89 140 57 140C20 140 2 116 2 72C2 26 22 0 59 0C87 0 103 13 106 36ZM57 73C47 73 42 80 42 92C42 105 47 113 57 113C66 113 71 106 71 93C71 80 66 73 57 73Z';
  const GLYPH = {
    0: [112, 'M56 0C96 0 112 28 112 70S96 140 56 140S0 112 0 70S16 0 56 0ZM56 29C44 29 38 43 38 70S44 111 56 111S74 97 74 70S68 29 56 29Z'],
    1: [98, 'M38 0H72V108H98V140H2V108H32V46H0V21C17 19 30 12 38 0Z'],
    2: [108, 'M4 48C6 17 26 0 55 0C86 0 105 17 105 43C105 62 95 74 78 86L53 105V107H108V140H2V111L46 76C59 66 65 58 65 47C65 36 61 30 54 30C46 30 42 37 41 51Z'],
    3: [108, 'M6 40C8 14 28 0 55 0C86 0 104 14 104 36C104 51 96 61 82 66V67C98 71 108 82 108 100C108 125 88 140 55 140C25 140 5 126 3 97L40 94C41 106 46 112 54 112C63 112 68 107 68 97C68 86 61 81 48 81H38V54H48C60 54 65 49 65 40C65 32 61 27 54 27C46 27 42 33 42 43Z'],
    4: [114, 'M54 0H98V84H114V114H98V140H61V114H0V82ZM61 84V38L31 84Z'],
    5: [108, 'M16 0H100V32H48L45 52C51 48 58 46 66 46C92 46 108 64 108 91C108 122 88 140 54 140C25 140 6 125 3 98L41 95C42 106 46 112 54 112C64 112 69 105 69 92C69 80 64 73 56 73C49 73 45 76 42 81L8 77Z'],
    6: [111, SIX],
    7: [106, 'M2 0H106V30C84 62 72 96 70 140H28C31 100 44 66 66 34H2Z'],
    8: [112, 'M56 0C85 0 103 14 103 37C103 51 96 61 84 66C100 71 109 83 109 100C109 125 89 140 56 140S3 125 3 100C3 83 12 71 28 66C16 61 9 51 9 37C9 14 27 0 56 0ZM56 27C48 27 44 32 44 41S48 55 56 55S68 50 68 41S64 27 56 27ZM56 81C46 81 41 87 41 97S46 113 56 113S71 107 71 97S66 81 56 81Z'],
    9: [111, SIX, 'rotate(180 55.5 70)'],
    '.': [40, 'M0 100H40V140H0Z'],
  };

  /* ---------- 切：每一刀是 [x, y, 角度, 滑开, 缝]，x y 是占整体宽高的比例，后两个的单位是字高 140 ---------- */
  const rad = Math.PI / 180;
  const half = (poly, x, y, a, side) => {
    const f = q => ((q[1] - y) * Math.cos(a) - (q[0] - x) * Math.sin(a)) * side, out = [];
    poly.forEach((q, i) => { const r = poly[(i + 1) % poly.length], u = f(q), v = f(r); if (u >= 0) out.push(q); if ((u >= 0) !== (v >= 0)) { const t = u / (u - v); out.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); } });
    return out;
  };
  let uid = 0;
  function cut(text, cuts, hot) {
    let w = 0, ink = '';
    for (const ch of text) { const g = GLYPH[ch]; if (!g) continue; ink += `<path transform="translate(${w})${g[2] ? ' ' + g[2] : ''}" fill-rule="evenodd" d="${g[1]}"/>`; w += g[0] + 13; }
    w -= 13;
    let bits = [{ q: [[-w, -300], [2 * w, -300], [2 * w, 440], [-w, 440]], dx: 0, dy: 0 }];
    for (const [cx, cy, deg, slide, gap] of cuts) {
      const a = deg * rad, next = [];
      for (const b of bits) for (const s of [-1, 1]) {
        const q = half(b.q, cx * w, cy * 140, a, s);
        if (q.length > 2) next.push({ q, dx: b.dx + s * (Math.cos(a) * slide - Math.sin(a) * gap) / 2, dy: b.dy + s * (Math.sin(a) * slide + Math.cos(a) * gap) / 2 });
      }
      bits = next;
    }
    const id = 'n' + ++uid;
    const body = cuts.length ? `<defs><g id="${id}">${ink}</g>${bits.map((b, i) => `<clipPath id="${id}-${i}"><path d="M${b.q.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}Z"/></clipPath>`).join('')}</defs>`
      + bits.map((b, i) => `<g class="p${i === hot ? ' hot' : ''}" style="--dx:${b.dx.toFixed(2)}px;--dy:${b.dy.toFixed(2)}px"><g clip-path="url(#${id}-${i})"><use href="#${id}"/></g></g>`).join('') : ink;
    const t = document.createElement('template');
    t.innerHTML = `<svg class="num" viewBox="0 0 ${w} 140" aria-hidden="true">${body}</svg>`;
    return t.content.firstChild;
  }
  const seeded = text => { let t = 0; for (const c of text) t = Math.imul(t ^ c.charCodeAt(0), 16777619) + 7; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; };

  /* 首屏的大数字：默认三刀，点一下换一种切法；鼠标左右移动时切口跟着开合 */
  const heroBox = $('#heroNum'), FIRST = [[.5, .5, -21, 23, 5], [.323, .52, 58, -15, 4], [.754, .417, -64, 12, 4]];
  let heroText = '';
  const settle = svg => { if (reduced) svg.classList.add('is-cut'); else { svg.getBoundingClientRect(); setTimeout(() => svg.classList.add('is-cut'), 260); } };
  function heroCut(cuts, hot) { const svg = cut(heroText, cuts, hot); heroBox.replaceChildren(svg); settle(svg); }
  heroBox.addEventListener('click', () => {
    const r = Math.random, a = (r() < .5 ? -1 : 1) * (12 + r() * 20);
    heroCut([[.35 + r() * .3, .35 + r() * .3, a, (r() < .5 ? -1 : 1) * (18 + r() * 10), 5], [.15 + r() * .25, .5, a + 60 + r() * 30, 12 + r() * 6, 4], [.65 + r() * .2, .5, a - 50 - r() * 30, -10 - r() * 6, 4]], Math.floor(r() * 4));
  });
  if (!reduced) addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && scrollY < innerHeight) $('.num.is-cut', heroBox)?.style.setProperty('--k', (1 + (e.clientX / innerWidth - .5) * .9).toFixed(3)); }, { passive: true });

  /* ---------- 日志 ---------- */
  let data = null;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const pick = o => o?.[lang] ?? o?.zh ?? o?.en ?? '';
  const date = d => String(d || '').replaceAll('-', '.');
  const list = $('#list'), all = $('#all');
  const syncAll = () => { all.textContent = T[lang][$$('.ver').length && $$('.ver').every(d => d.open) ? 'close' : 'open']; };
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-cut'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -18% 0px' });
  function line(text) {                                            // 「小标题：内容」的小标题标成蓝色
    const li = el('li'), m = /^([^：，。；]{2,14})：(.+)$/s.exec(text) || /^([^:,.;"]{2,28}): (.+)$/s.exec(text);
    if (m) li.append(el('b', '', m[1]), m[2]); else li.textContent = text;
    return li;
  }

  function render() {
    root.lang = lang === 'zh' ? 'zh-CN' : 'en'; document.title = T[lang].doc;
    $$('[data-t]').forEach(e => { e.textContent = T[lang][e.dataset.t]; });
    $('#lang').textContent = T[lang].other; $('#guide').href = TUTORIAL + T[lang].book; heroBox.setAttribute('aria-label', T[lang].cut);
    if (!data) return syncAll();
    const opened = new Set($$('.ver[open]').map(d => d.dataset.v)), first = !list.querySelector('.ver');
    const top = data.entries[0], key = v => String(v).split('.').slice(0, 2).join('.');
    $('#nowDate').textContent = date(top.date); $('#nowTitle').textContent = pick(top.title);
    if (heroText !== key(top.version)) { heroText = key(top.version); heroCut(FIRST, 3); }
    const groups = new Map();
    for (const e of data.entries) { const k = key(e.version); groups.has(k) ? groups.get(k).push(e) : groups.set(k, [e]); }
    const oldest = [...groups.keys()].pop();
    list.textContent = '';
    for (const [k, items] of groups) {
      const sec = el('section', 'series'), h = el('h2'), box = el('div'), r = seeded(k); sec.id = 's' + k;
      const deg = (r() < .5 ? -1 : 1) * (13 + r() * 22);
      const svg = cut(k, k === oldest ? [] : [[.5, .5, deg, 24 + r() * 8, 6]], r() < .5 ? 0 : 1);   // 首发那一版是完整的，往后每版都切一刀
      if (first && !reduced) seen.observe(svg); else svg.classList.add('is-cut');
      const max = k.length > 3 ? 1 : .76; svg.style.width = max * 100 + '%';
      h.setAttribute('aria-label', k); h.append(svg); sec.append(h, box);
      for (const e of items) {
        const d = el('details', 'ver'), s = el('summary'), a = el('a', 'no', e.version), ul = el('ul');
        d.id = 'v' + e.version; d.dataset.v = e.version; a.href = '#v' + e.version; d.open = first ? e === top : opened.has(e.version);
        s.append(a, el('h3', '', pick(e.title)), el('time', '', date(e.date)), el('i', 'mk'));
        for (const t of [].concat(pick(e.items) || [])) ul.append(line(t));
        d.append(s, ul); d.addEventListener('toggle', syncAll); box.append(d);
      }
      list.append(sec);
    }
    syncAll();
  }
  function openHash(first) {
    const d = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!d) return;
    $$('.is-hit').forEach(x => x.classList.remove('is-hit'));
    if (d.matches('.ver')) { d.open = true; d.classList.add('is-hit'); }
    d.scrollIntoView({ behavior: first === true ? 'instant' : 'auto' });
  }
  addEventListener('hashchange', openHash);
  all.addEventListener('click', () => { const v = $$('.ver'), open = !v.every(d => d.open); v.forEach(d => { d.open = open; }); });
  $('#lang').addEventListener('click', () => { lang = lang === 'zh' ? 'en' : 'zh'; try { localStorage.setItem('posegraph-log-lang', lang); } catch { /* 隐私模式 */ } render(); });

  const num = v => String(v).split('.').reduce((s, x) => s * 1000 + (+x || 0), 0);
  const load = (url, ms) => fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(ms) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => { if (!j.entries?.length) throw new Error('empty'); return j; });
  function use(j) {                                                // 谁新用谁；同版本以仓库里的为准
    if (data && num(j.entries[0].version) < num(data.entries[0].version)) return;
    if (data && JSON.stringify(j) === JSON.stringify(data)) return;
    const first = !data; data = j; render(); if (location.hash && (first || !touched)) openHash(true);
  }
  /* 带版本号的链接：字体加载完或窗口变宽窄后位置会变，用户自己动之前一直对准 */
  let touched = false;
  for (const t of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(t, () => { touched = true; }, { passive: true, once: true });
  const realign = () => { if (!touched && data && location.hash) openHash(true); };
  addEventListener('load', realign); addEventListener('resize', realign); document.fonts?.ready.then(realign);
  render();
  const local = load(LOCAL, 15000).then(use), remote = local.catch(() => {}).then(() => load(REMOTE, 8000)).then(use);
  Promise.allSettled([local, remote]).then(() => { if (!data) list.append(el('p', '', T[lang].fail)); });
  history.scrollRestoration = location.hash ? 'manual' : 'auto';
})();

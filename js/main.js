/* Siren — 滚轮驱动的罗马数字转场 */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const PAGES = ['home', 'about', 'works', 'journal', 'contact']; // I II III IV V
  const scenes = Object.fromEntries(PAGES.map(id => [id, document.getElementById(id)]));
  const navLinks = $$('[data-route]');
  const D = 640; // 每次转场需要滚过的距离（px），越大越慢

  /* ---------- 星空贴图 ---------- */
  (function stars(size = 1024, count = 620) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    let seed = 20261213;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < count; i++) {
      const r = Math.pow(rnd(), 4) * 1.5 + 0.3;
      g.fillStyle = `rgba(${rnd() > .7 ? '255,236,205' : '226,234,255'},${0.25 + rnd() * 0.7})`;
      g.beginPath(); g.arc(rnd() * size, rnd() * size, r, 0, 7); g.fill();
    }
    root.style.setProperty('--stars', `url(${c.toDataURL('image/png')})`);
  })();

  /* ---------- 罗马数字的几何（单位高度 1，x 以 0 为中心） ---------- */
  const I = x => { const b = .21, w = .1, h = .04; return [[x - b, 0], [x + b, 0], [x + b, h], [x + w, h], [x + w, 1 - h], [x + b, 1 - h], [x + b, 1], [x - b, 1], [x - b, 1 - h], [x - w, 1 - h], [x - w, h], [x - b, h]]; };
  const V = x => [[-.56, 0], [-.12, 0], [-.12, .04], [-.202, .04], [.077, .659], [.343, .04], [.27, .04], [.27, 0], [.52, 0], [.52, .04], [.403, .04], [-.01, 1], [-.442, .04], [-.56, .04]].map(([px, py]) => [px + x, py]);
  const NUMERALS = [
    { polys: [I(0)], anchor: [0, .5] },
    { polys: [I(-.25), I(.25)], anchor: [-.25, .5] },
    { polys: [I(-.5), I(0), I(.5)], anchor: [0, .5] },
    { polys: [I(-.52), V(.3)], anchor: [-.52, .5] },
    { polys: [V(0)], anchor: [-.16, .4] },
  ];
  /* t: 0→1。数字始终在画面正中放大；后段由 render() 把旧页面整体溶解掉 */
  function numeralPath(index, t) {
    const vw = innerWidth, vh = innerHeight, n = NUMERALS[index];
    const s0 = vh * .05, s1 = vh * 1.55;
    const s = s0 * Math.pow(s1 / s0, t);
    const ax = 0, ay = .5; // 始终以画面中心为焦点
    return n.polys.map(p => 'M' + p.map(([x, y]) => `${(vw / 2 + (x - ax) * s).toFixed(1)} ${(vh / 2 + (y - ay) * s).toFixed(1)}`).join('L') + 'Z').join('');
  }

  /* ---------- 滚动时间线 ----------
     做法同常见的 scrub + snap：画面平滑跟随滚轮；每个章节页有一小段停留区 G（滚过它画面不变）；
     松手后若停在转场中途，按滚动方向自动补完或退回，不锁输入、不加阻力。 */
  const G = 200;
  let H = 0, segs = [], rest = {}, lo = 0, hi = 0, scrollSeg = null;
  function layout() {
    const w = scenes.works, was = w.classList.contains('is-on');
    w.classList.add('is-on');
    H = Math.max(0, w.scrollHeight - w.clientHeight);
    if (!was) w.classList.remove('is-on');
    segs = []; scrollSeg = null; let p = 0;
    const add = (o, len) => { o.a = p; o.b = p += len; o.mid = (o.a + o.b) / 2; segs.push(o); return o; };
    PAGES.forEach((id, i) => {
      rest[id] = add({ type: 'hold', page: id }, G).mid;
      if (id === 'works' && H > 0) { scrollSeg = add({ type: 'scroll', page: id }, H); add({ type: 'hold', page: id }, G); }
      if (i < PAGES.length - 1) add({ type: 'trans', from: id, to: PAGES[i + 1] }, D);
    });
    lo = segs[0].mid; hi = segs[segs.length - 1].mid;
  }
  const segAt = pos => segs.find(s => pos <= s.b) || segs[segs.length - 1];
  function stateAt(pos) {
    const g = segAt(pos);
    const scroll = scrollSeg ? clamp(pos - scrollSeg.a, 0, H) : 0;
    if (g.type === 'trans') return { from: g.from, to: g.to, t: (pos - g.a) / D, scroll, push: 0 };
    return { from: g.page, to: null, t: 0, scroll, push: g.type === 'hold' ? (pos - g.mid) / (G / 2) : 0 };
  }

  const stroke = $('#numeral path');
  let page = null;
  function render({ from, to, t, scroll, push = 0 }) {
    t = to ? clamp(t, 0, 1) : 0;
    const mid = to && t > .0005 && t < .9995;
    const solo = mid ? null : (to && t >= .9995 ? to : from);
    for (const id of PAGES) {
      const el = scenes[id], on = mid ? (id === from || id === to) : id === solo;
      const top = mid && id === from, under = mid && id === to;
      el.classList.toggle('is-on', on);
      el.classList.toggle('is-top', top);
      el.classList.toggle('is-under', under);
      if (!top) { el.style.clipPath = ''; el.style.opacity = ''; }
      if (!under) el.style.removeProperty('--t');
    }
    if (mid) {
      // 新页面铺在下面；旧页面在上面，被挖出罗马数字形状的洞，后 40% 进度整体溶解
      const d = numeralPath(PAGES.indexOf(to), t);
      let fade = clamp((t - .6) / .4, 0, 1); fade = fade * fade * (3 - 2 * fade);
      scenes[from].style.clipPath = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${d}")`;
      scenes[from].style.opacity = (1 - fade).toFixed(3);
      scenes[to].style.setProperty('--t', t.toFixed(4));
      stroke.setAttribute('d', d);
      stroke.style.opacity = clamp(t * 10, 0, 1) * (1 - fade);
    } else stroke.setAttribute('d', '');

    if (scroll != null) {
      const w = scenes.works;
      if (w.classList.contains('is-on')) w.scrollTop = scroll;
      root.style.setProperty('--sy', scroll.toFixed(1));
    }
    const now = mid ? (t < .5 ? from : to) : solo;
    const nav = now === 'works' && scenes.works.scrollTop > innerHeight - 70 ? 'ink' : scenes[now].dataset.nav;
    if (document.body.dataset.nav !== nav) document.body.dataset.nav = nav;
    if (now !== page) {
      page = now;
      navLinks.forEach(a => a.classList.toggle('is-current', a.dataset.route === now));
      const hash = now === 'home' ? '#/' : `#/${now}`;
      if (location.hash !== hash) history.replaceState(null, '', hash);
    }
  }

  /* ---------- 输入：滚轮 / 触摸 / 键盘 ---------- */
  let cur = 0, target = 0, tween = null, idleTimer = 0, dirty = true;
  const lightbox = $('#lightbox');
  const locked = () => tween || lightbox.classList.contains('is-open');
  let lastDir = 0;
  function nudge(delta) {
    if (locked()) return;
    delta = clamp(delta, -160, 160);              // 单次输入封顶，猛滚也不会一下跳好几章
    lastDir = Math.sign(delta) || lastDir;
    target = clamp(clamp(target + delta, cur - 700, cur + 700), lo, hi);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(settle, 170);
  }
  /* 松手吸附：转场中途按滚动方向补完（过 18% 就继续，否则退回）；章节页上悄悄回到中点 */
  function settle() {
    if (tween) return;
    const g = segAt(target);
    if (g.type === 'hold') { if (segAt(cur) === g) cur = g.mid; target = g.mid; return; }
    if (g.type !== 'trans') return;
    const t = (target - g.a) / D, i = segs.indexOf(g);
    const forward = lastDir > 0 ? t > .18 : t > .82;
    target = forward ? segs[i + 1].mid : segs[i - 1].mid;
  }
  addEventListener('wheel', e => {
    e.preventDefault();
    nudge(e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY);
  }, { passive: false });
  let touchY = null;
  addEventListener('touchstart', e => { touchY = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchmove', e => {
    if (touchY == null) return;
    if (drag) { touchY = e.touches[0].clientY; return; }   // 正在拖动字标时不翻页
    const y = e.touches[0].clientY;
    nudge((touchY - y) * 2.2); touchY = y;
  }, { passive: true });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') return closeLightbox();
    const dir = ['ArrowDown', 'PageDown', ' '].includes(e.key) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
    if (!dir || locked()) return;
    e.preventDefault();
    const stops = segs.filter(h => h.type === 'hold').map(h => h.mid);
    const next = dir > 0 ? stops.find(v => v > target + 1) : [...stops].reverse().find(v => v < target - 1);
    if (next == null) return;
    const inWorks = scrollSeg && target >= scrollSeg.a - G / 2 - 1 && target <= scrollSeg.b + G / 2 + 1;
    target = inWorks && Math.abs(next - target) > 420 + G / 2 ? target + dir * 420 : next;
  });

  /* 点击导航：直接以目标页的数字做一次转场（I–V 对应五个页面） */
  function goTo(id) {
    if (!scenes[id] || tween) return;
    closeLightbox();
    if (id === page) { target = rest[id]; return; }
    const scroll = page === 'works' ? scenes.works.scrollTop : 0;
    tween = { from: page, to: id, scroll, t0: performance.now(), dur: reduced ? 1 : 1500 };
  }
  navLinks.forEach(a => a.addEventListener('click', e => { e.preventDefault(); goTo(a.dataset.route); }));
  const routeFromHash = () => { const id = location.hash.replace(/^#\/?/, ''); return scenes[id] ? id : 'home'; };
  addEventListener('hashchange', () => { const id = routeFromHash(); if (id !== page) goTo(id); });

  /* ---------- 主循环 ---------- */
  const mark = $('.mark'), ring = $('.ring--back'), sat = $('.satellite');
  let tx = 0, ty = 0, px = 0, py = 0;
  /* 首页字标：拖动旋转，松手带一点惯性，停手几秒后慢慢回正；双击立即回正 */
  const unit = $('.unit-type');
  let rotX = 0, rotY = 0, velX = 0, velY = 0, drag = null, lastDrag = 0;
  let lastRx = '', lastRy = '';
  unit.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; unit.setPointerCapture(e.pointerId); unit.classList.add('is-drag'); velX = velY = 0; e.preventDefault(); });
  unit.addEventListener('pointermove', e => {
    if (!drag) return;
    velY = (e.clientX - drag.x) * .2; velX = -(e.clientY - drag.y) * .2;
    rotY = clamp(rotY + velY, -34, 34); rotX = clamp(rotX + velX, -18, 18);
    drag = { x: e.clientX, y: e.clientY }; lastDrag = performance.now();
  });
  const endDrag = () => { if (!drag) return; drag = null; unit.classList.remove('is-drag'); lastDrag = performance.now(); };
  unit.addEventListener('pointerup', endDrag); unit.addEventListener('pointercancel', endDrag);
  unit.addEventListener('dblclick', () => { lastDrag = 0; velX = velY = 0; });
  addEventListener('pointermove', e => { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

  function tick(now) {
    if (tween) {
      let t = clamp((now - tween.t0) / tween.dur, 0, 1);
      const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      render({ from: tween.from, to: tween.to, t: e, scroll: tween.from === 'works' ? tween.scroll : null });
      if (t >= 1) {
        cur = target = rest[tween.to];
        tween = null;
        render(stateAt(cur));
      }
    } else if (dirty || Math.abs(target - cur) > .05) {
      cur += (target - cur) * (reduced ? 1 : .1);
      if (Math.abs(target - cur) < .3) cur = target;
      dirty = false;
      render(stateAt(cur));
    }

    if (!reduced) {
      px += (tx - px) * .05; py += (ty - py) * .05;
      root.style.setProperty('--px', px.toFixed(4)); root.style.setProperty('--py', py.toFixed(4));
    }
    if (scenes.home.classList.contains('is-on')) {
      if (!drag) {
        rotY = clamp(rotY + velY, -34, 34); rotX = clamp(rotX + velX, -18, 18); velX *= .93; velY *= .93;
        if (now - lastDrag > 2600) { rotX *= .965; rotY *= .965; }
      }
      const tiltY = reduced ? 0 : px * 9, tiltX = reduced ? 0 : -py * 6;        // 不拖动时也随鼠标轻微倾斜
      const nx = (rotX + tiltX).toFixed(1), ny = (rotY + tiltY).toFixed(1);
      if (nx !== lastRx || ny !== lastRy) { mark.style.setProperty('--rx', lastRx = nx); mark.style.setProperty('--ry', lastRy = ny); }   // 没变化就不重绘
    }
    /* 首页：小卫星沿轨道匀速绕行，上半圈在字后面，下半圈在字前面 */
    if (scenes.home.classList.contains('is-on')) {
      const th = reduced ? 2.4 : now / 1000 * (Math.PI * 2 / 48) + 2.4;
      const rx = ring.offsetWidth * .498, ry = ring.offsetHeight * .492;
      const tilt = parseFloat(getComputedStyle(ring).rotate) * Math.PI / 180 || 0;
      const lx = rx * Math.cos(th), ly = ry * Math.sin(th);
      const x = lx * Math.cos(tilt) - ly * Math.sin(tilt), y = lx * Math.sin(tilt) + ly * Math.cos(tilt);
      sat.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; // 月球始终在字后面
    }
    requestAnimationFrame(tick);
  }

  /* ---------- 作品：出现动画与浮层 ---------- */
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
  }), { root: scenes.works, threshold: .1 });
  $$('.reveal').forEach(el => io.observe(el));

  function closeLightbox() { lightbox.classList.remove('is-open'); lightbox.setAttribute('aria-hidden', 'true'); }
  $$('.card').forEach(card => card.addEventListener('click', e => {
    e.preventDefault();
    $('img', lightbox).src = card.dataset.img;
    $('.work-text b', lightbox).textContent = card.dataset.no;
    $('h3', lightbox).textContent = card.dataset.title; decon($('h3', lightbox), $('span', card).dataset.dc);
    $('.work-text > i', lightbox).textContent = card.dataset.meta;
    $('.work-note', lightbox).innerHTML = $('template', card).innerHTML;
    lightbox.classList.add('is-open'); lightbox.setAttribute('aria-hidden', 'false');
  }));
  lightbox.addEventListener('click', e => { if (!e.target.closest('.work')) closeLightbox(); });

  /* 解构字：每个字按固定种子打碎成几块，每块各自错位、旋转、换色或变成色面 */
  const X = (v, o) => v === 0 ? -o : v === 100 ? 100 + o : v;                       // 边缘外扩，免得切掉字的出头
  const poly = (pts, o) => 'polygon(' + pts.map(([x, y]) => X(x, o) + '% ' + (o < 10 ? (16 + y * .7).toFixed(1) : X(y, o)) + '%').join(',') + ')';   // 色面只盖住字身那一段高度
  const PARTS = {
    hi: [
      [[[0,0],[60,0],[35,55],[0,70]], [[60,0],[100,0],[100,60],[35,55]], [[0,70],[35,55],[100,60],[100,100],[0,100]]],
      [[[0,0],[50,0],[45,50],[0,42]], [[50,0],[100,0],[100,58],[45,50]], [[45,50],[100,58],[100,100],[40,100]], [[0,42],[45,50],[40,100],[0,100]]],
      [[[0,0],[100,0],[100,28],[0,38]], [[0,38],[100,28],[100,62],[0,70]], [[0,70],[100,62],[100,100],[0,100]]],
      [[[0,0],[38,0],[28,100],[0,100]], [[38,0],[72,0],[62,100],[28,100]], [[72,0],[100,0],[100,100],[62,100]]],
    ],
    lo: [
      [[[0,0],[100,0],[100,44],[0,58]], [[0,58],[100,44],[100,100],[0,100]]],
      [[[0,0],[58,0],[40,100],[0,100]], [[58,0],[100,0],[100,100],[40,100]]],
      [[[0,0],[100,0],[100,60],[0,40]], [[0,40],[100,60],[100,100],[0,100]]],
    ],
  };
  const LEVEL = { hi: { off: .075, rot: 4.5, size: .22, tilt: 6, alt: .42 }, lo: { off: .04, rot: 2.5, size: .1, tilt: 3, alt: .3 } };
  function rng(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }
  function decon(el, level) {
    const L = LEVEL[level] ? level : 'lo', K = LEVEL[L], text = el.textContent;
    let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    const R = rng(h), sym = v => (R() * 2 - 1) * v;
    const R2 = rng(h ^ 0x9e3779b9), s2 = v => (R2() * 2 - 1) * v;          // 第二组随机数只管深度和漂浮，不影响已定的碎裂形状
    el.setAttribute('aria-label', text);
    const walk = node => [...node.childNodes].forEach(c => {
      if (c.nodeType === 1) return walk(c);
      if (c.nodeType !== 3) return;
      const frag = document.createDocumentFragment();
      [...c.textContent].forEach(ch => {
        if (/[\s，。,.·\-\/]/.test(ch)) return frag.append(ch);
        const cjk = ch.codePointAt(0) > 0x2E7F, box = document.createElement('x-c');
        box.className = 'dc'; box.setAttribute('aria-hidden', 'true');
        if (!cjk) { const f = R(); if (f < .28) box.classList.add('f-it'); else if (f < .4) box.classList.add('f-sans'); }
        box.style.cssText = `--r:${sym(K.tilt).toFixed(1)}deg;--y:${sym(.07).toFixed(3)}em;--s:${(1 + sym(K.size)).toFixed(3)};--m:${(R() * .03).toFixed(3)}em`;
        const base = document.createElement('x-s'); base.className = 'base'; base.textContent = ch; box.append(base);
        const set = PARTS[L][Math.floor(R() * PARTS[L].length)];
        set.forEach(pts => {
          const s = document.createElement('x-s'), k = R(); s.textContent = ch;
          if (k < K.alt) s.className = ['p-red', 'p-cream', 'p-navy', 't-out', 't-out', 't-red'][Math.floor(R() * 6)];
          s.style.cssText = `--c:${poly(pts, s.className.startsWith('p-') ? 7 : 22)};--dx:${sym(K.off).toFixed(3)}em;--dy:${sym(K.off).toFixed(3)}em;--dr:${sym(K.rot).toFixed(1)}deg`;
          const plane = s.className.startsWith('p-');
          s.style.cssText += `;--z:${(plane ? -30 - R2() * 110 : s2(95)).toFixed(0)}px;--ax:${s2(.03).toFixed(3)}em;--ay:${s2(.035).toFixed(3)}em;--ar:${s2(1.6).toFixed(1)}deg;--t:${(7 + R2() * 7).toFixed(1)}s;--dl:${(-R2() * 10).toFixed(1)}s`;
          box.append(s);
        });
        frag.append(box);
      });
      c.replaceWith(frag);
    });
    walk(el);
  }
  $$('[data-dc]').forEach(el => decon(el, el.dataset.dc));


  /* ---------- 启动 ---------- */
  layout();
  cur = target = rest[routeFromHash()];
  addEventListener('resize', () => {
    const s = stateAt(cur), keep = s.to ? null : page;
    layout();
    if (keep && keep !== 'works') cur = target = rest[keep];
    cur = clamp(cur, lo, hi); target = clamp(target, lo, hi); dirty = true;
  });
  addEventListener('load', () => { layout(); dirty = true; });
  requestAnimationFrame(tick);
  const bg = new Image();
  bg.onload = bg.onerror = () => document.body.classList.add('is-ready');
  bg.src = 'assets/bg-dusk.webp';
  setTimeout(() => document.body.classList.add('is-ready'), 1500);
})();

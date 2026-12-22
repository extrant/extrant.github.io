import { Vector3 as V, Quaternion as Q, SpotLight, PointLight, DirectionalLight, AmbientLight, Group } from 'three';
import { Stage } from './stage.js';
import { Pose, REST, NODES, UNIT, node, point, drag, mirror, solveLimb, standing } from './pose.js';
import { RIGS, ball, direction } from './lights.js';

const AXIS = ['#ff5a5a', '#5fe07a', '#6f9bff'], KIND = { pelvis: '#f2f2f2', aim: '#f2f2f2', limb: '#40ccff', pole: '#99e666' }, SIDE = '#bf99ff', PICK = '#ff991a';
const JOINTS = [['j_kao', '头', 'Head'], ['j_kubi', '颈', 'Neck'], ['j_sebo_c', '胸', 'Chest'], ['j_sebo_a', '腰', 'Waist'],
  ...[['l', '左', 'Left '], ['r', '右', 'Right ']].flatMap(([s, z, e]) => [['ude_a', '上臂', 'upper arm'], ['ude_b', '前臂', 'forearm'], ['te', '手', 'hand'], ['asi_a', '大腿', 'thigh'], ['asi_c', '小腿', 'shin'], ['asi_d', '脚', 'foot']].map(([b, n, m]) => [`j_${b}_${s}`, z + n, e + m]))];
const LINKS = [['j_kosi', 'j_sebo_a'], ['j_sebo_a', 'j_sebo_c'], ['j_sebo_c', 'j_kubi'], ['j_kubi', 'j_kao'], ...['l', 'r'].flatMap((s) => [['j_kubi', 'j_ude_a_' + s], ['j_ude_a_' + s, 'j_ude_b_' + s], ['j_ude_b_' + s, 'j_te_' + s], ['j_kosi', 'j_asi_a_' + s], ['j_asi_a_' + s, 'j_asi_c_' + s], ['j_asi_c_' + s, 'j_asi_d_' + s]])];
const deg = (r) => (r * 180) / Math.PI, rad = (d) => (d * Math.PI) / 180, near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const store = { get: () => { try { return JSON.parse(localStorage.getItem('pg-practice') || '{}'); } catch { return {}; } }, set: (v) => { try { localStorage.setItem('pg-practice', JSON.stringify(v)); } catch {} } };

export function mount(root, { stations, lang, base }) {
  const L = (zh, en) => (lang === 'en' ? en : zh), touch = matchMedia('(pointer: coarse)').matches;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  root.textContent = '';
  const tabs = el('div', 'pg-tabs'), body = el('div', 'pg-body'), left = el('div', 'pg-left'), view = el('div', 'pg-view'), bar = el('div', 'pg-bar'), say = el('p', 'pg-say'), side = el('div', 'pg-side');
  say.setAttribute('aria-live', 'polite'); view.tabIndex = 0; view.setAttribute('role', 'application');
  tabs.setAttribute('role', 'tablist'); left.append(view, bar, say); body.append(left, side); if (stations.length > 1) root.append(tabs); root.append(body);
  const stage = new Stage(view), cv = stage.over;
  let S, task = 0, mark = null;   // S：现在的练习；mark：这一步开始时的样子

  // ---- 步骤清单 ----
  const saved = store.get();
  function list() {
    const box = el('div', 'pg-tasks'), done = task >= S.tasks.length;
    box.append(el('p', 'pg-count', done ? L('做完了', 'All done') : L(`第 ${task + 1} 步，共 ${S.tasks.length} 步`, `Step ${task + 1} of ${S.tasks.length}`)));
    const ol = el('ol');
    S.tasks.forEach((t, i) => { const li = el('li', i < task ? 'is-done' : i === task ? 'is-now' : ''); li.append(el('strong', '', t.t)); if (i === task) { li.append(el('p', '', t.h)); li.setAttribute('aria-current', 'step'); } ol.append(li); });
    box.append(ol);
    if (done) { box.append(el('p', '', S.after)); }
    const row = el('div', 'pg-row');
    if (done && stations.length > 1) { const next = stations[(stations.indexOf(S.id) + 1) % stations.length]; row.append(button(L('下一个练习', 'Next exercise'), () => open(next), 'is-main')); }
    else if (!done) row.append(button(L('跳过这步', 'Skip this step'), () => { advance(); }));
    row.append(button(L('重新开始', 'Start over'), () => open(S.id)));
    box.append(row); S.box?.replaceWith(box); S.box = box;
    return box;
  }
  function advance() { task++; mark = S.mark?.() ?? null; if (task >= S.tasks.length) { saved[S.id] = 1; store.set(saved); heads(); } list(); stage.dirty(); }
  function check(ev) { const t = S.tasks[task]; if (t && t.ok(ev ?? {}, mark)) { say.textContent = L('完成：', 'Done: ') + t.t; advance(); } }
  function heads() {
    tabs.textContent = '';
    for (const k of stations) { const b = button(NAMES_OF[k] + (saved[k] ? ' ✓' : ''), () => open(k), k === S?.id ? 'is-on' : ''); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === S?.id)); tabs.append(b); }
  }
  const NAMES_OF = { joint: L('调关节', 'Joints'), edit: L('拖点摆姿势', 'Drag points'), light: L('打光', 'Lighting') };

  // ---- 三个练习共用的镜头操作 ----
  let hold = null, focused = false;
  const at = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.onpointerdown = (e) => {
    view.focus({ preventScroll: true }); focused = true; const p = at(e);
    if (e.button === 0 && S.down?.(p, e)) { cv.setPointerCapture(e.pointerId); e.preventDefault(); return; }
    hold = { p, from: p, pan: e.button !== 0, moved: false }; cv.setPointerCapture(e.pointerId); e.preventDefault();
  };
  cv.onpointermove = (e) => {
    const p = at(e);
    if (hold) {
      const dx = p.x - hold.p.x, dy = p.y - hold.p.y, v = stage.view; hold.p = p;
      if (near(p, hold.from) > 4) hold.moved = true;
      if (!hold.moved) return;
      if (hold.pan) { const k = (v.dist * Math.tan(rad(16)) * 2) / stage.h, r = new V(1, 0, 0).applyQuaternion(stage.cam.quaternion), u = new V(0, 1, 0).applyQuaternion(stage.cam.quaternion); v.at.addScaledVector(r, -dx * k).addScaledVector(u, dy * k); }
      else { v.yaw -= dx * 0.009; v.pitch = Math.max(-1.2, Math.min(1.35, v.pitch + dy * 0.009)); }
      stage.dirty(); check({ look: true });
    } else S.move?.(p, e);
  };
  const up = (e) => { const p = at(e); if (hold) { const h = hold; hold = null; if (!h.moved && !h.pan) S.click?.(p, e); } else S.up?.(p, e); };
  cv.onpointerup = up; cv.onpointercancel = up; cv.oncontextmenu = (e) => e.preventDefault();
  cv.ondblclick = (e) => { if (!S.hit?.(at(e))) { S.home(); stage.dirty(); } };
  view.addEventListener('wheel', (e) => { if (!focused) return; e.preventDefault(); stage.view.dist = Math.max(S.zoom[0], Math.min(S.zoom[1], stage.view.dist * Math.exp(e.deltaY * 0.001))); stage.dirty(); }, { passive: false });
  view.addEventListener('blur', () => { focused = false; }); view.addEventListener('keydown', (e) => S.key?.(e));
  const cursor = (c) => { cv.style.cursor = c; };
  const facing = () => Math.abs(deg(Math.atan2(Math.sin(stage.view.yaw), Math.cos(stage.view.yaw))));

  const dot = (g, p, r, color, ring) => { g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.stroke(); if (ring) { g.beginPath(); g.arc(p.x, p.y, r + 4, 0, 7); g.lineWidth = 2.5; g.strokeStyle = PICK; g.stroke(); } };
  const text = (g, s, x, y, color = '#fff') => { g.font = '600 13px system-ui, sans-serif'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(8,10,16,.85)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); };
  const line = (g, a, b, color, w = 2, dash = []) => { g.beginPath(); g.setLineDash(dash); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineWidth = w; g.strokeStyle = color; g.stroke(); g.setLineDash([]); };
  const front = (g) => { const a = stage.to2(new V(0, 0, 0)), b = stage.to2(new V(0, 0, 0.75)); line(g, a, b, 'rgba(255,255,255,.35)', 2); text(g, L('前', 'Front'), b.x + 5, b.y + 4, 'rgba(255,255,255,.75)'); };

  // ================= 练习一：调关节（3D 页） =================
  function joint() {
    const start = Pose.of('open'); let off = {}, sel = null, ring = null, hover = null, undo = [];
    const DOWN = new V(-0.3, -0.95, 0.05).normalize();
    const build = () => { const p = start.clone(); for (const [b] of [...JOINTS].sort((x, y) => p.pos(y[0]).y - p.pos(x[0]).y)) if (off[b]) for (let a = 0; a < 3; a++) if (off[b][a]) p.turn(b, p.pos(b), new Q().setFromAxisAngle(UNIT[a], rad(off[b][a]))); stage.pose = p; stage.dirty(); };
    const R = touch ? 74 : 64;
    const rings = () => { const c = stage.pose.pos(sel), cc = stage.to2(c), s = R / Math.max(1e-6, near(stage.to2(c.clone().add(new V(1, 0, 0).applyQuaternion(stage.cam.quaternion).multiplyScalar(0.1))), cc) / 0.1), cam = stage.toCam(c);
      return UNIT.map((n, a) => { const u = UNIT[(a + 1) % 3], w = UNIT[(a + 2) % 3], pts = []; for (let i = 0; i <= 72; i++) { const t = (i / 72) * Math.PI * 2, o = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)); pts.push({ ...stage.to2(c.clone().addScaledVector(o, s)), f: o.dot(cam) > -0.12 }); } return pts; }); };
    const hitRing = (p) => { if (!sel) return null; let best = null; rings().forEach((pts, a) => pts.forEach((q, i) => { if (!i || !q.f) return; const d = near(p, q); if (d < (touch ? 20 : 9) && (!best || d < best.d)) best = { a, d, tx: (q.x - pts[i - 1].x) / (Math.PI / 36), ty: (q.y - pts[i - 1].y) / (Math.PI / 36) }; })); return best; };
    const hitJoint = (p) => { let b = null; for (const [n] of JOINTS) { const d = near(p, stage.to2(stage.pose.pos(n))); if (d < (touch ? 22 : 12) && (!b || d < b.d)) b = { n, d }; } return b?.n; };
    const pick = (n) => { sel = n; ui(); stage.dirty(); check({ pick: n }); };
    const panel = el('div', 'pg-panel');
    const push = () => { undo.push(JSON.stringify(off)); if (undo.length > 60) undo.shift(); };
    function ui() {
      panel.textContent = ''; const s = el('select'); s.setAttribute('aria-label', L('选关节', 'Joint')); s.append(new Option(L('点一个关节，或在这里选', 'Click a joint, or pick one here'), '')); for (const [n, z, e] of JOINTS) s.append(new Option(L(z, e), n)); s.value = sel ?? ''; s.onchange = () => pick(s.value || null); panel.append(s);
      if (sel) [L('绕左右轴', 'Side axis'), L('绕竖直轴', 'Vertical axis'), L('绕前后轴', 'Front axis')].forEach((n, a) => { const l = el('label', 'pg-slide'), i = el('input'), o = el('output', '', Math.round(off[sel]?.[a] ?? 0) + '°'); i.type = 'range'; i.min = -180; i.max = 180; i.value = off[sel]?.[a] ?? 0; i.style.accentColor = AXIS[a]; i.onpointerdown = push; i.oninput = () => { (off[sel] ??= [0, 0, 0])[a] = +i.value; o.textContent = i.value + '°'; build(); }; i.onchange = () => check({}); l.append(el('span', '', n), i, o); panel.append(l); });
      bar.textContent = ''; bar.append(button(L('还原这个关节', 'Reset this joint'), () => { if (!sel || !off[sel]) return; push(); delete off[sel]; build(); ui(); check({ reset: sel }); }), button(L('撤销', 'Undo'), () => { if (undo.length) { off = JSON.parse(undo.pop()); build(); ui(); } }), button(L('正面', 'Front'), () => { S.home(); stage.dirty(); }), button(L('侧面', 'Side'), () => { stage.view.yaw = Math.PI / 2; stage.view.pitch = 0.05; stage.dirty(); check({ look: true }); }));
    }
    return {
      zoom: [1, 6], box: null, panel,
      home() { stage.view = { yaw: 0, pitch: 0.06, dist: 3.7, at: new V(0, 0.86, 0) }; },
      begin() { build(); ui(); },
      tasks: [
        { t: L('转到侧面看', 'Look from the side'), h: L('在空白处按住拖动。照片看不出前后，从侧面看最清楚。', 'Drag on empty space. A photo hides depth; the side view shows it.'), ok: () => Math.abs(facing() - 90) < 28 },
        { t: L('选中右上臂', 'Select the right upper arm'), h: L('转回正面，点右肩上的点。这是角色的右边，在画面左侧。', "Turn back to the front and click the dot on the right shoulder. That is the character's right, so it is on the left of the picture."), ok: () => sel === 'j_ude_a_r' },
        { t: L('把右臂放下来', 'Lower the right arm'), h: L('从正面看，拖蓝色的环，对上绿色虚线。', 'From the front, drag the blue ring until the arm meets the dashed green line.'), ok: (e) => !ring && stage.pose.pos('j_ude_b_r').clone().sub(stage.pose.pos('j_ude_a_r')).normalize().angleTo(DOWN) < rad(17) },
        { t: L('改坏了就还原', 'Undo a bad edit'), h: L('点画面下面的「还原这个关节」，手臂回到识别出来的样子。', 'Click "Reset this joint" below the view. The arm returns to the recognized pose.'), ok: (e) => e.reset === 'j_ude_a_r' },
      ],
      after: L('在插件里，调好后还要点左上角的「保存修正」，下次打开这张图才会自动恢复。', 'In the plugin, click "Save correction" at the top left afterwards, so the image remembers it.'),
      hit: (p) => hitRing(p) || hitJoint(p),
      down(p) { const h = hitRing(p); if (!h) return false; push(); ring = { ...h, p }; return true; },
      move(p) {
        if (ring) { const d = ((p.x - ring.p.x) * ring.tx + (p.y - ring.p.y) * ring.ty) / Math.max(400, ring.tx ** 2 + ring.ty ** 2); ring.p = p; const o = (off[sel] ??= [0, 0, 0]); o[ring.a] = Math.max(-180, Math.min(180, o[ring.a] + deg(d))); build(); say.textContent = L(['绕左右轴', '绕竖直轴', '绕前后轴'][ring.a], ['Side axis', 'Vertical axis', 'Front axis'][ring.a]) + ' ' + Math.round(o[ring.a]) + '°'; return; }
        const h = hitRing(p); hover = h?.a ?? null; cursor(h || hitJoint(p) ? 'pointer' : 'grab'); stage.dirty();
      },
      up() { if (ring) { ring = null; ui(); check({}); stage.dirty(); } },
      click(p) { const n = hitJoint(p); if (n) pick(n); },
      draw(g) {
        front(g); const p = stage.pose;
        for (const [a, b] of LINKS) line(g, stage.to2(p.pos(a)), stage.to2(p.pos(b)), a.endsWith('_l') || b.endsWith('_l') ? '#ff9a2e' : a.endsWith('_r') || b.endsWith('_r') ? '#5aa9ff' : '#fff', 2);
        for (const [n] of JOINTS) dot(g, stage.to2(p.pos(n)), 4.5, '#fff', n === sel);
        if (task === 2) { const a = p.pos('j_ude_a_r'), len = a.distanceTo(p.pos('j_ude_b_r')); line(g, stage.to2(a), stage.to2(a.clone().addScaledVector(DOWN, len * 1.9)), '#5fe07a', 3, [7, 6]); }
        if (task === 1 && facing() < 60) { const q = stage.to2(p.pos('j_ude_a_r')); g.beginPath(); g.arc(q.x, q.y, 15, 0, 7); g.setLineDash([4, 4]); g.strokeStyle = '#5fe07a'; g.lineWidth = 2.5; g.stroke(); g.setLineDash([]); }
        if (sel) rings().forEach((pts, a) => { for (const f of [false, true]) { g.beginPath(); pts.forEach((q, i) => { if (i && q.f === f) { g.moveTo(pts[i - 1].x, pts[i - 1].y); g.lineTo(q.x, q.y); } }); g.globalAlpha = f ? 1 : 0.25; g.strokeStyle = AXIS[a]; g.lineWidth = (ring?.a ?? hover) === a ? 5 : 3; g.stroke(); g.globalAlpha = 1; } });
      },
    };
  }

  // ================= 练习二：拖点摆姿势（编辑器） =================
  function edit() {
    let pose = standing(), sel = null, op = null, over = null, undo = [], redo = [], pins = {};
    const pin = (n) => { pins[n.id] = { p: pose.pos(n.bone).clone(), q: pose.rot(n.bone).clone() }; };
    pin(node('foot_l')); pin(node('foot_r'));
    const snap = () => ({ pose: pose.clone(), pins: { ...pins } }), load = (s) => { pose = s.pose.clone(); pins = { ...s.pins }; stage.pose = pose; stage.dirty(); };
    const show = () => { stage.pose = pose; stage.dirty(); };
    const settle = (skip) => { for (const [k, v] of Object.entries(pins)) if (k !== skip) solveLimb(pose, node(k).limb, v.p, v.q); };
    const hit = (p) => { let b = null; for (const n of NODES) { const d = near(p, stage.to2(point(pose, n))); if (d < (touch ? 22 : 13) && (!b || d < b.d - 2)) b = { n, d }; } return b?.n ?? null; };
    const vec = () => (op.local ? UNIT[op.axis].clone().applyQuaternion(op.start.pose.rot(op.n.rotate[0][0])) : UNIT[op.axis].clone());
    const typed = () => (op.num && !isNaN(parseFloat(op.num)) ? parseFloat(op.num) : null);
    function run(p, slow) {
      if (p) { const k = slow ? 0.1 : 1; op.m ??= { ...p }; op.at ??= { ...p }; op.ref ??= { ...p }; op.at.x += (p.x - op.m.x) * k; op.at.y += (p.y - op.m.y) * k; op.m = { ...p }; }
      const n = op.n; pose = op.start.pose.clone(); const o = point(pose, n), m = op.at, r = op.ref; op.o = o;
      if (op.kind !== 'R') {
        let d = new V();
        if (typed() != null) d = (op.axis == null ? UNIT[0].clone() : vec()).multiplyScalar(typed() / 100);
        else if (m && op.axis != null) { const a = vec(), s0 = stage.to2(o), s1 = stage.to2(o.clone().addScaledVector(a, 0.1)), sx = s1.x - s0.x, sy = s1.y - s0.y; d = a.multiplyScalar((((m.x - r.x) * sx + (m.y - r.y) * sy) / Math.max(25, sx * sx + sy * sy)) * 0.1); }
        else if (m) d = stage.onPlane(m.x, m.y, o).sub(stage.onPlane(r.x, r.y, o));
        if (n.kind === 'pelvis') d.clampLength(0, 0.9);
        drag(pose, n, o.clone().add(d)); op.value = d.length() * 100;
      } else {
        const axis = op.axis == null ? stage.toCam(o) : vec(), c = stage.to2(n.tip ? pose.pos(n.bone) : pose.pos(n.rotate[0][0])); op.c = c; let a = typed();
        if (a == null) { if (m) { const t = Math.atan2(-(m.y - c.y), m.x - c.x), t0 = op.t ?? Math.atan2(-(r.y - c.y), r.x - c.x); let s = t - t0; s = Math.atan2(Math.sin(s), Math.cos(s)); op.sum = (op.sum ?? 0) + s; op.t = t; } a = deg(op.sum ?? 0) * (axis.dot(stage.toCam(o)) < 0 ? -1 : 1); }
        op.value = a; for (const [b, w] of n.rotate) pose.turn(b, pose.pos(b), new Q().setFromAxisAngle(axis, rad(a * w)));
      }
      settle(op.n.id); show(); tell();
    }
    function tell() {
      if (!op) return; const ax = op.axis == null ? '' : ' · ' + 'XYZ'[op.axis] + (op.local ? L(' 骨骼自身', ' bone axis') : L(' 全局', ' global'));
      say.textContent = L(op.n.zh, op.n.en) + '  ' + (op.kind === 'R' ? L('旋转 ', 'rotate ') + Math.round(op.value ?? 0) + '°' : L('移动 ', 'move ') + (op.value ?? 0).toFixed(1) + ' cm') + ax;
    }
    const begin = (kind, n) => { op = { kind, n, start: snap(), axis: null, local: false, num: '' }; ui(); };
    function commit() {
      if (!op) return; const o = op; undo.push(o.start); if (undo.length > 80) undo.shift(); redo = []; op = null;
      if (pins[o.n.id]) pin(o.n); ui(); stage.dirty(); check({ op: o.kind, n: o.n, axis: o.axis, angle: o.value, num: o.num });
    }
    const cancel = () => { if (!op) return; load(op.start); op = null; say.textContent = L('取消了这一下', 'Cancelled'); ui(); };
    const axis = (a) => { if (!op || op.kind === 'drag') return; if (op.axis !== a) { op.axis = a; op.local = false; } else if (!op.local) op.local = true; else { op.axis = null; op.local = false; } run(); ui(); };
    const togglePin = () => { if (sel?.kind !== 'limb') return; undo.push(snap()); if (pins[sel.id]) delete pins[sel.id]; else pin(sel); say.textContent = L(sel.zh, sel.en) + (pins[sel.id] ? L(' 钉住了', ' pinned') : L(' 松开了', ' unpinned')); ui(); stage.dirty(); check({ pin: sel }); };
    const flip = () => { if (!sel?.side) { say.textContent = L('镜像要先选胳膊或腿上的点', 'Select a point on an arm or leg first'); return; } undo.push(snap()); redo = []; const o = sel.id.slice(0, -1) + (sel.side === 'l' ? 'r' : 'l'); mirror(pose, sel); for (const k of [o, (sel.bone.startsWith('j_asi') ? 'foot_' : 'hand_') + (sel.side === 'l' ? 'r' : 'l')]) if (pins[k]) pin(node(k)); show(); ui(); check({ mirror: sel }); };
    const back = (from, to) => { if (op) cancel(); if (!from.length) return; to.push(snap()); load(from.pop()); ui(); };
    const btn = (t, k, fn, on, off) => { const b = button('', fn, on ? 'is-on' : ''); b.append(t); if (k) b.append(el('kbd', '', k)); b.disabled = !!off; return b; };
    function ui() {
      bar.textContent = '';
      if (op && op.kind !== 'drag') {
        const i = el('input', 'pg-num'); i.inputMode = 'decimal'; i.value = op.num; i.placeholder = op.kind === 'R' ? L('度数', 'degrees') : 'cm'; i.setAttribute('aria-label', i.placeholder); i.oninput = () => { op.num = i.value.replace(/[^\d.-]/g, ''); run(); }; i.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); view.focus({ preventScroll: true }); } if (e.key === 'Escape') cancel(); };
        for (const a of [0, 1, 2]) { const b = btn('', 'XYZ'[a], () => axis(a), op.axis === a); b.style.setProperty('--c', AXIS[a]); bar.append(b); }
        bar.append(i, button(L('确定', 'Apply'), commit, 'is-main'), button(L('取消', 'Cancel'), cancel));
      } else bar.append(btn(L('移动', 'Move'), 'G', () => { begin('G', sel); view.focus({ preventScroll: true }); }, 0, !sel), btn(L('旋转', 'Rotate'), 'R', () => { begin('R', sel); view.focus({ preventScroll: true }); }, 0, !sel), btn(L('钉住', 'Pin'), 'P', togglePin, sel && pins[sel.id], sel?.kind !== 'limb'), btn(L('镜像', 'Mirror'), 'M', flip, 0, !sel?.side), btn(L('撤销', 'Undo'), '', () => back(undo, redo), 0, !undo.length), btn(L('重做', 'Redo'), '', () => back(redo, undo), 0, !redo.length));
      if (panel.firstChild) panel.firstChild.value = sel?.id ?? '';
    }
    const pick = (n) => { sel = n; ui(); stage.dirty(); if (n) say.textContent = L('选中：', 'Selected: ') + L(n.zh, n.en); check({ pick: n }); };
    const panel = el('div', 'pg-panel'), s = el('select'); s.setAttribute('aria-label', L('选控制点', 'Control point')); s.append(new Option(L('点一个圆点，或在这里选', 'Click a dot, or pick one here'), '')); for (const n of NODES) s.append(new Option(L(n.zh, n.en), n.id)); s.onchange = () => pick(node(s.value) ?? null); panel.append(s);
    const key = el('ul', 'pg-key'); for (const [c, z, e] of [[KIND.limb, '手脚：整条跟着走', 'Hands, feet: the limb follows'], [KIND.pole, '肘膝：调弯的朝向', 'Elbows, knees: bend direction'], ['#f2f2f2', '骨盆到头：转向鼠标', 'Pelvis to head: turn to the mouse'], [SIDE, '肩和脚尖', 'Shoulders and toes']]) { const li = el('li', '', L(z, e)); li.style.setProperty('--c', c); key.append(li); } panel.append(key);
    const GOAL = new V(-0.22, 1.66, 0.12), bend = () => { const a = pose.pos('j_ude_a_r'), u = pose.pos('j_te_r').clone().sub(a); return pose.pos('j_ude_b_r').clone().sub(a).projectOnPlane(u.normalize()).normalize(); };
    return {
      zoom: [1, 6], panel, box: null, mark: () => ({ y: pose.pos('j_kosi').y, bend: bend() }),
      home() { stage.view = { yaw: 0.35, pitch: 0.1, dist: 4.1, at: new V(0, 0.98, 0) }; },
      begin() { show(); ui(); },
      tasks: [
        { t: L('把右手举到头旁边', 'Raise the right hand beside the head'), h: L('按住右手的蓝点，拖到绿色虚线圈里，整条胳膊会跟着走。角色的右手在画面左侧。', "Hold the blue dot on the right hand and drag it into the dashed green circle. The whole arm follows. The character's right is on the left of the picture."), ok: () => !op && near(stage.to2(pose.pos('j_te_r')), stage.to2(GOAL)) < 26 },
        { t: L('改手肘的朝向', 'Turn the elbow'), h: L('把右肘的绿点往外拉。手不动，只有肘换方向。', 'Pull the green dot on the right elbow outwards. The hand stays; only the elbow swings.'), ok: (e, m) => e.op && e.n.id === 'elbow_r' && deg(bend().angleTo(m.bend)) > 25 },
        { t: L('蹲下去', 'Crouch'), h: L('把骨盆的白点往下拖。双脚默认钉住，膝盖会自己弯。', 'Drag the white pelvis dot down. The feet are pinned, so the knees bend by themselves.'), ok: (e, m) => !op && pose.pos('j_kosi').y < m.y - 0.16 },
        { t: L('让头转 30 度', 'Turn the head by 30 degrees'), h: L('点选头，依次按 R、Y，输入 30，再按回车。没有键盘就用下面的按钮。', 'Select the head, press R, then Y, type 30 and press Enter. Without a keyboard, use the buttons below.'), ok: (e) => e.op === 'R' && e.axis === 1 && ['head', 'neck'].includes(e.n.id) && Math.abs(Math.abs(e.angle) - 30) < 3 },
        { t: L('镜像到另一侧', 'Mirror to the other side'), h: L('选中右手，按 M。左臂会摆成一样的姿势。', 'Select the right hand and press M. The left arm takes the same pose.'), ok: (e) => e.mirror?.id === 'hand_r' },
      ],
      after: L('在插件里，改完点「完成」才会存进这张图。撤销只用按钮，不用 Ctrl+Z，因为 Brio 也用它。', 'In the plugin, click "Done" to store the changes with the image. Undo has buttons only: Brio uses Ctrl+Z too.'),
      hit,
      down(p, e) { if (op) { if (e.pointerType === 'mouse') commit(); else { op.m = null; op.hold = true; } return true; } const n = hit(p); if (!n) return false; if (sel !== n) pick(n); op = { kind: 'drag', n, start: snap(), axis: null, num: '', ref: { ...p }, at: { ...p }, m: { ...p }, from: p }; return true; },
      move(p, e) {
        if (op?.kind === 'drag') { if (!op.go && near(p, op.from) < 3) return; op.go = true; run(p, e.shiftKey); } else if (op) { if (e.pointerType === 'mouse' || op.hold) run(p, e.shiftKey); }
        else { const n = hit(p); if (n !== over) { over = n; stage.dirty(); } cursor(n ? 'pointer' : 'grab'); }
      },
      up() { if (op?.kind === 'drag') { if (op.go) commit(); else op = null; ui(); } else if (op) op.hold = false; },
      click() { if (sel) pick(null); },
      key(e) {
        if (e.target !== view || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); let used = true;
        if (op && op.kind !== 'drag') { if ('xyz'.includes(k) && k.length === 1) axis('xyz'.indexOf(k)); else if (/^[\d.-]$/.test(k)) { op.num += k; run(); ui(); } else if (k === 'backspace') { op.num = op.num.slice(0, -1); run(); ui(); } else if (k === 'enter') commit(); else if (k === 'escape') cancel(); else used = false; }
        else if ((k === 'g' || k === 'r') && sel) begin(k.toUpperCase(), sel); else if (k === 'p') togglePin(); else if (k === 'm') flip(); else if (k === 'escape') { if (op) cancel(); else pick(null); } else used = false;
        if (used) { e.preventDefault(); e.stopPropagation(); }
      },
      draw(g) {
        front(g);
        if (op?.axis != null) { const a = vec(), o = point(op.start.pose, op.n), c = AXIS[op.axis]; line(g, stage.to2(o.clone().addScaledVector(a, -2)), stage.to2(o.clone().addScaledVector(a, 2)), c, 2, op.local ? [8, 6] : []); const t = stage.to2(o.clone().addScaledVector(a, 0.3)); text(g, '+' + 'XYZ'[op.axis] + (op.local ? L(' 骨骼自身', ' bone') : L(' 全局', ' global')), t.x + 8, t.y - 8, c); }
        for (const n of NODES) { const p = stage.to2(point(pose, n)), c = n.kind === 'aim' && n.side ? SIDE : KIND[n.kind]; if (pins[n.id]) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(p.x - 10, p.y - 10, 20, 20); } dot(g, p, n === over ? 8 : 6.5, c, n === sel); }
        if (task === 0) { const p = stage.to2(GOAL); g.beginPath(); g.arc(p.x, p.y, 26, 0, 7); g.setLineDash([6, 5]); g.strokeStyle = '#5fe07a'; g.lineWidth = 3; g.stroke(); g.setLineDash([]); }
        const want = !op && ['hand_r', 'elbow_r', 'pelvis', 'head', 'hand_r'][task]; if (want && sel?.id !== want) { const p = stage.to2(point(pose, node(want))); g.beginPath(); g.arc(p.x, p.y, 17, 0, 7); g.setLineDash([4, 4]); g.strokeStyle = '#5fe07a'; g.lineWidth = 2.5; g.stroke(); g.setLineDash([]); }
        if (over && over !== sel && !op) { const p = stage.to2(point(pose, over)); text(g, L(over.zh, over.en), p.x + 14, p.y - 10); }
        if (op?.kind === 'R' && op.c) { const t0 = op.ref ? Math.atan2(op.ref.y - op.c.y, op.ref.x - op.c.x) : -Math.PI / 2, sg = op.axis == null || vec().dot(stage.toCam(op.o)) >= 0 ? -1 : 1, a = rad(op.value ?? 0) * sg; g.beginPath(); g.moveTo(op.c.x, op.c.y); g.arc(op.c.x, op.c.y, 52, t0, t0 + a, a < 0); g.closePath(); g.fillStyle = 'rgba(255,153,26,.35)'; g.fill(); g.beginPath(); g.arc(op.c.x, op.c.y, 52, 0, 7); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.6)'; g.stroke(); text(g, Math.round(op.value ?? 0) + '°', op.c.x + 58, op.c.y + 4); }
        else if (op && op.o && (op.value ?? 0) > 0.4) { const a = stage.to2(op.o), b = stage.to2(point(pose, op.n)); line(g, a, b, 'rgba(255,255,255,.7)', 1.5, [4, 4]); text(g, op.value.toFixed(1) + ' cm', b.x + 14, b.y + 18); }
      },
    };
  }

  // ================= 练习三：打光 =================
  function light() {
    const FACE = REST.pos('j_kao').clone().add(new V(0, 0.08, 0.05)), RAD = 0.27; let rig, sel = 0, solo = null, move = null, over = null, applied = null;
    const group = new Group(), amb = new AmbientLight(0xffffff, 0.05); let lamps = [];
    const set = (r) => { rig = r.lights.map((l) => ({ ...l, on: true, was: l })); applied = r.id; sel = 0; solo = null; make(); ui(); };
    function make() {
      for (const o of lamps) o.dispose(); group.clear(); group.add(amb);
      lamps = rig.map((l) => { const o = l.kind === 'spot' ? new SpotLight(0xffffff, 1, 0, rad(Math.max(28, l.angle / 2 + 6)), Math.min(1, l.soft / 20), 0) : l.kind === 'flat' ? new DirectionalLight() : new PointLight(0xffffff, 1, 0, 0); if (l.kind === 'spot') { o.castShadow = true; o.shadow.mapSize.set(1024, 1024); o.shadow.camera.near = 0.4; o.shadow.camera.far = 5; o.shadow.bias = -0.0006; o.shadow.normalBias = 0.004; o.shadow.radius = 1 + l.soft / 5; } group.add(o); if (o.target) { o.target.position.copy(FACE); group.add(o.target); } return o; });
      place();
    }
    function place() { rig.forEach((l, i) => { const o = lamps[i]; o.position.set(...direction(l.az, l.el)).multiplyScalar(l.dist).add(FACE); o.color.setRGB(...l.rgb); o.intensity = l.power * 3.1; o.visible = solo == null ? l.on : solo === i; }); stage.dirty(); }
    const spot = (l) => new V(...direction(l.az, l.el)).multiplyScalar(RAD).add(FACE), back = (l) => spot(l).sub(FACE).dot(stage.toCam(FACE)) < 0;
    const hit = (p) => { let b = null; rig.forEach((l, i) => { const d = near(p, stage.to2(spot(l))); if (d < (touch ? 24 : 16) && (b == null || d < b.d)) b = { i, d }; }); return b?.i ?? null; };
    const panel = el('div', 'pg-panel');
    function ui() {
      panel.textContent = ''; const cards = el('div', 'pg-cards');
      for (const r of RIGS) { const b = button('', () => { set(r); say.textContent = L(`已打上「${r.zh}」`, `Applied "${r.en}"`); check({ rig: r.id }); }, r.id === applied ? 'is-on' : ''), c = el('canvas'); c.width = c.height = 60; ball(c, r.lights); b.append(c, el('span', '', L(r.zh, r.en))); cards.append(b); }
      const rows = el('ul', 'pg-lights');
      rig.forEach((l, i) => {
        const li = el('li', i === sel ? 'is-on' : ''), eye = button(l.on ? '●' : '○', () => { l.on = !l.on; place(); ui(); }), name = button(L(l.zh, l.en), () => { sel = i; ui(); stage.dirty(); }, 'pg-name'), one = button(L('独显', 'Solo'), () => { solo = solo === i ? null : i; place(); ui(); check({ solo: solo === i ? i : null }); }, solo === i ? 'is-on' : '');
        eye.style.color = `rgb(${l.rgb.map((c) => Math.round(255 * c ** (1 / 2.2)))})`; eye.setAttribute('aria-label', (l.on ? L('关掉', 'Turn off ') : L('打开', 'Turn on ')) + L(l.zh, l.en)); eye.setAttribute('aria-pressed', String(l.on)); one.setAttribute('aria-pressed', String(solo === i)); li.append(eye, name, one); rows.append(li);
      });
      panel.append(cards, rows); const l = rig[sel];
      const slide = (n, k, min, max, step, f) => { const lab = el('label', 'pg-slide'), i = el('input'), o = el('output', '', f(l[k])); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = l[k]; i.oninput = () => { l[k] = +i.value; o.textContent = f(l[k]); place(); }; i.onchange = () => check({}); lab.append(el('span', '', n), i, o); panel.append(lab); };
      slide(L('亮度', 'Brightness'), 'power', 0, 2, 0.01, (v) => v.toFixed(2)); slide(L('左右', 'Around'), 'az', -180, 180, 1, (v) => Math.round(v) + '°'); slide(L('高低', 'Height'), 'el', -85, 85, 1, (v) => Math.round(v) + '°');
      bar.textContent = ''; bar.append(button(L('整套恢复原样', 'Reset whole setup'), () => set(RIGS.find((r) => r.id === applied))), button(L('正面', 'Front'), () => { S.home(); stage.dirty(); }));
    }
    const fill = () => rig.find((l) => l.zh === '补光');
    return {
      zoom: [0.7, 3], panel, box: null, dark: true, mark: () => ({ fill: fill()?.power }),
      home() { stage.view = { yaw: 0, pitch: 0.02, dist: 1.2, at: FACE.clone().add(new V(0, -0.015, 0)) }; },
      begin() { stage.scene.add(group); stage.pose = standing(); stage.soft.visible = stage.grid.visible = false; set(RIGS[0]); },
      end() { for (const o of lamps) o.dispose(); stage.scene.remove(group); stage.soft.visible = stage.grid.visible = true; },
      tasks: [
        { t: L('套一套方案', 'Apply a setup'), h: L('点「伦勃朗光」，看暗的那边脸颊上的光斑。', 'Click "Rembrandt" and look at the patch of light on the darker cheek.'), ok: (e) => e.rig === 'rembrandt' },
        { t: L('只看主光', 'See the key light alone'), h: L('点主光那一行的「独显」。其他灯先不亮，看清它单独照出的影子。再点一次恢复。', 'Click "Solo" in the key light row. The others go dark, so you can see its shadow. Click again to bring them back.'), ok: (e) => e.solo === 0 },
        { t: L('把主光拖到另一侧', 'Move the key light across'), h: L('按住画面里标着「主光」的点，拖到脸的左边，影子会跟着换边。', 'Hold the dot labelled "Key" and drag it to the left of the face. The shadow changes sides.'), ok: () => !move && rig[0].az < -15 && rig[0].az > -170 },
        { t: L('补一点光', 'Add some fill'), h: L('关掉独显，选中补光，把亮度拉到 0.5 以上。暗的那边会亮起来，明暗对比变小。', 'Turn Solo off, select Fill and raise its brightness above 0.5. The dark side lifts and the contrast drops.'), ok: () => solo == null && (fill()?.power ?? 0) >= 0.5 },
      ],
      after: L('在插件里还能改颜色、光斑形状和投影图案。先套一套接近的方案，再改一两盏，最快。', 'The plugin also has colours, beam shapes and gobos. Start from a close setup and change one or two lights; that is the fastest way.'),
      hit: (p) => hit(p) != null,
      down(p) { const i = hit(p); if (i == null) return false; sel = i; move = { back: back(rig[i]), p }; ui(); stage.dirty(); return true; },
      move(p) {
        if (!move) { const i = hit(p); if (i !== over) { over = i; stage.dirty(); } cursor(i != null ? 'pointer' : 'grab'); return; }
        // 灯在绕着脸的球面上走；拖出边缘时翻到另一面（人前 / 人后）
        const r = stage.ray(p.x, p.y), oc = r.origin.clone().sub(FACE), b = oc.dot(r.direction), c = oc.lengthSq() - RAD * RAD, h = b * b - c;
        let d; if (h > 0) { const s = Math.sqrt(h); d = oc.clone().addScaledVector(r.direction, move.back ? -b + s : -b - s); move.edge = false; } else { d = oc.clone().addScaledVector(r.direction, -b); if (!move.edge) { move.edge = true; move.back = !move.back; } }
        d.normalize(); const l = rig[sel]; l.el = Math.max(-85, Math.min(85, deg(Math.asin(d.y)))); l.az = deg(Math.atan2(d.x, d.z)); place();
        say.textContent = L(l.zh, l.en) + '  ' + L(`左右 ${Math.round(l.az)}°，高低 ${Math.round(l.el)}°，`, `around ${Math.round(l.az)}°, height ${Math.round(l.el)}°, `) + (Math.abs(l.az) > 90 ? L('在人后面', 'behind') : L('在人前面', 'in front'));
      },
      up() { if (move) { move = null; ui(); check({}); } },
      draw(g) {
        const c = stage.to2(FACE); rig.forEach((l, i) => {
          const p = stage.to2(spot(l)), col = `rgb(${l.rgb.map((v) => Math.round(255 * v ** (1 / 2.2)))})`, on = solo == null ? l.on : solo === i, b = back(l); g.globalAlpha = on ? 1 : 0.35; const k = Math.hypot(p.x - c.x, p.y - c.y); if (k > 60) line(g, p, { x: c.x + ((p.x - c.x) * 0.55), y: c.y + ((p.y - c.y) * 0.55) }, 'rgba(255,255,255,.28)', 1, [3, 4]);
          g.beginPath(); g.arc(p.x, p.y, i === over ? 9 : 7.5, 0, 7); if (b) { g.lineWidth = 3; g.strokeStyle = col; g.stroke(); } else { g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke(); }
          if (i === sel) { g.beginPath(); g.arc(p.x, p.y, 13, 0, 7); g.lineWidth = 2; g.strokeStyle = PICK; g.stroke(); } text(g, L(l.zh, l.en), p.x + 16, p.y + 5); g.globalAlpha = 1;
        });
      },
    };
  }

  const MAKE = { joint, edit, light };
  function open(k) {
    S?.end?.(); hold = null; S = MAKE[k](); S.id = k; task = 0; say.textContent = ''; stage.onDraw = (g) => S.draw(g); view.classList.toggle('is-dark', !!S.dark);
    view.setAttribute('aria-label', NAMES_OF[k]); S.home(); S.begin(); mark = S.mark?.() ?? null; side.textContent = ''; side.append(list(), S.panel); heads(); cursor('grab'); stage.dirty();
    root.dataset.station = k;
  }
  open(stations[0]);
  root.playground = { open, get S() { return S; }, stage, get task() { return task; } };
  return root.playground;
}

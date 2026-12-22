// 画面：木偶、网格、镜头。需要时才重画，不一直占显卡
import * as T from 'three';
import { NAMES, REST, id } from './pose.js';

function head() {
  const g = new T.SphereGeometry(1, 112, 84), p = g.attributes.position, G = (v, s) => Math.exp(-(v * v) / (s * s));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = Math.max(0, z) ** 0.5, ax = Math.abs(x), ay = Math.min(0.9999, Math.abs(y));
    // 头顶比球面饱满，往下巴收窄
    const full = Math.min(1.5, (1 - ay ** 2.5) ** 0.4 / Math.max(0.05, Math.sqrt(1 - y * y))), jaw = (y > 0 ? full : 1 + (full - 1) * 0.8) * (y < -0.1 ? 1 - 0.3 * ((-y - 0.1) / 0.9) : 1);
    const t = Math.min(1, Math.max(0, (0.2 - y) / 0.42)), nose = G(x, 0.09 + 0.07 * t) * (y > -0.22 ? t ** 1.3 : Math.max(0, 1 - (-0.22 - y) / 0.07)) * 0.027;
    const d = nose + 0.006 * G(y - 0.27, 0.09) * G(x, 0.55) - 0.014 * G(ax - 0.34, 0.17) * G(y - 0.1, 0.1) + 0.009 * G(ax - 0.46, 0.17) * G(y + 0.12, 0.13)
      + 0.005 * G(x, 0.2) * (G(y + 0.42, 0.045) + G(y + 0.53, 0.045)) - 0.004 * G(x, 0.2) * G(y + 0.475, 0.02) + 0.009 * G(x, 0.22) * G(y + 0.8, 0.14);
    p.setXYZ(i, x * 0.078 * jaw, y * 0.119, z * 0.098 * (y > 0 ? full : 1 + (full - 1) * 0.6) * (z > 0 ? 0.93 : 1.06) + d * f);
  }
  g.computeVertexNormals();
  return g;
}

export class Stage {
  constructor(host) {
    this.host = host;
    this.r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap; this.r.toneMapping = T.NeutralToneMapping;
    this.over = document.createElement('canvas'); this.g = this.over.getContext('2d');
    host.append(this.r.domElement, this.over);
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(32, 1, 0.05, 30);
    this.grid = new T.GridHelper(1.8, 9, 0x4a4e5c, 0x2b2e39); this.scene.add(this.grid);
    this.soft = new T.Group(); this.soft.add(new T.HemisphereLight(0xffffff, 0x3a3f52, 1.5));
    const sun = new T.DirectionalLight(0xffffff, 2.1); sun.position.set(1.2, 2.4, 2.2); this.soft.add(sun); this.scene.add(this.soft);
    this.build(); this.view = { yaw: 0, pitch: 0.06, dist: 3.5, at: new T.Vector3(0, 0.88, 0) };
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(host); this.size();
  }
  build() {
    const skin = new T.MeshStandardMaterial({ color: 0xc9cbd2, roughness: 0.62 }), dark = new T.MeshStandardMaterial({ color: 0x8d919d, roughness: 0.7 });
    this.bones = NAMES.map((_, i) => { const g = new T.Group(); this.scene.add(g); return g; });
    const put = (bone, geo, mat, at, q = new T.Quaternion()) => {
      const i = id(bone), inv = REST.q[i].clone().invert(), m = new T.Mesh(geo, mat);
      m.position.copy(at).sub(REST.p[i]).applyQuaternion(inv); m.quaternion.copy(inv).multiply(q); m.castShadow = m.receiveShadow = true; this.bones[i].add(m); return m;
    };
    const ball = (bone, at, r, mat = dark) => put(bone, new T.SphereGeometry(r, 24, 18), mat, at);
    const egg = (bone, at, s, mat = skin) => { const g = new T.SphereGeometry(1, 36, 26); g.scale(...s); return put(bone, g, mat, at); };
    const tube = (bone, a, b, r1, r2, mat = skin) => {
      const d = b.clone().sub(a), g = new T.CylinderGeometry(r2, r1, d.length(), 24, 1);
      put(bone, g, mat, a.clone().add(b).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
    };
    const P = (n) => REST.pos(n), v = (x, y, z) => new T.Vector3(x, y, z);
    // 躯干：一圈圈截面 [高, 半宽, 半厚, 前后] 放样
    const loft = (bone, rows) => {
      const curve = (k) => (t) => { const x = t * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(x)), f = x - i, at = (j) => rows[Math.max(0, Math.min(rows.length - 1, j))][k], a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
      const c = [0, 1, 2, 3].map(curve), g = new T.CylinderGeometry(1, 1, 1, 48, 28, false).rotateY(Math.PI), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * c[1](t), c[0](t), z * c[2](t) + c[3](t)); }
      g.computeVertexNormals(); put(bone, g, skin, v(0, 0, 0));
    };
    loft('j_kosi', [[0.885, 0.05, 0.05, 0.0], [0.925, 0.125, 0.092, 0.004], [0.985, 0.152, 0.106, 0.004], [1.045, 0.142, 0.1, 0.004], [1.1, 0.112, 0.082, 0.002], [1.12, 0.06, 0.05, 0]]);
    egg('j_sebo_b', v(0, 1.165, 0.002), [0.114, 0.11, 0.084]);
    loft('j_sebo_c', [[1.17, 0.06, 0.05, 0.002], [1.195, 0.112, 0.082, 0.004], [1.27, 0.135, 0.1, 0.006], [1.345, 0.153, 0.105, 0.002], [1.415, 0.148, 0.083, -0.01], [1.45, 0.108, 0.062, -0.016], [1.49, 0.052, 0.05, -0.012]]);
    tube('j_kubi', P('j_kubi').clone().add(v(0, -0.05, 0)), P('j_kao').clone().add(v(0, 0.02, 0.01)), 0.05, 0.044);
    put('j_kao', head(), skin, P('j_kao').clone().add(v(0, 0.075, 0.028)));
    for (const s of 'lr') {
      const n = (b) => P(`j_${b}_${s}`), at = (b) => `j_${b}_${s}`;
      ball(at('ude_a'), n('ude_a'), 0.055, skin); tube(at('ude_a'), n('ude_a'), n('ude_b'), 0.05, 0.037); ball(at('ude_b'), n('ude_b'), 0.039);
      tube(at('ude_b'), n('ude_b'), n('te'), 0.037, 0.026); ball(at('te'), n('te'), 0.027);
      const mid = n('te').clone().lerp(n('naka_a'), 0.62), along = n('naka_a').clone().sub(n('te')).normalize(), wide = n('hito_a').clone().sub(n('ko_a')).normalize();
      const palm = new T.SphereGeometry(1, 24, 18); palm.scale(0.043, 0.053, 0.017);
      const nx = wide.clone().sub(along.clone().multiplyScalar(wide.dot(along))).normalize();
      put(at('te'), palm, skin, mid, new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(nx, along, nx.clone().cross(along))));
      for (const f of ['oya', 'hito', 'naka', 'kusu', 'ko']) {
        const a = n(f + '_a'), b = n(f + '_b'), tip = b.clone().add(b.clone().sub(a).multiplyScalar(f === 'oya' ? 0.45 : 0.8)), r = f === 'oya' ? 0.0115 : 0.0092;
        tube(at(f + '_a'), a, b, r, r); ball(at(f + '_b'), b, r, skin); tube(at(f + '_b'), b, tip, r, r * 0.85); ball(at(f + '_b'), tip, r * 0.85, skin);
      }
      ball(at('asi_a'), n('asi_a'), 0.078, skin); tube(at('asi_a'), n('asi_a'), n('asi_c'), 0.078, 0.05); ball(at('asi_c'), n('asi_c'), 0.052);
      tube(at('asi_c'), n('asi_c'), n('asi_d'), 0.05, 0.033); ball(at('asi_d'), n('asi_d'), 0.036);
      egg(at('asi_d'), v(n('asi_d').x, 0.042, 0.045), [0.041, 0.04, 0.098]); egg(at('asi_e'), v(n('asi_e').x, 0.024, 0.135), [0.042, 0.023, 0.048]);
    }
  }
  size() {
    const w = this.host.clientWidth, h = this.host.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    this.w = w; this.h = h; this.r.setPixelRatio(d); this.r.setSize(w, h); this.over.width = w * d; this.over.height = h * d; this.g.setTransform(d, 0, 0, d, 0, 0);
    this.dirty();
  }
  dirty() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  aim() {
    const { yaw, pitch, dist, at } = this.view, c = Math.cos(pitch), far = dist * Math.max(1, 0.8 / (this.w / this.h));
    this.cam.aspect = this.w / this.h; this.cam.position.set(at.x + Math.sin(yaw) * c * far, at.y + Math.sin(pitch) * far, at.z + Math.cos(yaw) * c * far);
    this.cam.lookAt(at); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
  draw() {
    this.aim();
    if (this.pose) this.bones.forEach((b, i) => { b.position.copy(this.pose.p[i]); b.quaternion.copy(this.pose.q[i]); });
    this.r.render(this.scene, this.cam); this.g.clearRect(0, 0, this.w, this.h); this.onDraw?.(this.g);
  }
  to2(v) { const p = v.clone().project(this.cam); return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h, z: p.z }; }
  toCam(v) { return this.cam.position.clone().sub(v).normalize(); }
  ray(x, y) { const r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.cam); return r.ray; }
  /** 鼠标在「过 v、面向镜头」的平面上的位置 */
  onPlane(x, y, v) { const n = this.cam.getWorldDirection(new T.Vector3()); return this.ray(x, y).intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(n, v), new T.Vector3()) ?? v.clone(); }
}

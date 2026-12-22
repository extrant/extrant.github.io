// 姿势数学：和插件编辑器（Posegraph/Editor/PoseIk.cs、PoseNodes.cs）同样的做法，模型空间，Y 朝上、Z 朝前、X 是角色的左边
import { Vector3 as V, Quaternion as Q } from 'three';
import rig from './rig.json';

export const NAMES = rig.names, PARENT = rig.parents;
export const id = (n) => NAMES.indexOf(n);
const KIDS = NAMES.map((_, i) => PARENT.flatMap((p, k) => (p === i ? [k] : [])));
const under = (i) => [i, ...KIDS[i].flatMap(under)];
const SUB = NAMES.map((_, i) => under(i));
export const UNIT = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)];

export class Pose {
  constructor(rows) { this.p = rows.map((r) => new V(r[0], r[1], r[2])); this.q = rows.map((r) => new Q(r[3], r[4], r[5], r[6]).normalize()); }
  static of(name) { return new Pose(rig[name]); }
  clone() { const c = Object.create(Pose.prototype); c.p = this.p.map((v) => v.clone()); c.q = this.q.map((v) => v.clone()); return c; }
  pos(n) { return this.p[id(n)]; }
  rot(n) { return this.q[id(n)]; }
  turn(n, pivot, q) { pivot = pivot.clone(); for (const i of SUB[id(n)]) { this.p[i].sub(pivot).applyQuaternion(q).add(pivot); this.q[i].premultiply(q).normalize(); } }
  setRot(n, q) { this.turn(n, this.pos(n), q.clone().multiply(this.rot(n).clone().invert())); }
  move(d) { for (const v of this.p) v.add(d); }
}

export const REST = Pose.of('rest');
const LOCAL = NAMES.map((_, i) => (PARENT[i] < 0 ? null : REST.p[i].clone().sub(REST.p[PARENT[i]]).applyQuaternion(REST.q[PARENT[i]].clone().invert())));

export const swing = (a, b) => new Q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
export function twist(axis, a, b) {
  const n = axis.clone().normalize(), pa = a.clone().projectOnPlane(n), pb = b.clone().projectOnPlane(n);
  return new Q().setFromAxisAngle(n, Math.atan2(n.dot(pa.clone().cross(pb)), pa.dot(pb)));
}

/** 两段 IK：末端到 target，肘 / 膝保持原来的弯曲平面，末端朝向不变（或给定）。 */
export function solveLimb(pose, [up, mid, end], target, endRot) {
  const s = pose.pos(up).clone(), e = pose.pos(mid).clone(), w = pose.pos(end).clone(), keep = (endRot ?? pose.rot(end)).clone();
  const a = e.distanceTo(s), b = w.distanceTo(e), min = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(Math.PI / 6));
  const to = target.clone().sub(s);
  if (to.lengthSq() < 1e-8) to.copy(w).sub(s);
  const d = Math.min(Math.max(to.length(), min), a + b - 1e-4), u = to.normalize();
  // 肘往哪边弯：现在偏离「肩→腕」连线的方向；几乎伸直时用中段骨骼的弯曲轴
  const u0 = w.clone().sub(s).normalize(), off = e.clone().sub(s).projectOnPlane(u0);
  if (off.length() < 0.012) off.crossVectors(new V(0, 0, 1).applyQuaternion(pose.rot(mid)), u0);
  off.applyQuaternion(swing(u0, u)).projectOnPlane(u).normalize();
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  const elbow = s.clone().addScaledVector(u, a * cos).addScaledVector(off, a * Math.sqrt(Math.max(0, 1 - cos * cos)));
  pose.turn(up, s, swing(e.clone().sub(s), elbow.clone().sub(s)));
  // 上臂绕自己的方向再拧一下，让肘的弯曲轴跟着新的弯曲平面，前臂才不会歪着弯
  const fold = w.clone().sub(e), n0 = e.clone().sub(s).cross(fold);
  if (n0.length() > 1e-3) pose.turn(up, s, twist(elbow.clone().sub(s), pose.pos(end).clone().sub(pose.pos(mid)), s.clone().addScaledVector(u, d).sub(elbow)));
  pose.turn(mid, pose.pos(mid), swing(pose.pos(end).clone().sub(pose.pos(mid)), s.clone().addScaledVector(u, d).sub(pose.pos(mid))));
  pose.setRot(end, keep);
}
/** 拖肘 / 膝：整条胳膊 / 腿绕「根→末端」连线转，手脚不动。 */
export function swivel(pose, [up, mid, end], target) {
  const s = pose.pos(up).clone(), axis = pose.pos(end).clone().sub(s), keep = pose.rot(end).clone();
  if (axis.lengthSq() < 1e-6) return;
  pose.turn(up, s, twist(axis, pose.pos(mid).clone().sub(s), target.clone().sub(s)));
  pose.setRot(end, keep);
}

const arm = (s) => [`j_ude_a_${s}`, `j_ude_b_${s}`, `j_te_${s}`], leg = (s) => [`j_asi_a_${s}`, `j_asi_c_${s}`, `j_asi_d_${s}`];
export const NODES = [
  { id: 'pelvis', zh: '骨盆', en: 'Pelvis', kind: 'pelvis', bone: 'j_kosi', rotate: [['n_hara', 1]] },
  { id: 'waist', zh: '腰', en: 'Waist', kind: 'aim', bone: 'j_sebo_c', rotate: [['j_sebo_a', 0.5], ['j_sebo_b', 0.5]] },
  { id: 'chest', zh: '胸', en: 'Chest', kind: 'aim', bone: 'j_kubi', rotate: [['j_sebo_c', 1]] },
  { id: 'neck', zh: '颈', en: 'Neck', kind: 'aim', bone: 'j_kao', rotate: [['j_kubi', 1]] },
  { id: 'head', zh: '头', en: 'Head', kind: 'aim', bone: 'j_kao', tip: new V(0, 0.2, 0.02), rotate: [['j_kubi', 0.4], ['j_kao', 0.6]] },
  ...[['l', '左', 'Left '], ['r', '右', 'Right ']].flatMap(([s, z, e]) => [
    { id: 'shoulder_' + s, zh: z + '肩', en: e + 'shoulder', kind: 'aim', side: s, bone: 'j_ude_a_' + s, rotate: [['j_sako_' + s, 1]] },
    { id: 'elbow_' + s, zh: z + '肘', en: e + 'elbow', kind: 'pole', side: s, bone: 'j_ude_b_' + s, limb: arm(s), rotate: [['j_ude_b_' + s, 1]] },
    { id: 'hand_' + s, zh: z + '手', en: e + 'hand', kind: 'limb', side: s, bone: 'j_te_' + s, limb: arm(s), rotate: [['j_te_' + s, 1]] },
    { id: 'knee_' + s, zh: z + '膝', en: e + 'knee', kind: 'pole', side: s, bone: 'j_asi_c_' + s, limb: leg(s), rotate: [['j_asi_c_' + s, 1]] },
    { id: 'foot_' + s, zh: z + '脚', en: e + 'foot', kind: 'limb', side: s, bone: 'j_asi_d_' + s, limb: leg(s), rotate: [['j_asi_d_' + s, 1]] },
    { id: 'toe_' + s, zh: z + '脚尖', en: e + 'toes', kind: 'aim', side: s, bone: 'j_asi_e_' + s, rotate: [['j_asi_d_' + s, 1]] },
  ]),
];
export const node = (k) => NODES.find((n) => n.id === k);
export function point(pose, n) {
  const p = pose.pos(n.bone).clone();
  return n.tip ? p.add(n.tip.clone().applyQuaternion(pose.rot(n.bone).clone().multiply(REST.rot(n.bone).clone().invert()))) : p;
}
export function drag(pose, n, target) {
  if (n.kind === 'pelvis') pose.move(target.clone().sub(point(pose, n)));
  else if (n.kind === 'limb') solveLimb(pose, n.limb, target);
  else if (n.kind === 'pole') swivel(pose, n.limb, target);
  else for (const [b, w] of n.rotate) {
    const o = pose.pos(b).clone(), q = swing(point(pose, n).sub(o), target.clone().sub(o));
    pose.turn(b, o, new Q().slerp(q, w));
  }
}
/** 把 side 那一侧的胳膊或腿镜像到另一侧（相对胸 / 骨盆）。 */
export function mirror(pose, n) {
  const legs = n.bone.startsWith('j_asi'), s = n.side, o = s === 'l' ? 'r' : 'l', ref = legs ? 'j_kosi' : 'j_sebo_c';
  const base = pose.rot(ref).clone().multiply(REST.rot(ref).clone().invert()), inv = base.clone().invert();
  for (const i of SUB[id((legs ? 'j_asi_a_' : 'j_sako_') + s)]) {
    const from = NAMES[i], to = from.slice(0, -1) + o, k = id(to), par = PARENT[k];
    const rel = inv.clone().multiply(pose.q[i]).multiply(REST.q[i].clone().invert());
    rel.set(rel.x, -rel.y, -rel.z, rel.w);
    pose.q[k].copy(base).multiply(rel).multiply(REST.q[k]).normalize();
    pose.p[k].copy(LOCAL[k]).applyQuaternion(pose.q[par]).add(pose.p[par]);
  }
}
/** 自然站着：两手放下来，编辑器练习的开头。 */
export function standing() {
  const p = REST.clone();
  for (const [s, x] of [['l', 1], ['r', -1]]) solveLimb(p, arm(s), new V(0.27 * x, 0.86, 0.06));
  return p;
}

// 插件内置方案里的几套（数值取自 Posegraph/Lighting/LightRig.cs）：[名字, 英文, 种类, 方位, 仰角, 距离, 色温或 RGB, 亮度, 光斑角度, 边缘柔和]
export const RIGS = [
  ['loop', '环形光', 'Loop', [['主光', 'Key', 'spot', 35, 25, 1.8, 5200, 1, 50, 15], ['补光', 'Fill', 'point', -45, 5, 2.2, 5600, 0.3], ['轮廓光', 'Rim', 'spot', 155, 35, 1.8, 6000, 0.7, 35, 10]]],
  ['rembrandt', '伦勃朗光', 'Rembrandt', [['主光', 'Key', 'spot', 50, 40, 1.8, 4800, 1.1, 45, 12], ['补光', 'Fill', 'point', -50, 0, 2.5, 5200, 0.12], ['轮廓光', 'Rim', 'spot', 160, 40, 2, 5500, 0.4, 35, 10]]],
  ['butterfly', '蝴蝶光', 'Butterfly', [['主光', 'Key', 'spot', 0, 45, 1.6, 5600, 1, 55, 20], ['下补光', 'Low fill', 'flat', 0, -25, 1.4, 5600, 0.35], ['轮廓光', 'Rim', 'point', 180, 30, 1.5, 6000, 0.4]]],
  ['split', '分割光', 'Split', [['主光', 'Key', 'spot', 90, 5, 1.6, 5000, 1, 40, 8], ['轮廓光', 'Rim', 'spot', -150, 25, 1.8, 6500, 0.5, 30, 8]]],
  ['threepoint', '三点光', 'Three-point', [['主光', 'Key', 'spot', -26, 45, 1.8, 5600, 1, 50, 15], ['补光', 'Fill', 'point', 45, 45, 2.2, 5600, 0.5], ['轮廓光', 'Rim', 'spot', 125, 45, 1.8, 6000, 0.5, 35, 10]]],
  ['lowkey', '低调戏剧', 'Low key', [['主光', 'Key', 'spot', 70, 45, 1.8, 4500, 1.2, 30, 6], ['轮廓光', 'Rim', 'spot', -160, 30, 1.8, 6000, 0.8, 25, 6]]],
  ['neon', '霓虹双色', 'Neon duo', [['洋红', 'Magenta', 'point', 80, 5, 1.2, [1, 0.15, 0.75], 0.9], ['青色', 'Cyan', 'point', -80, 5, 1.2, [0.1, 0.85, 1], 0.9], ['正面弱光', 'Soft front', 'point', 0, 10, 2.5, 6500, 0.15]]],
  ['horror', '恐怖底光', 'Horror underlight', [['底光', 'Under light', 'point', 0, -50, 0.8, [0.75, 1, 0.7], 0.8]]],
].map(([id, zh, en, l]) => ({ id, zh, en, lights: l.map(([zh, en, kind, az, el, dist, color, power, angle = 60, soft = 15]) => ({ zh, en, kind, az, el, dist, rgb: Array.isArray(color) ? color : kelvin(color), power, angle, soft })) }));

export function kelvin(k) {
  const t = k / 100, c = (v) => Math.min(1, Math.max(0, v / 255)), lin = (v) => v ** 2.2;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [lin(c(r)), lin(c(g)), lin(c(b))];
}
export function direction(az, el) { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; }

/** 方案卡片上的小球：灯照在球上的样子。 */
export function ball(canvas, lights) {
  const n = canvas.width, g = canvas.getContext('2d'), img = g.createImageData(n, n), dirs = lights.map((l) => [direction(l.az, l.el), l.rgb.map((c) => c * l.power)]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const nx = ((x + 0.5) / n) * 2 - 1, ny = 1 - ((y + 0.5) / n) * 2, r2 = nx * nx + ny * ny, k = (y * n + x) * 4;
    if (r2 > 1) continue;
    const nz = Math.sqrt(1 - r2), c = [0.02, 0.02, 0.02];
    for (const [d, col] of dirs) {
      const f = Math.max(0, nx * d[0] + ny * d[1] + nz * d[2]);
      if (f) { const h = Math.hypot(d[0], d[1], d[2] + 1), sp = Math.max(0, (nx * d[0] + ny * d[1] + nz * (d[2] + 1)) / h) ** 24 * 0.25; for (let i = 0; i < 3; i++) c[i] += col[i] * (f * 0.9 + sp); }
    }
    for (let i = 0; i < 3; i++) img.data[k + i] = 255 * Math.min(1, c[i]) ** (1 / 2.2);
    img.data[k + 3] = 255 * Math.min(1, (1 - Math.sqrt(r2)) * n * 0.5);
  }
  g.putImageData(img, 0, 0);
}

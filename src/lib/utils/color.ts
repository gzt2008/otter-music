export type HSL = [h: number, s: number, l: number];
export type RGB = [r: number, g: number, b: number];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * sRGB(0-255) 转 HSL（h: 0-360, s/l: 0-100）
 * 用于把汽水取色算法输出的 RGB 主色交给 HSL 系的液体玻璃/光球生成函数
 */
export function rgbToHsl([r, g, b]: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = ((gn - bn) / delta) % 6;
    else if (max === gn) h = (bn - rn) / delta + 2;
    else h = (rn - gn) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

/**
 * 第二阶段：将代表色转换为播放器背景色
 * 策略：混黑 + 饱和度压缩 + 亮度固定
 */
export function createBackgroundColor(dominant: HSL): HSL {
  const [h, s, l] = dominant;

  const newS = clamp(s, 30, 60);

  // 混黑：用 HSL 模拟混合 #111111 后的亮度叠加效果
  const mixedL = l * 0.55 + 3;

  // 结合默认固定亮度（20）求均值，防止极端色彩下背景过暗
  const finalL = Math.round((mixedL + 20) / 2);

  return [Math.round(h), Math.round(newS), clamp(finalL, 18, 27)];
}

/**
 * 生成液体玻璃三层渐变所需的 HSL 色彩变体
 * 返回 [layer1, layer2, layer3]，基于原始主色（非暗化后的背景色）
 * 产生高饱和、中等亮度的色彩，确保在深色背景上可见
 */
export function createLiquidGlassColors(dominant: HSL): [HSL, HSL, HSL] {
  const [h, s, l] = dominant;
  // 基于原始主色生成，亮度提升至 35-55% 区间以确保在深色背景上可见
  return [
    [h, clamp(s * 0.85, 35, 70), clamp(l * 1.3, 35, 55)],
    [h + 15, clamp(s * 0.7, 30, 60), clamp(l * 1.1, 30, 48)],
    [h - 10, clamp(s * 0.55, 25, 50), clamp(l * 0.9, 25, 40)],
  ];
}

/**
 * 将 HSL 色彩转换为光球使用的 HSLA 值
 * 返回 [h, s, l, a] 数组，可直接用于 CSS
 */
export function createOrbColor(dominant: HSL, alpha: number = 0.3): string {
  const [h, s, l] = dominant;
  return `hsla(${h}, ${clamp(s * 0.9, 25, 70)}%, ${clamp(l * 1.5, 40, 65)}%, ${alpha})`;
}

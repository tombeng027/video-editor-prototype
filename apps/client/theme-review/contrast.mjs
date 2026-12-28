export function contrast(a, b) {
  function luminance(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error("Expected opaque sRGB hex: " + hex);
    return [1, 3, 5].reduce((sum, offset, i) => {
      const x = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    }, 0);
  }
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

import sharp from 'sharp';

// Bound each column of the painting at build time. Extend both ends past the
// bilinear footprint, retaining transparent guard pixels along every ink edge.
const bandWidth = 64;
const guard = 8;
export async function artworkBands(file) {
  const { data, info: { width, height } } = await sharp(file)
    .ensureAlpha().extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  const strips = [];
  for (let x = 0; x < width; x += bandWidth) {
    let top = height, bottom = 0;
    const left = Math.max(0, x - guard), right = Math.min(width, x + bandWidth + guard);
    for (let y = 0; y < height; y++) {
      const offset = y * width;
      if (data.subarray(offset + left, offset + right).some(alpha => alpha !== 0)) {
        top = Math.min(top, y);
        bottom = y + 1;
      }
    }
    strips.push(bottom ? [Math.max(0, top - guard), Math.min(height, bottom + guard)] : [height / 2, height / 2]);
  }
  // Both ends of a sloping edge must contain the entire adjoining strip.
  // Shared vertices avoid double blending where successive strips meet.
  const points = [];
  let area = 0;
  for (let i = 0; i <= strips.length; i++) {
    const left = strips[Math.max(0, i - 1)], right = strips[Math.min(i, strips.length - 1)];
    const point = [Math.min(i * bandWidth, width), Math.min(left[0], right[0]), Math.max(left[1], right[1])];
    const prev = points.at(-1);
    if (prev) area += (point[0] - prev[0]) * (point[2] - point[1] + prev[2] - prev[1]) / 2;
    points.push(point);
  }
  return area < width * height * 0.84 ? [width, height, points] : null;
}

export type GesturePoint = { x: number; y: number };

const reference = [
  { x: 0.92, y: 0.08 },
  { x: 0.71, y: 0 },
  { x: 0.34, y: 0.01 },
  { x: 0.09, y: 0.13 },
  { x: 0, y: 0.28 },
  { x: 0.16, y: 0.4 },
  { x: 0.48, y: 0.48 },
  { x: 0.82, y: 0.57 },
  { x: 1, y: 0.72 },
  { x: 0.92, y: 0.87 },
  { x: 0.67, y: 0.99 },
  { x: 0.3, y: 1 },
  { x: 0.08, y: 0.91 },
];

const distance = (a: GesturePoint, b: GesturePoint) => Math.hypot(a.x - b.x, a.y - b.y);

function resample(points: GesturePoint[], count: number) {
  const offsets = [0];
  for (let i = 1; i < points.length; i++) {
    offsets[i] = offsets[i - 1]! + distance(points[i - 1]!, points[i]!);
  }
  const length = offsets.at(-1)!;
  let index = 1;
  return Array.from({ length: count }, (_, sample) => {
    const target = (sample * length) / (count - 1);
    while (index < points.length - 1 && offsets[index]! <= target) index++;
    const first = points[index - 1]!;
    const second = points[index]!;
    const step = offsets[index]! - offsets[index - 1]!;
    const weight = step > 0 ? (target - offsets[index - 1]!) / step : 0;
    return {
      x: first.x + (second.x - first.x) * weight,
      y: first.y + (second.y - first.y) * weight,
    };
  });
}

const template = resample(reference, 32);

export function isSStroke(points: GesturePoint[], milliseconds: number) {
  if (points.length < 12 || milliseconds < 160 || milliseconds > 4500) return false;
  if (points.some(({ x, y }) => !(x >= 0 && y >= 0 && x <= 100 && y <= 100))) return false;
  const left = Math.min(...points.map(({ x }) => x));
  const top = Math.min(...points.map(({ y }) => y));
  const width = Math.max(...points.map(({ x }) => x)) - left;
  const height = Math.max(...points.map(({ y }) => y)) - top;
  if (width < 20 || height < 35 || width / height < 0.35 || width / height > 1.45) return false;

  const normalized = points.map(({ x, y }) => ({ x: (x - left) / width, y: (y - top) / height }));
  if (normalized[0]!.y > normalized.at(-1)!.y) normalized.reverse();
  const first = normalized[0]!;
  const last = normalized.at(-1)!;
  if (first.x < 0.58 || first.y > 0.27 || last.x > 0.42 || last.y < 0.73) return false;

  const samples = resample(normalized, template.length);
  const errors = samples.map((point, index) => distance(point, template[index]!));
  return (
    Math.max(...errors) < 0.4 &&
    errors.reduce((sum, error) => sum + error, 0) / errors.length < 0.19
  );
}

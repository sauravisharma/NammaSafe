import { describe, expect, it } from "vitest";
import { isSStroke } from "@/services/gesture-sos";

const points = Array.from({ length: 41 }, (_, index) => {
  const t = index / 40;
  return { x: 50 + 21 * Math.sin((t - 0.5) * Math.PI * 2.6), y: 16 + t * 68 };
});

describe("GestureSOS stroke validation", () => {
  it("accepts one deliberate S in either drawing direction", () => {
    expect(isSStroke(points, 700)).toBe(true);
    expect(isSStroke([...points].reverse(), 700)).toBe(true);
  });

  it("rejects quick swipes, mirrored strokes, loops, and very small marks", () => {
    expect(isSStroke(points, 80)).toBe(false);
    expect(
      isSStroke(
        points.map(({ x, y }) => ({ x: 100 - x, y })),
        700,
      ),
    ).toBe(false);
    expect(
      isSStroke(
        points.map(({ y }) => ({ x: y, y })),
        700,
      ),
    ).toBe(false);
    expect(
      isSStroke(
        points.map(({ x, y }) => ({ x: x / 4, y: y / 4 })),
        700,
      ),
    ).toBe(false);
    const circle = points.map((_, index) => ({
      x: 50 + 34 * Math.cos((index / 40) * 2 * Math.PI),
      y: 50 + 34 * Math.sin((index / 40) * 2 * Math.PI),
    }));
    expect(isSStroke(circle, 700)).toBe(false);
  });
});

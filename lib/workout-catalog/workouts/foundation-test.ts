import type { CatalogItem, CatalogStep, CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool } from './foundation-steps.ts';

/** One-minute ramp-test steps from `startPct`, rising `stepPct` each minute. */
function rampSteps(
  startPct: number,
  stepPct: number,
  count: number,
): CatalogStep[] {
  return Array.from({ length: count }, (_, i) => {
    const pct = startPct + i * stepPct;
    return work(1, pct);
  });
}

const rampItems: CatalogItem[] = rampSteps(50, 6, 21);

export const testWorkouts: CatalogWorkout[] = [
  {
    slug: "step-ramp-test",
    name: "Step Ramp Test",
    category: "test",
    level: "intermediate",
    summary:
      "A one-minute-step ramp that rises 6% every minute until you cannot hold the target.",
    tags: ["indoor", "test", "ramp", "ftp", "short"],
    items: [
      warm(6, 40, 55, [85, 95]),
      ...rampItems,
      cool(
        5,
        50,
        35,
      ),
    ],
  },
  {
    slug: "twenty-minute-ftp-test-66",
    name: "Twenty-Minute FTP Test",
    category: "test",
    level: "advanced",
    summary:
      "A full warm-up, a five-minute blowout and then twenty minutes of the best even effort you can sustain.",
    tags: ["indoor", "test", "ftp", "long"],
    items: [
      warm(10, 45, 70, [85, 95]),
      {
        repeat: 3,
        steps: [
          work(1, 90, [100, 110]),
          easy(1, 50, [85, 90]),
        ],
      },
      easy(5, 50, [85, 90]),
      work(
        5,
        115,
        [90, 100],
      ),
      easy(10, 50, [85, 90]),
      work(
        20,
        100,
        [85, 95],
      ),
      cool(10, 55, 40),
    ],
  },
  {
    slug: "double-eight-test-56",
    name: "Double Eight Test",
    category: "test",
    level: "intermediate",
    summary:
      "Two eight-minute all-out efforts separated by ten minutes of recovery, used to estimate FTP.",
    tags: ["indoor", "test", "ftp", "8-minute"],
    items: [
      warm(10, 45, 70, [85, 95]),
      {
        repeat: 3,
        steps: [
          work(1, 90, [100, 110]),
          easy(1, 50, [85, 90]),
        ],
      },
      easy(4, 50, [85, 90]),
      work(
        8,
        105,
        [90, 100],
      ),
      easy(10, 50, [85, 90]),
      work(
        8,
        105,
        [90, 100],
      ),
      cool(10, 55, 40),
    ],
  },
];

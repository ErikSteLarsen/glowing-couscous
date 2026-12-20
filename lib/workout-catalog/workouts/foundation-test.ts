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
    return work(
      1,
      pct,
      i === 0 ? "Ramp starts here. Steps rise every minute." : undefined,
    );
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
      warm(6, 40, 55, "Easy spin. Prepare to start the ramp.", [85, 95]),
      ...rampItems,
      cool(
        5,
        50,
        35,
        "Stop when you cannot hold the target. Spin easy and recover.",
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
      warm(10, 45, 70, "Gradual build. Loosen up.", [85, 95]),
      {
        repeat: 3,
        steps: [
          work(1, 90, "Fast spin-up. Quick legs.", [100, 110]),
          easy(1, 50, "Easy spin.", [85, 90]),
        ],
      },
      easy(5, 50, "Easy. Get ready.", [85, 90]),
      work(
        5,
        115,
        "Blowout. Hard but controlled; do not sprint the start.",
        [90, 100],
      ),
      easy(10, 50, "Spin easy. Recover fully before the test.", [85, 90]),
      work(
        20,
        100,
        "The test. Start conservatively; ride as hard as you can sustain, evenly. Turn ERG off and empty the tank in the last 5 minutes.",
        [85, 95],
      ),
      cool(10, 55, 40, "Spin easy and breathe. Well done."),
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
      warm(10, 45, 70, "Gradual build. Loosen up.", [85, 95]),
      {
        repeat: 3,
        steps: [
          work(1, 90, "Fast spin-up. Quick legs.", [100, 110]),
          easy(1, 50, "Easy spin.", [85, 90]),
        ],
      },
      easy(4, 50, "Easy. Get ready.", [85, 90]),
      work(
        8,
        105,
        "Test 1. Pace evenly; empty the tank in the last minute. Turn ERG off.",
        [90, 100],
      ),
      easy(10, 50, "Easy spin. Recover fully.", [85, 90]),
      work(
        8,
        105,
        "Test 2. Same discipline; give everything in the last minute.",
        [90, 100],
      ),
      cool(10, 55, 40, "Spin easy. Good work."),
    ],
  },
];

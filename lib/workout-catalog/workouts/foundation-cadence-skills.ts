import type { CatalogStep, CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool } from './foundation-steps.ts';

/** Seven-step cadence pyramid at a fixed power. */
function pyramid(minutesPerStep: number, pct: number): CatalogStep[] {
  return [80, 90, 100, 110, 100, 90, 80].map((rpm) =>
    work(
      minutesPerStep,
      pct,
      [rpm - 3, rpm + 3],
    ),
  );
}

export const cadenceSkillsWorkouts: CatalogWorkout[] = [
  {
    slug: "quick-spin-up-primer-20",
    name: "Quick Spin-Up Primer",
    category: "cadence-skills",
    level: "beginner",
    summary:
      "A 20-minute introduction to fast, smooth pedalling with four one-minute spin-ups.",
    tags: ["indoor", "short", "cadence", "skills", "beginner-friendly"],
    items: [
      warm(5, 45, 60, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(1, 60, [100, 110]),
          easy(2, 50, [85, 90]),
        ],
      },
      cool(3, 52, 40),
    ],
  },
  {
    slug: "high-cadence-spin-ups-45",
    name: "High-Cadence Spin-Ups",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "Six one-minute spin-ups at 105-115 rpm with a steady aerobic finish.",
    tags: ["indoor", "cadence", "skills", "base"],
    items: [
      warm(10, 45, 62, [85, 90]),
      {
        repeat: 6,
        steps: [
          work(1, 62, [105, 115]),
          easy(3, 55, [85, 90]),
        ],
      },
      work(6, 65, [95, 100]),
      cool(5, 55, 40),
    ],
  },
  {
    slug: "one-leg-at-a-time-smoothness-45",
    name: "One Leg at a Time Smoothness",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "Left-leg and right-leg focus intervals to smooth the pedal stroke across the whole circle.",
    tags: ["indoor", "cadence", "skills", "single-leg", "drill"],
    items: [
      warm(10, 45, 60, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(
            1,
            50,
            [70, 80],
          ),
          easy(1, 50, [85, 90]),
          work(
            1,
            50,
            [70, 80],
          ),
          easy(2, 55, [85, 90]),
        ],
      },
      work(10, 60, [90, 95]),
      cool(5, 52, 40),
    ],
  },
  {
    slug: "cadence-ladder-endurance-90",
    name: "Cadence Ladder Endurance",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "A 90-minute endurance ride that steps cadence from 80 up to 105 rpm in each 15-minute cycle.",
    tags: ["indoor", "cadence", "skills", "base", "endurance", "long"],
    items: [
      warm(15, 45, 62, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(6, 66, [80, 85]),
          work(5, 66, [90, 95]),
          work(4, 66, [100, 105]),
        ],
      },
      cool(15, 60, 45),
    ],
  },
  {
    slug: "cadence-pyramid-60",
    name: "Cadence Pyramid",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "Two seven-step pyramids that climb from 80 to 110 rpm and back down at steady power.",
    tags: ["indoor", "cadence", "skills", "pyramid", "base"],
    items: [
      warm(8, 45, 65, [85, 90]),
      ...pyramid(3, 66),
      easy(5, 55, [85, 90]),
      ...pyramid(3, 70),
      cool(5, 55, 40),
    ],
  },
  {
    slug: "torque-and-spin-60",
    name: "Torque and Spin",
    category: "cadence-skills",
    level: "advanced",
    summary:
      "Four six-minute seated low-cadence efforts at 76% followed by spin-out recoveries at 110 rpm.",
    tags: ["indoor", "cadence", "skills", "low-cadence", "strength"],
    items: [
      warm(15, 45, 65, [85, 95]),
      {
        repeat: 4,
        steps: [
          work(6, 76, [60, 70]),
          easy(3, 55, [105, 115]),
        ],
      },
      cool(9, 55, 40),
    ],
  },
  {
    slug: "race-day-openers-30",
    name: "Race-Day Openers",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "A short activation session with brief hard efforts to prime the legs before a race or key event.",
    tags: ["indoor", "short", "openers", "race-prep", "activation"],
    items: [
      warm(8, 45, 68, [85, 95]),
      work(2, 80, [90, 95]),
      easy(2, 50, [85, 90]),
      {
        repeat: 3,
        steps: [
          work(
            0.5,
            120,
            [105, 115],
          ),
          easy(2.5, 50, [85, 90]),
        ],
      },
      {
        repeat: 2,
        steps: [
          work(1, 105, [90, 100]),
          easy(2, 50, [85, 90]),
        ],
      },
      cool(3, 50, 40),
    ],
  },
];

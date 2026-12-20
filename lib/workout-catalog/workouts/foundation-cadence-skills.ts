import type { CatalogStep, CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool } from './foundation-steps.ts';

/** Seven-step cadence pyramid at a fixed power. */
function pyramid(minutesPerStep: number, pct: number): CatalogStep[] {
  return [80, 90, 100, 110, 100, 90, 80].map((rpm) =>
    work(
      minutesPerStep,
      pct,
      `${rpm} rpm. Stay smooth, no bouncing in the saddle.`,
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
      warm(5, 45, 60, undefined, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(1, 60, "Spin quickly and smoothly. Quiet hips.", [100, 110]),
          easy(2, 50, "Recover. Normal cadence.", [85, 90]),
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
      warm(10, 45, 62, undefined, [85, 90]),
      {
        repeat: 6,
        steps: [
          work(1, 62, "Spin up. Light and fast. No bouncing.", [105, 115]),
          easy(3, 55, "Settle at your normal cadence.", [85, 90]),
        ],
      },
      work(6, 65, "Steady and smooth at a slightly higher cadence.", [95, 100]),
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
      warm(10, 45, 60, undefined, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(
            1,
            50,
            "Left leg focus. Push over the top, scrape through the bottom, pull through the back.",
            [70, 80],
          ),
          easy(1, 50, "Both legs. Smooth circles.", [85, 90]),
          work(
            1,
            50,
            "Right leg focus. Same cues. Keep the left foot relaxed.",
            [70, 80],
          ),
          easy(2, 55, "Both legs. Notice any change in feel.", [85, 90]),
        ],
      },
      work(10, 60, "Smooth full circles with both legs.", [90, 95]),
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
      warm(15, 45, 62, undefined, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(6, 66, "Lower rung: 80-85 rpm. Smooth and strong.", [80, 85]),
          work(5, 66, "Middle rung: 90-95 rpm.", [90, 95]),
          work(4, 66, "Upper rung: 100-105 rpm. Quiet hips.", [100, 105]),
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
      warm(8, 45, 65, undefined, [85, 90]),
      ...pyramid(3, 66),
      easy(5, 55, "Easy. Breathe and reset.", [85, 90]),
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
      warm(15, 45, 65, undefined, [85, 95]),
      {
        repeat: 4,
        steps: [
          work(6, 76, "Low cadence, seated. Strong, smooth torque.", [60, 70]),
          easy(3, 55, "Spin out light and fast.", [105, 115]),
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
      warm(8, 45, 68, undefined, [85, 95]),
      work(2, 80, "Easy tempo to open the legs.", [90, 95]),
      easy(2, 50, "Easy spin.", [85, 90]),
      {
        repeat: 3,
        steps: [
          work(
            0.5,
            120,
            "Spin it up fast. Seated, relaxed shoulders.",
            [105, 115],
          ),
          easy(2.5, 50, "Full recovery.", [85, 90]),
        ],
      },
      {
        repeat: 2,
        steps: [
          work(1, 105, "Firm and controlled. Race-effort smooth.", [90, 100]),
          easy(2, 50, "Full recovery.", [85, 90]),
        ],
      },
      cool(3, 50, 40, "Easy spin. You are ready."),
    ],
  },
];

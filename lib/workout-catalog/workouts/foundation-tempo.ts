import type { CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool } from './foundation-steps.ts';

export const tempoWorkouts: CatalogWorkout[] = [
  {
    slug: "first-steps-tempo-60",
    name: "First Steps in Tempo",
    category: "tempo",
    level: "beginner",
    summary: "Three eight-minute blocks at 77% to introduce tempo riding.",
    tags: ["indoor", "tempo", "base", "beginner-friendly"],
    items: [
      warm(14, 45, 65, undefined, [85, 95]),
      {
        repeat: 3,
        steps: [
          work(8, 77, "Tempo. Controlled and rhythmic breathing.", [85, 95]),
          easy(4, 55, "Easy. Let your breathing settle.", [85, 95]),
        ],
      },
      cool(10, 60, 45),
    ],
  },
  {
    slug: "four-tens-at-tempo-75",
    name: "Four Tens at Tempo",
    category: "tempo",
    level: "intermediate",
    summary:
      "Four ten-minute tempo blocks at 83% with short recoveries in 75 minutes.",
    tags: ["indoor", "tempo", "base", "build"],
    items: [
      warm(12, 45, 68, undefined, [85, 95]),
      {
        repeat: 4,
        steps: [
          work(10, 83, "Tempo. Smooth power, steady breathing.", [85, 92]),
          easy(4, 55, "Easy. Drink and shake out your legs.", [85, 95]),
        ],
      },
      cool(7, 60, 45),
    ],
  },
  {
    slug: "tempo-trio-90",
    name: "Tempo Trio",
    category: "tempo",
    level: "intermediate",
    summary: "Three fifteen-minute blocks at 80% for a solid tempo day.",
    tags: ["indoor", "tempo", "base", "long"],
    items: [
      warm(15, 45, 68, undefined, [85, 95]),
      {
        repeat: 3,
        steps: [
          work(15, 80, "Tempo. Hold it steady.", [85, 95]),
          easy(5, 55, "Easy. Eat and drink.", [85, 95]),
        ],
      },
      cool(15, 60, 45),
    ],
  },
  {
    slug: "rising-tempo-90",
    name: "Rising Tempo",
    category: "tempo",
    level: "advanced",
    summary:
      "A single continuous tempo block that steps from 76% to 87% in fifteen-minute stages.",
    tags: ["indoor", "tempo", "base", "progressive", "long"],
    items: [
      warm(15, 45, 68, undefined, [85, 95]),
      work(15, 76, "Step 1. Settle into tempo.", [85, 92]),
      work(15, 80, "Step 2. Firm and rhythmic.", [85, 92]),
      work(15, 84, "Step 3. Hard but controlled.", [85, 92]),
      work(15, 87, "Step 4. Strong finish. Stay smooth.", [85, 92]),
      cool(15, 60, 45),
    ],
  },
  {
    slug: "tempo-with-bursts-90",
    name: "Tempo with Bursts",
    category: "tempo",
    level: "advanced",
    summary:
      "Four tempo blocks at 80% broken by three 30-second bursts each to practise surging and settling.",
    tags: ["indoor", "tempo", "bursts", "build", "long"],
    items: [
      warm(10, 45, 68, undefined, [85, 95]),
      {
        repeat: 4,
        steps: [
          work(4, 80, "Tempo. Smooth and rhythmic.", [85, 95]),
          work(0.5, 110, "Burst! Accelerate hard but controlled.", [95, 105]),
          work(4, 80, "Settle back into tempo quickly.", [85, 95]),
          work(0.5, 110, "Burst!", [95, 105]),
          work(4, 80, "Back to rhythm.", [85, 95]),
          work(0.5, 110, "Final burst!", [95, 105]),
          easy(5, 55, "Easy. Recover fully.", [85, 95]),
        ],
      },
      cool(6, 60, 45),
    ],
  },
  {
    slug: "long-tempo-pair-95",
    name: "Long Tempo Pair",
    category: "tempo",
    level: "advanced",
    summary:
      "Two thirty-minute tempo blocks at 82% and 85% with a short break between.",
    tags: ["indoor", "tempo", "long", "build"],
    items: [
      warm(15, 45, 68, undefined, [85, 95]),
      work(30, 82, "Block 1. Strong, steady tempo.", [85, 92]),
      easy(8, 55, "Easy. Fuel and reset.", [85, 95]),
      work(30, 85, "Block 2. Same discipline, a little firmer.", [85, 92]),
      cool(12, 60, 45),
    ],
  },
  {
    slug: "tempo-long-haul-120",
    name: "Tempo Long Haul",
    category: "tempo",
    level: "advanced",
    summary:
      "A two-hour session with a 45-minute tempo block at 78% and a 35-minute block at 80%.",
    tags: ["indoor", "tempo", "long", "build"],
    items: [
      warm(15, 45, 68, undefined, [85, 95]),
      work(45, 78, "Block 1. Steady tempo. Fuel early.", [85, 92]),
      easy(10, 55, "Easy. Eat and drink.", [85, 95]),
      work(35, 80, "Block 2. Stay patient.", [85, 92]),
      cool(15, 60, 45),
    ],
  },
];

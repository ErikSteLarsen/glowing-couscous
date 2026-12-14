import type { CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool, paras } from './foundation-steps.ts';

export const tempoWorkouts: CatalogWorkout[] = [
  {
    slug: "first-steps-tempo-60",
    name: "First Steps in Tempo",
    category: "tempo",
    level: "beginner",
    summary: "Three eight-minute blocks at 77% to introduce tempo riding.",
    description: paras(
      "Purpose: introduce tempo effort in short, manageable blocks.",
      "Physiology: tempo riding at 76-80% of FTP raises aerobic load beyond endurance, improving muscular endurance and fuel efficiency, but remains well below threshold stress.",
      "Execution: ride each block at 77% with 85-95 rpm. Breathing should be deeper and rhythmic but you should still speak short sentences. Recover for four minutes at 55% between blocks. ERG mode is a good choice for holding steady power.",
      "When in plan: early base or the first time adding intensity. Scaling: shorten blocks to six minutes or add a fourth block when ready.",
    ),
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
    description: paras(
      "Purpose: build muscular endurance at a sustained moderate power in a compact session.",
      "Physiology: 83% of FTP sits in the upper tempo range, increasing time spent with elevated aerobic and glycolytic demand. It improves lactate clearance and the ability to hold a strong steady effort.",
      "Execution: ride each ten-minute block at 83%, cadence 85-92 rpm. Recover with four minutes at 55%. If the last block feels hard, reduce to 80% rather than stopping. ERG mode is recommended.",
      "When in plan: base to early build, once a week. Scaling: shorten to three blocks, or lengthen each block to 12 minutes.",
    ),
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
    description: paras(
      "Purpose: develop aerobic strength through three sustained tempo efforts with partial recovery.",
      "Physiology: long blocks at 80% of FTP accumulate meaningful time in the tempo zone, improving muscular endurance and the efficiency of aerobic metabolism.",
      "Execution: ride each block at 80% with cadence 85-95 rpm. Use the five-minute breaks at 55% to eat and drink. Stay seated for most of each block and keep your upper body quiet. ERG mode is helpful.",
      "When in plan: mid base or build. Scaling: reduce to two blocks for a shorter session or push the blocks to 83% when fresh.",
    ),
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
    description: paras(
      "Purpose: practise sustained tempo with built-in pacing discipline and a strong finish.",
      "Physiology: climbing across the whole tempo range gradually raises aerobic and glycolytic load, building muscular endurance and tolerance for sustained effort close to sweet spot.",
      "Execution: hold each step precisely; the first step should feel comfortable. Cadence 85-92 rpm. The last step at 87% is the hardest and should be controlled, not a surge. ERG mode makes the steps clean.",
      "When in plan: mid to late base for experienced riders. Scaling: keep to 80% at the top if fatigued, or add a fifth step at 87% for 15 more minutes.",
    ),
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
    description: paras(
      "Purpose: simulate real riding where steady effort is punctuated by short accelerations, and practise returning to rhythm.",
      "Physiology: the 30-second bursts briefly spike anaerobic and neuromuscular demand on top of tempo load. Returning promptly to 80% teaches lactate clearance under ongoing effort.",
      "Execution: ride three minutes at 80%, burst for 30 seconds at 110% seated or standing, return to 80% immediately. Three bursts per block, then five minutes easy. Keep bursts controlled, not all-out. ERG mode can lag on short bursts; if it does, switch to resistance or slope mode for the bursts.",
      "When in plan: mid build for experienced riders. Scaling: lower bursts to 100% or reduce to three blocks.",
    ),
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
    description: paras(
      "Purpose: build serious muscular endurance with long, steady efforts.",
      "Physiology: thirty-minute blocks at 82-85% of FTP place heavy aerobic and moderate glycolytic demand, increasing fatigue resistance and the ability to sustain strong output for long periods.",
      "Execution: ride the first block at 82% and the second at 85%. Cadence 85-92 rpm, seated for most of it. Use the eight-minute break to eat and drink. ERG mode is useful for steady pacing; stand briefly for relief if needed.",
      "When in plan: build phase for event preparation. Scaling: drop both blocks to 80% if tired or shorten each to 25 minutes.",
    ),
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
    description: paras(
      "Purpose: build the ability to sit at a moderate tempo for a very long time, as in long events and breakaways.",
      "Physiology: long continuous work at 78-80% of FTP depletes glycogen steadily and trains fat and carbohydrate metabolism at high volume.",
      "Execution: ride the first block at 78% and the second at 80%, cadence 85-92 rpm. Fuel with 60-80 g of carbohydrate per hour. ERG mode is strongly recommended to prevent drift.",
      "When in plan: peak base or early build. Scaling: shorten each block by 10 minutes or reduce power by 3%.",
    ),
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

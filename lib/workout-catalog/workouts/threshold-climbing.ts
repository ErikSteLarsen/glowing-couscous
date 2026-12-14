import type { CatalogWorkout } from '../types.ts';
import { warmup, work, easy, cooldown } from './threshold-steps.ts';

export const climbingWorkouts: CatalogWorkout[] = [
  {
    slug: 'chalk-gearing',
    name: 'Chalk Gearing',
    category: 'climbing',
    level: 'beginner',
    summary: 'Four brief seated efforts introduce the feel of climbing at a lower cadence.',
    description: [
      'At the same power, turning the cranks more slowly requires more average torque. These short efforts introduce that feeling at the low end of sweet spot.',
      'Stay seated and let your cadence fall gradually to 70–78 rpm before adding pressure. Keep your hips quiet and spin faster if the movement starts to feel forced.',
      'Use it in base training to learn how a heavier gear feels. Start at 75–82 rpm or ride three repeats if lower cadences are new to you.',
    ].join('\n\n'),
    tags: ['indoor', 'base', 'climbing', 'low-cadence'],
    items: [
      warmup(10),
      { repeat: 4, steps: [work(3.5, 88, [70, 78], 'Stay seated and press evenly through each turn.'), easy(2.5)] },
      cooldown(6),
    ],
  },
  {
    slug: 'quarry-posture',
    name: 'Quarry Posture',
    category: 'climbing',
    level: 'beginner',
    summary: 'Short standing spells break up three seated climbing efforts at the same power.',
    description: [
      'Changing position alters how you apply force to the pedals. Brief standing spells make it possible to practice the transition while keeping the overall effort at 88% FTP.',
      'Rise smoothly with the bike stable, let cadence fall slightly, then sit back down without a spike in power. If ERG makes the transition jerky, use resistance mode and ease into it.',
      'Try this in base training before longer climbing simulations. Stay seated for any standing step that feels unstable and ride at a comfortable cadence.',
    ].join('\n\n'),
    tags: ['indoor', 'base', 'climbing', 'standing'],
    items: [
      warmup(11),
      {
        repeat: 3,
        steps: [
          work(4, 88, [80, 90], 'Stay seated and keep hand pressure light.'),
          work(0.5, 88, [72, 82], 'Rise smoothly and keep power steady.'),
          work(3.5, 88, [80, 90], 'Sit gently and reestablish your rhythm.'),
          easy(1.5),
        ],
      },
      cooldown(5.5),
    ],
  },
  {
    slug: 'granite-footing',
    name: 'Granite Footing',
    category: 'climbing',
    level: 'intermediate',
    summary: 'Three seated climbs alternate lower cadence and normal cadence at 92% FTP.',
    description: [
      'Holding power steady while cadence changes lets you feel the difference in pedal force. The slow portions rehearse using a heavier gear while the faster portions bring you back to a familiar rhythm.',
      'Keep the first five minutes of each climb at 65–73 rpm and the next five at 83–93 rpm. Build cadence gradually and keep your hips steady.',
      'Use it in a build block for sustained hills. Start the slow segments at 72–80 rpm or turn the final climb into normal-cadence sweet spot to reduce the torque work.',
    ].join('\n\n'),
    tags: ['indoor', 'build', 'climbing', 'low-cadence'],
    items: [
      warmup(11),
      {
        repeat: 3,
        steps: [
          work(5, 92, [65, 73], 'Stay seated and press evenly with quiet hips.'),
          work(5, 92, [83, 93], 'Bring cadence up gradually at the same power.'),
          easy(2.5),
        ],
      },
      cooldown(6.5),
    ],
  },
  {
    slug: 'three-stone-terrace',
    name: 'Three Stone Terrace',
    category: 'climbing',
    level: 'intermediate',
    summary: 'Three climbs grow longer and firmer, ending with a sustained block at 96% FTP.',
    description: [
      'Each climb is a little longer and harder than the last. The rising aerobic demand makes the first two climbs a lesson in pacing and leaves the final twelve minutes to test your rhythm.',
      'Use a slightly slower cadence at the start and bring it up as the climbs get harder. Keep the early effort comfortable enough to preserve form for the final block.',
      'Use this in a hill-focused build week. Hold the final climb at 92% when introducing the longer duration.',
    ].join('\n\n'),
    tags: ['indoor', 'build', 'climbing', 'progression'],
    items: [
      warmup(12, 82),
      work(8, 88, [72, 82], 'Start the first climb seated and smooth.'),
      easy(4),
      work(10, 92, [75, 85], 'Build pressure gradually and keep your hips quiet.'),
      easy(4),
      work(12, 96, [80, 90], 'Choose a sustainable cadence and hold it.'),
      work(4, 65, [83, 93], 'Let the legs loosen on the easy spin.'),
      cooldown(6),
    ],
  },
  {
    slug: 'mortar-and-moss',
    name: 'Mortar and Moss',
    category: 'climbing',
    level: 'intermediate',
    summary: 'Two long climbing blocks alternate seated work with short standing changes.',
    description: [
      'The longer seated portions build sustained aerobic load. The short standing spells ask for a little more power and rehearse changing position without breaking rhythm.',
      'Ride seated at 89–91% FTP with a cadence you can maintain. Ease up to standing power for thirty seconds, then settle back into the saddle with steady pressure.',
      'Use this in late base or early build for a long-climb event. Keep power at the seated target during the standing portions or ride only the first block to scale it.',
    ].join('\n\n'),
    tags: ['indoor', 'long', 'build', 'climbing', 'standing'],
    items: [
      warmup(12),
      {
        repeat: 3,
        steps: [
          work(6, 89, [78, 88], 'Stay seated with light hands.'),
          work(0.5, 95, [70, 80], 'Rise smoothly and lift the power slightly.'),
        ],
      },
      easy(6),
      {
        repeat: 3,
        steps: [
          work(7, 91, [78, 88], 'Sit tall and keep the effort even.'),
          work(0.5, 97, [70, 80], 'Stand briefly and keep the bike stable.'),
        ],
      },
      work(7, 65, [84, 94], 'Spin easily back at your normal cadence.'),
      cooldown(8),
    ],
  },
  {
    slug: 'folded-escarpment',
    name: 'Folded Escarpment',
    category: 'climbing',
    level: 'advanced',
    summary: 'Three long climbs step from seated torque work to higher-cadence threshold finishes.',
    description: [
      'Each climb starts at sweet spot with a lower cadence and finishes with five minutes near threshold. The final change imitates shifting to an easier gear and lifting the pace as a climb opens up.',
      'Keep the first nine minutes seated with a stable pelvis. Raise cadence before adding pressure and keep the final five minutes level. Use the easy spin to let the legs loosen.',
      'Use this in a climbing build after you can sustain ten minutes at a moderate cadence and sweet-spot power. Do two climbs or raise the starting cadence for a lighter session.',
    ].join('\n\n'),
    tags: ['indoor', 'long', 'build', 'climbing', 'low-cadence'],
    items: [
      warmup(14, 82),
      {
        repeat: 3,
        steps: [
          work(9, 90, [68, 76], 'Stay seated and apply pressure evenly.'),
          work(5, 98, [83, 93], 'Raise cadence first and then settle into threshold.'),
          easy(4),
        ],
      },
      work(14, 67, [83, 93], 'Hold an easy endurance rhythm after the climbs.'),
      cooldown(8),
    ],
  },
  {
    slug: 'last-light-on-shale',
    name: 'Last Light on Shale',
    category: 'climbing',
    level: 'advanced',
    summary: 'Three seated climbs are spaced across two and a half hours of indoor endurance.',
    description: [
      'Three climbs at sweet spot punctuate extended endurance riding. Each climb begins at a lower cadence to rehearse steady torque and finishes at a freer cadence to keep the pedaling smooth under fatigue.',
      'Use a fan and keep the endurance stretches conversational while drinking and fueling. Stay seated through the slower work and shift to a quicker cadence if your form starts to deteriorate.',
      'Use it as a long simulation for hilly events after building up to similar ride durations. Swap the final climb for endurance riding or shorten the middle endurance section on a lighter week.',
    ].join('\n\n'),
    tags: ['indoor', 'long', 'race-prep', 'climbing', 'low-cadence', 'durability'],
    items: [
      warmup(14),
      work(24, 65, [83, 93], 'Settle in at conversational effort and fuel early.'),
      {
        repeat: 2,
        steps: [
          work(8, 89, [69, 77], 'Stay seated and keep even pressure through each turn.'),
          work(5, 92, [82, 92], 'Spin a little faster as the power rises.'),
          easy(3),
          work(28, 67, [83, 93], 'Use the endurance stretch to drink and refuel.'),
        ],
      },
      work(7, 88, [72, 80], 'Keep the last climb seated and controlled.'),
      work(8, 91, [83, 93], 'Lift cadence and finish with smooth pressure.'),
      cooldown(9),
    ],
  },
];

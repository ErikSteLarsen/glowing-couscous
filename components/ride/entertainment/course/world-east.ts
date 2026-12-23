import type { Area, CourseMap, LandPoint, Side } from './land';
import type { Mood } from './mood';
import { alps } from './world-east-alps';
import { copenhagen } from './world-east-copenhagen';
import { london } from './world-east-london';
import { marrakech } from './world-east-marrakech';
import { sydney } from './world-east-sydney';

const side = (land: readonly LandPoint[], tints: Side['tints'], more: Partial<Side> = {}): Side => ({ land, tints, grass: [], ...more });
/** The glow round the sun takes the colour of the lower sky. */
const sun = (disc: string, sky: string, height: number, size?: number): Mood['sun'] => ({ disc, glow: [`${sky}cc`, `${sky}73`, `${sky}00`], height, size });

const blueHour: Mood = {
  sky: [[0, '#263c63'], [0.43, '#586f98'], [0.76, '#a499aa'], [1, '#f7ba92']],
  clouds: 'streaks', horizon: 'none',
  haze: ['#f7ba92', '#546f88'], water: ['#183e54', '#546f88', '#b3cfd4'], glitter: '#ffb469',
  fog: '#9499ac', density: 0.0055,
  light: { sun: '#ffd1a4', strength: 1.55, above: '#cadfff', below: '#977871', fill: 1.75 },
};
const freshSnow: Mood = {
  sky: [[0, '#527997'], [0.43, '#91afc5'], [0.76, '#d1dfe6'], [1, '#fff4dd']],
  sun: sun('#fffbf2', '#fff4dd', 230),
  clouds: 'streaks', horizon: 'peaks',
  haze: ['#fff4dd', '#779eaf'], water: ['#285b73', '#779eaf', '#e3f5fa'], glitter: '#fff3cb',
  fog: '#c2d6e1', density: 0.0052,
  light: { sun: '#fff4da', strength: 2.5, above: '#e9f6ff', below: '#a6baca', fill: 1.95 },
};
const breezyDay: Mood = {
  sky: [[0, '#216997'], [0.43, '#56aad2'], [0.76, '#b1deea'], [1, '#fff1cd']],
  sun: sun('#fffce8', '#fff1cd', 258),
  clouds: 'puffs', horizon: 'hills', ridges: ['#a9cdd6', '#86b3b9', '#6b9c98'],
  haze: ['#fff1cd', '#3b99a4'], water: ['#07556a', '#3b99a4', '#c5f2e8'], glitter: '#fff4bd',
  fog: '#afccd5', density: 0.0048,
  light: { sun: '#fff0cd', strength: 2.7, above: '#e4f7ff', below: '#b69a79', fill: 1.8 },
};
const dustySunset: Mood = {
  sky: [[0, '#454773'], [0.43, '#99758a'], [0.76, '#ec936a'], [1, '#ffd28e']],
  sun: sun('#fff0ac', '#ec936a', 82),
  clouds: 'streaks', horizon: 'peaks',
  haze: ['#ffd28e', '#819b85'], water: ['#305f5b', '#819b85', '#fbe3ba'], glitter: '#ffc162',
  fog: '#dd987a', density: 0.005,
  light: { sun: '#ffb977', strength: 2.35, above: '#ffe3cd', below: '#b6614f', fill: 1.65 },
};
const clearNight: Mood = {
  sky: [[0, '#102240'], [0.43, '#243d60'], [0.76, '#526981'], [1, '#967c78']],
  sun: sun('#ffecce', '#526981', 175, 34),
  stars: true, clouds: 'none', horizon: 'none',
  haze: ['#967c78', '#405e76'], water: ['#102f49', '#405e76', '#91aab1'], glitter: '#edb46f',
  fog: '#53677d', density: 0.0045,
  light: { sun: '#c4daff', strength: 1.45, above: '#bcd7ff', below: '#956c61', fill: 1.4 },
};

/** Flat ground a little under the pavement that is laid over it. */
const street = [[5, -0.4], [12, -0.8], [27, -0.8]] as const satisfies readonly LandPoint[];
/** Deep water from the foot of a quay wall. */
const quay = [[5, -0.5], [6.5, -1.2], [9, -3, 'water'], [16, -4, 'water']] as const satisfies readonly LandPoint[];

const canalStreet = side([...street, [45, 1], [75, 2], [100, 9], [200, 16]], ['#a49284', '#907971', '#696273']);
const canal = side([...quay, [45, -4, 'water'], [57, -3, 'water'], [62, 0.5, 'water'], [75, 2, 'water'], [140, 9], [200, 12]], ['#9c8d83', '#786d69', '#565469']);

const snowTints = ['#eef3f3', '#e2ebef', '#a9bfcd'] as const;
const snowSlope = side([[5, -0.2], [21, 0], [35, 4], [58, 17], [75, 29], [100, 47], [140, 66], [200, 92]], snowTints);
const snowValley = side([[5, -0.2], [21, 0], [45, -1], [58, 3], [75, 14], [100, 32], [140, 42], [200, 70]], snowTints);

const harbour = side([...quay, [100, -6, 'water'], [140, 7, 'water'], [200, 24, 'water']], ['#c5ac89', '#978469', '#627f79']);
const parkland = side([[5, -0.4], [9, -0.1], [27, 0.6], [45, 3], [75, 7], [100, 18], [140, 12], [200, 31]], ['#a7ae78', '#8ba566', '#466e64'], { grass: ['#8da35f', '#b8bd7c', '#d9cf95'] });

const medina = side([[5, -0.4], [9, 0], [27, 0], [45, 1], [75, 6], [100, 4], [200, 22]], ['#d79263', '#bd684f', '#905045']);
const citrusGarden = side([[5, -0.4], [9, 0], [21, 0], [35, 2], [58, 2], [100, 9], [140, 7], [200, 26]], ['#c79562', '#a8905a', '#665f49'], { grass: ['#a3a05f', '#c9b06c'] });

const londonStreet = side([...street, [45, 0], [75, 1], [140, 3], [200, 5]], ['#948780', '#67626a', '#435269']);
const thames = side([...quay, [58, -5, 'water'], [75, -1, 'water'], [82, 1, 'water'], [140, 2, 'water'], [200, 4, 'water']], ['#a4937e', '#756765', '#44546b']);
/** The first and last bank of the lap lie as low as Lisbon's, so one runs into the other. */
const lastStreet = side([...street, [45, 3], [75, 16], [100, 14], [200, 39]], ['#b8a48c', '#927a6c', '#6a5c64']);
const lastQuay = side([...quay, [75, -6, 'water'], [140, 5, 'water'], [200, 19, 'water']], ['#b9a68c', '#947e6e', '#5b6a78']);

const areas: Area[] = [
  { name: 'Copenhagen', from: 4500, left: canalStreet, right: canal, blend: 45, posts: false, kerb: '#a19a9c', mood: blueHour },
  { name: 'Landwasser valley', from: 5400, left: snowSlope, right: snowValley, blend: 40, posts: false, kerb: '#dbe6ea', mood: freshSnow },
  { name: 'Sydney', from: 6300, left: harbour, right: parkland, blend: 45, posts: false, kerb: '#b89f7c', mood: breezyDay },
  { name: 'Marrakech', from: 7200, left: medina, right: citrusGarden, blend: 45, posts: false, kerb: '#d8ad84', mood: dustySunset },
  { name: 'London', from: 8100, left: londonStreet, right: thames, blend: 35, posts: false, kerb: '#aaa298', mood: clearNight },
  { name: 'Tower Bridge', from: 8250, left: thames, right: thames, blend: 14, posts: false, kerb: '#aaa298', bridge: '#8d8a86', mood: clearNight },
  // Solid quay again once the bridge has landed.
  { name: 'London riverside', from: 8518, left: thames, right: thames, blend: 14, posts: false, kerb: '#aaa298', mood: clearNight },
  { name: 'Embankment', from: 8845, left: lastStreet, right: lastQuay, blend: 25, posts: false, kerb: '#aaa298', mood: clearNight },
];

export const worldEast: CourseMap = { areas, sights: [...copenhagen, ...alps, ...sydney, ...marrakech, ...london] };

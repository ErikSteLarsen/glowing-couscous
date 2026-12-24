import type { Place } from '../town-landmarks';

/** Places with landmarks modelled by hand. Written by the map pipeline from the files in this folder. */
export const MAPPED: readonly Place[] = [
  { id: 'asker', origin: [244176, 6641781], box: [242000, 6639000, 247000, 6644000], load: async () => ({ landmarks: (await Promise.all([import('./asker.sheets')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'grimstad', origin: [125262, 6484478], box: [123000, 6482000, 127000, 6486000], load: async () => ({ landmarks: (await Promise.all([import('./grimstad.a'), import('./grimstad.b'), import('./grimstad.c')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'hokksund', origin: [214308, 6636858], box: [211000, 6634000, 217000, 6640000], load: async () => ({ landmarks: (await Promise.all([import('./hokksund.a'), import('./hokksund.b'), import('./hokksund.c')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'holmestrand', origin: [234941, 6603689], box: [233000, 6602000, 237000, 6606000], load: async () => ({ landmarks: (await Promise.all([import('./holmestrand.sheets')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'honefoss', origin: [236856, 6679348], box: [234000, 6677000, 239000, 6682000], load: async () => ({ landmarks: (await Promise.all([import('./honefoss.sheets')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'kongsberg', origin: [198633, 6626096], box: [196000, 6623000, 201000, 6629000], load: async () => ({ landmarks: (await Promise.all([import('./kongsberg.sheets')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'lierbyen', origin: [233192, 6637212], box: [231000, 6635000, 235000, 6639000], load: async () => ({ landmarks: (await Promise.all([import('./lierbyen.sheets')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'lillehammer', origin: [255814, 6784078], box: [253000, 6781000, 259000, 6787000], load: async () => ({ landmarks: (await Promise.all([import('./lillehammer.a'), import('./lillehammer.b'), import('./lillehammer.c')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'slemmestad', origin: [247302, 6635580], box: [245000, 6634000, 249000, 6638000], load: async () => ({ landmarks: (await Promise.all([import('./slemmestad.sheets')])).flatMap(({ landmarks }) => landmarks) }) },
  { id: 'svelvik', origin: [241066, 6617346], box: [239000, 6615000, 243000, 6620000], load: async () => ({ landmarks: (await Promise.all([import('./svelvik.sheets')])).flatMap(({ landmarks }) => landmarks) }) },
];

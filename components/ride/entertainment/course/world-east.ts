import type { CourseMap, Side } from './land';

const bank: Side = { land: [[27, 0], [45, 3], [75, 8], [100, 14], [200, 30]], tints: ['#dcc3a0', '#c59372', '#946d60'] };

export const worldEast: CourseMap = { areas: [{ name: 'Copenhagen', from: 4500, left: bank, right: bank }], sights: [] };

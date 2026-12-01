export const TEMPLATE_CADENCES = ['day', 'week', 'month'] as const;

export type TemplateCadence = (typeof TEMPLATE_CADENCES)[number];

function isTemplateCadence(value: unknown): value is TemplateCadence {
  return typeof value === 'string' && TEMPLATE_CADENCES.includes(value as TemplateCadence);
}

export function getTemplateCadence(value: unknown): TemplateCadence {
  return isTemplateCadence(value) ? value : 'day';
}

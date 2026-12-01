export type PlanTab = 'built-in' | 'mine' | 'community';

export const PLAN_TABS: readonly PlanTab[] = ['built-in', 'mine', 'community'];

/** An explicit tab wins; a built-in plan link opens Built-in; otherwise your plans when you have some. */
export function resolvePlanTab(tab: string | null, openPlanSlug: string | null, ownedCount: number): PlanTab {
  if (tab && (PLAN_TABS as readonly string[]).includes(tab)) return tab as PlanTab;
  if (openPlanSlug) return 'built-in';
  return ownedCount > 0 ? 'mine' : 'built-in';
}

export function trainingPlansHref(tab?: PlanTab) {
  return tab ? `/athlete/templates?tab=${tab}` : '/athlete/templates';
}

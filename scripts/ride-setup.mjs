/** Advance from pairing to route selection. Leave the remembered view alone unless specified. */
export async function openRouteStep(page, screen) {
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await next.click();
  const screens = page.getByRole('group', { name: 'Screen', exact: true });
  await screens.waitFor();
  if (screen) await screens.getByRole('button', { name: screen, exact: true }).click();
  await next.click();
  await page.getByRole('group', { name: 'Route', exact: true }).waitFor();
}

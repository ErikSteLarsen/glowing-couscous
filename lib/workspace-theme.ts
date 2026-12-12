export const workspaceThemeKey = 'tempo-theme';
export const workspaceThemeChange = 'tempobuilder-theme-changed';
export const systemDarkQuery = '(prefers-color-scheme: dark)';

export function themePreference(value: string | null) {
  return value === 'light' || value === 'dark' ? value : 'auto';
}

/** Apply the saved or system theme before the first paint. */
export const workspaceThemeScript = `(() => {
  let theme;
  try { theme = localStorage.getItem('${workspaceThemeKey}'); } catch {}
  document.documentElement.dataset.workspaceTheme = theme === 'light' || theme === 'dark'
    ? theme : matchMedia('${systemDarkQuery}').matches ? 'dark' : 'light';
})()`;

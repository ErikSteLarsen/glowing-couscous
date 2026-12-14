import nextConfig from 'eslint-config-next'

const config = [
  ...nextConfig,
  { ignores: ['.claude/worktrees/**', 'lib/generated/**'] },
  {
    files: ['**/*.{js,jsx,mjs,ts,tsx,mts,cts}'],
    rules: {
      'no-constant-binary-expression': 'error',
      'no-unsafe-optional-chaining': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
]

export default config

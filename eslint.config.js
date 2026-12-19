import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Components take colors from the theme tokens in index.css, never raw values.
const color = '/#[0-9a-fA-F]{3,8}\\b|\\b(rgba?|hsla?|oklch)\\(/'
const message = 'Raw color in a component: use a theme token (index.css) instead.'
const rawColor = [
  { selector: `Literal[value=${color}]`, message },
  { selector: `TemplateElement[value.raw=${color}]`, message },
  { selector: `JSXText[value=${color}]`, message },
]

export default defineConfig([
  globalIgnores([
    'dist',
    '.wrangler',
    'worker-configuration.d.ts',
    'playwright-report',
    'test-results',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.strict, prettier],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['src/client/**/*.tsx'],
    extends: [reactHooks.configs.flat.recommended],
    rules: { 'no-restricted-syntax': ['error', ...rawColor] },
  },
])

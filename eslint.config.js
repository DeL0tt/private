import js from '@eslint/js'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: { ...reactHooks.configs.recommended.rules, ...jsxA11y.configs.recommended.rules },
  },
  {
    // Die Rechenlogik bleibt rein: keine UI, keine Datenbank, kein Netz.
    files: ['src/domain/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', { paths: ['react', 'react-dom', 'dexie'], patterns: ['../*'] }],
      'no-restricted-globals': ['error', 'window', 'document', 'fetch', 'indexedDB', 'localStorage'],
    },
  },
  {
    // Dexie kennt nur die Datenschicht.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/data/**', 'src/domain/**'],
    rules: { 'no-restricted-imports': ['error', { paths: ['dexie', 'dexie-react-hooks'] }] },
  },
)

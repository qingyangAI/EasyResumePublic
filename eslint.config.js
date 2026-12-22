import js from '@eslint/js'
import react from 'eslint-plugin-react'
import globals from 'globals'
export default [
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { react },
    rules: { 'react/jsx-uses-vars': 'error', 'react/jsx-key': 'error' },
  },
]

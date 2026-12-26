import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'docs'] },
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    // The rules stay pure: no UI, database or clock.
    files: ['src/rules/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['react*', '../data/*', '../state/*', '../components/*'] }],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage'],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Pass today in.' },
        { selector: "MemberExpression[object.name='Date'][property.name='now']", message: 'Pass today in.' },
      ],
    },
  },
)

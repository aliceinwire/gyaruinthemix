export default [
  {
    ignores: [
      'node_modules/**',
      '.cache/**',
      'generated-game/**',
      'dist/**',
      '.astro/**',
      'artifacts/**',
      'public/assets/**',
      'public/game-nightfall/src/vendor/**',
      'public/game/radio/src/vendor/**',
    ],
  },
  {
    files: ['**/*.mjs', 'src/scripts/*.js', 'src/pages/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      'no-constant-condition': 'error',
      'no-unreachable': 'error',
      eqeqeq: 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-duplicate-imports': 'error',
    },
  },
];

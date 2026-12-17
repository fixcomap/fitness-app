// Lint de la app (Expo + TypeScript). Lo ejecuta el pipeline estándar con `npm run lint`.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', '.expo/*'] },
  {
    rules: {
      // Con edge-to-edge (Expo SDK 58) el de React Native deja el teclado tapando los campos en Android.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['KeyboardAvoidingView'],
              message: 'Usá EvitarTeclado (src/components/EvitarTeclado.tsx).',
            },
          ],
        },
      ],
    },
  },
]);

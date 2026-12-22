import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [
    { name: 'sql', enforce: 'pre', transform: (code, id) => (id.endsWith('.sql') ? `export default ${JSON.stringify(code)}` : null) },
  ],
  resolve: {
    alias: {
      '@': path('./src'),
      'expo-sqlite': path('./test/expo-sqlite.ts'),
      'expo-crypto': path('./test/expo-crypto.ts'),
      'expo-secure-store': path('./test/expo-secure-store.ts'),
      'react-native': path('./test/react-native.ts'),
    },
  },
  test: { include: ['src/**/*.test.ts'], server: { deps: { inline: ['drizzle-orm'] } } },
});

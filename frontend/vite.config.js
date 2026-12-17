import { defineConfig } from 'vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: '/afrodar-app/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        myStore: resolve(root, 'my-store.html'),
        storeSmokeTest: resolve(root, 'store-smoke-test.html'),
        authSmokeTest: resolve(root, 'auth-smoke-test.html'),
        authConfirm: resolve(root, 'auth-confirm.html'),
        profileSettings: resolve(root, 'profile-settings.html'),
        admin: resolve(root, 'admin.html'),
      },
    },
  },
});

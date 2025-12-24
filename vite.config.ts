import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import electronRenderer from 'vite-plugin-electron-renderer';
import path from 'path';

const projectRoot = __dirname;

// 设置 sherpa-onnx 动态库路径（macOS）
if (process.platform === 'darwin') {
  const sherpaLibPath = path.join(projectRoot, 'node_modules/sherpa-onnx-darwin-arm64');
  process.env.DYLD_LIBRARY_PATH = `${sherpaLibPath}:${process.env.DYLD_LIBRARY_PATH || ''}`;
} else if (process.platform === 'win32') {
  // Windows 需要设置 PATH
  const sherpaLibPath = path.join(projectRoot, 'node_modules/sherpa-onnx-win-x64');
  process.env.PATH = `${sherpaLibPath};${process.env.PATH || ''}`;
}

export default defineConfig({
  plugins: [
    react(),
    electron([
      {
        // Main process entry - use absolute path
        entry: path.join(projectRoot, 'src/main/index.ts'),
        onstart(args) {
          // Start Electron application
          args.startup();
        },
        vite: {
          build: {
            outDir: path.join(projectRoot, 'dist-electron/main'),
            rollupOptions: {
              // Native/Electron-only deps should stay external (do not bundle)
              external: [
                'electron',
                'better-sqlite3',
                'uiohook-napi',
                'iohook',
                'sherpa-onnx-node',
                /^sherpa-onnx-/,  // 所有 sherpa-onnx 平台包
              ],
            },
          },
          resolve: {
            alias: {
              '@shared': path.join(projectRoot, 'src/shared'),
            },
          },
        },
      },
      {
        // Preload script entry - use absolute path
        entry: path.join(projectRoot, 'src/preload/index.ts'),
        onstart(args) {
          // Reload renderer when preload changes
          args.reload();
        },
        vite: {
          build: {
            outDir: path.join(projectRoot, 'dist-electron/preload'),
            rollupOptions: {
              external: ['electron'],
            },
          },
          resolve: {
            alias: {
              '@shared': path.join(projectRoot, 'src/shared'),
            },
          },
        },
      },
    ]),
    electronRenderer(),
  ],
  root: path.join(projectRoot, 'src/renderer'),
  base: './',
  build: {
    outDir: path.join(projectRoot, 'dist/renderer'),
    emptyOutDir: true,
    sourcemap: true,
  },
  resolve: {
    alias: {
      '@': path.join(projectRoot, 'src/renderer'),
      '@shared': path.join(projectRoot, 'src/shared'),
    },
  },
  server: {
    port: 5179,
    strictPort: true,
    host: '127.0.0.1',
  },
});

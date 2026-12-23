import { chromium } from 'playwright';
import { preview } from 'vite';
import { resolve } from 'node:path';
import { access } from 'node:fs/promises';
import { verifyProduction } from './verify-production.mjs';

// Test the real Expo chunks. Vite preview serves the already-exported files
// with the same single-page fallback as the Expo site's editor rewrites.
const outDir = resolve(process.argv[2] ?? '../example/dist');
await access(resolve(outDir, 'index.html'));
const server = await preview({
  configFile: false,
  preview: { host: '127.0.0.1', port: 0 },
  build: { outDir },
});
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--disable-gpu'],
  });
  await verifyProduction(browser, 'http://127.0.0.1:' + server.httpServer.address().port + '/', 'editor/');
} finally {
  await browser?.close();
  await server.close();
}

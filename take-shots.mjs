// Cinder Pass Rally — screenshot capture: serves game/ with node serve.ts,
// opens each shots.json scene in headless Chromium via playwright-core, waits
// for window.__shotReady, and saves a JPEG into screenshots/.
// Run from the bot directory: node take-shots.mjs [port]
// Uses CHROME_PATH when set, else Playwright's bundled Chromium.
import { chromium } from 'playwright-core';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { existsSync } from 'node:fs';

const here = fileURLToPath(new URL('.', import.meta.url));
const port = Number.parseInt(process.argv[2] ?? '8091', 10);
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const bundled = join(homedir(), '.cache/ms-playwright/chromium-1148/chrome-linux/chrome');
  if (existsSync(bundled)) return bundled;
  return 'google-chrome-stable';
}

const server = execFile('node', ['serve.ts'], { cwd: here, env: { ...process.env, PORT: String(port) } });
server.stdout?.on('data', (chunk) => process.stdout.write(`[serve] ${chunk}`));
server.stderr?.on('data', (chunk) => process.stderr.write(`[serve] ${chunk}`));

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://localhost:${port}/`);
      if (response.ok) return;
    } catch { /* not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('game server did not start');
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (message) => { if (message.type() === 'error') console.error('[page error]', message.text()); });
  page.on('pageerror', (error) => console.error('[pageerror]', error.message));
  for (const shot of shots) {
    await page.goto(`http://localhost:${port}/${shot.query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(here, 'screenshots', shot.name), type: 'jpeg', quality: 88 });
    console.log('shot:', shot.name, shot.query);
  }
  await browser.close();
  console.log('all screenshots taken');
} finally {
  server.kill();
}

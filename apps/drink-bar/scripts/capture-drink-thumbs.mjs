import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const RECIPES_PATH = path.join(APP_ROOT, 'shared', 'recipes.ts');
const OUT_DIR = path.join(APP_ROOT, 'admin', 'public', 'drinks');
const CLIENT_URL = process.env.DRINK_BAR_CLIENT_URL || 'http://localhost:8070';
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CDP_PORT = Number(process.env.CDP_PORT || 9231);

/**
 * Captures transparent 240x280 PNG thumbnails for all non-hidden menu recipes
 * from `?captureDrink=<recipeId>` into `admin/public/drinks/*.png`.
 */
async function loadMenuRecipeIds() {
  const src = await fs.readFile(RECIPES_PATH, 'utf8');
  const listStart = src.indexOf('export const RECIPE_LIST');
  const mapStart = src.indexOf('export const RECIPE_MAP');
  const slice = src.slice(listStart, mapStart);
  const allIds = [...slice.matchAll(/\bid:\s*'([a-z0-9_]+)'/g)].map((m) => m[1]);
  return [...new Set(allIds)];
}

async function waitForCdp(port) {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Chrome CDP on port ${port}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    this.ws.close();
  }
}

async function main() {
  const recipeIds = await loadMenuRecipeIds();
  await fs.mkdir(OUT_DIR, { recursive: true });
  const userDataDir = path.join(OUT_DIR, '_chrome_profile');

  const chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--disable-gpu-sandbox',
      '--no-sandbox',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=320,360',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    await waitForCdp(CDP_PORT);
    const pages = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
    const page = pages.find((p) => p.type === 'page') || pages[0];
    const cdp = new CdpClient(page.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    let captured = 0;
    for (const recipeId of recipeIds) {
      await cdp.send('Page.navigate', { url: `${CLIENT_URL}/?captureDrink=${recipeId}` });
      const dataUrl = await new Promise((resolve, reject) => {
        const check = async () => {
          for (let attempt = 0; attempt < 30; attempt += 1) {
            await new Promise((r) => setTimeout(r, 80));
            const res = await cdp.send('Runtime.evaluate', {
              expression: `(() => {
                const c = document.querySelector('canvas');
                return c && c.width === 240 && c.height === 280 ? c.toDataURL('image/png') : null;
              })()`,
              returnByValue: true,
            });
            if (res.result?.value) {
              resolve(res.result.value);
              return;
            }
          }
          reject(new Error(`Timed out capturing ${recipeId}`));
        };
        void check().catch(reject);
      });

      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      await fs.writeFile(path.join(OUT_DIR, `${recipeId}.png`), Buffer.from(base64, 'base64'));
      captured += 1;
    }

    console.log(`Captured ${captured} drink thumbnails (240x280 PNG) to ${OUT_DIR}`);
    cdp.close();
  } finally {
    chrome.kill();
    await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

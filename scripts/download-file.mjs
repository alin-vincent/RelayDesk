import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const [url, destination] = process.argv.slice(2);
if (!url || !destination) throw new Error('Usage: node download-file.mjs <url> <destination>');
await fs.promises.mkdir(path.dirname(destination), { recursive: true });
if (fs.existsSync(destination) && fs.statSync(destination).size > 1024 * 1024) {
  console.log(`Already present: ${destination}`);
  process.exit(0);
}
const temporary = `${destination}.partial`;
let attempts = 0;
while (true) {
  const offset = fs.existsSync(temporary) ? fs.statSync(temporary).size : 0;
  try {
    const headers = { 'user-agent': 'RelayDesk/1.0', ...(offset ? { range: `bytes=${offset}-` } : {}) };
    const response = await fetch(url, { redirect: 'follow', headers });
    if ((!response.ok && response.status !== 206) || !response.body) throw new Error(`HTTP ${response.status}`);
    const append = offset > 0 && response.status === 206;
    const base = append ? offset : 0;
    const remaining = Number(response.headers.get('content-length') || 0);
    const total = base + remaining;
    let received = base; let last = 0;
    const stream = Readable.fromWeb(response.body);
    stream.on('data', chunk => {
      received += chunk.length;
      if (Date.now() - last > 2000) {
        const progress = total ? `${(received / total * 100).toFixed(1)}%` : `${(received / 1024 / 1024).toFixed(0)} MB`;
        process.stdout.write(`\r${path.basename(destination)} ${progress}`); last = Date.now();
      }
    });
    await pipeline(stream, fs.createWriteStream(temporary, { flags: append ? 'a' : 'w' }));
    break;
  } catch (error) {
    if (++attempts >= 5) throw error;
    console.log(`\nDownload interrupted; resuming (${attempts}/5)…`);
    await new Promise(resolve => setTimeout(resolve, attempts * 1500));
  }
}
const received = fs.statSync(temporary).size;
await fs.promises.rename(temporary, destination);
console.log(`\rDownloaded ${path.basename(destination)} (${(received / 1024 / 1024).toFixed(0)} MB)`);

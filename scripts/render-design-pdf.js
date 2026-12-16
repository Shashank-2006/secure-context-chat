import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const source = readFileSync('DESIGN.md', 'utf8');
const esc = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const inline = text => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
let html = '';
let list = false;
for (const line of source.split(/\r?\n/)) {
  if (!line.trim()) { if (list) { html += '</ol>'; list = false; } continue; }
  if (line.trim() === '<!-- PAGE BREAK -->') { html += '<div class="page-break"></div>'; continue; }
  if (line.startsWith('# ')) html += `<h1>${inline(line.slice(2))}</h1>`;
  else if (line.startsWith('## ')) html += `<h2>${inline(line.slice(3))}</h2>`;
  else if (/^\d+\. /.test(line)) {
    if (!list) { html += '<ol>'; list = true; }
    html += `<li>${inline(line.replace(/^\d+\. /, ''))}</li>`;
  } else html += `<p>${inline(line)}</p>`;
}
if (list) html += '</ol>';
const page = `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: A4; margin: 18mm 19mm 19mm; @bottom-right { content: counter(page); font: 9pt Arial; color: #64748b; } }
body { font: 11pt/1.48 Arial, sans-serif; color: #172033; }
h1 { font-size: 21pt; margin: 0 0 13pt; color: #123d68; }
h2 { font-size: 13pt; margin: 17pt 0 7pt; color: #123d68; break-after: avoid; }
p { margin: 0 0 10pt; }
ol { padding-left: 19pt; margin: 0 0 12pt; }
li { margin-bottom: 7pt; }
.page-break { break-before: page; }
code { font: 9.5pt Consolas, monospace; background: #f1f5f9; padding: 1pt 2pt; }
</style></head><body>${html}</body></html>`;
mkdirSync('tmp/pdfs', { recursive: true });
mkdirSync('output/pdf', { recursive: true });
const temp = resolve('tmp/pdfs/design.html');
const output = resolve('output/pdf/secure-context-chat-design.pdf');
writeFileSync(temp, page);
const chrome = process.env.CHROME_PATH || 'C:\\Program Files\\Chromium\\Application\\chrome.exe';
const result = spawnSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer', `--print-to-pdf=${output}`, pathToFileURL(temp).href], { encoding: 'utf8' });
if (result.status !== 0) {
  process.stderr.write('PDF rendering failed.\n');
  process.exitCode = 1;
} else process.stdout.write('Rendered design PDF.\n');

import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';

const query = new URLSearchParams({
  projectId: 'prj_Ckyd3sZ24mcLZgPmxDbMmgHKR1Fv',
  slug: 'adis-projects-4c25f747',
});
const response = JSON.parse(execFileSync('vercel', [
  'api', `/v1/query/web-analytics/visits/count?${query}`, '--raw', '--non-interactive',
], {encoding: 'utf8', timeout: 30_000}));

const visitors = response.data?.visitors;
if (!Number.isSafeInteger(visitors) || visitors < 0) {
  throw new Error('Vercel did not return a valid production visitor count.');
}

const indexPath = new URL('../dist/index.html', import.meta.url);
const html = readFileSync(indexPath, 'utf8');
const block = /(<!-- portfolio-visitors:start -->)[\s\S]*?(<!-- portfolio-visitors:end -->)/;
if (!block.test(html)) throw new Error('The visitor count block is missing from the portfolio footer.');

const label = new Intl.NumberFormat('en-SG').format(visitors);
const updated = html.replace(block, (_, start, end) => [
  start,
  `        <p class="footer-visitors">All time <span aria-hidden="true">→</span> <span class="footer-visitor-total">${label} visitor${visitors === 1 ? '' : 's'}</span></p>`,
  `        ${end}`,
].join('\n'));
if (html !== updated) writeFileSync(indexPath, updated);
console.log(`${label} all-time production visitors.`);

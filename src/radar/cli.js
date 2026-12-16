// npm run radar                        one radar check (new jobs + Telegram alert), then exit
// npm run radar:rescan                 refetch everything and re-apply the current radar filters (no alerts)
// npm run radar:import -- <file.json>  add jobs from an Instahyre opportunities JSON you saved yourself (no alerts)
import fs from 'node:fs';
import { runRadar } from './run.js';
import { importJobs } from './importers.js';

const a = process.argv;
if (a.includes('--import')) {
  const file = a[a.indexOf('--import') + 1];
  if (!file) throw new Error('usage: npm run radar:import -- path/to/instahyre.json');
  console.log(await importJobs('instahyre', fs.readFileSync(file, 'utf8'), { applyFilters: a.includes('--filter'), notify: !a.includes('--quiet') }));
} else {
  console.log(await runRadar(a.includes('--rescan') ? 'rescan' : 'check'));
}

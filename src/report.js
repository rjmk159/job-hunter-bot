// Prints the current open matches and the career sites you need to check by hand.
import { loadState } from './store.js';
import { getCompanies } from './companies.js';
const companies = getCompanies();

const state = loadState();
const open = Object.values(state.jobs)
  .filter((j) => j.status === 'open')
  .sort((a, b) => b.fit - a.fit);

console.log(`\nOpen matching roles: ${open.length}\n`);
for (const j of open) {
  console.log(`[${'★'.repeat(j.fit)}] ${j.company} — ${j.title}`);
  console.log(`      ${j.location}${j.remote ? ' (remote)' : ''} | first seen ${j.firstSeen.slice(0, 10)}`);
  console.log(`      ${j.url}`);
}

const manual = companies.filter((c) => c.system === 'manual');
console.log(`\nCareer sites the bot cannot read (check these yourself): ${manual.length}`);
for (const c of manual) console.log(`  ${c.name}: ${c.id}`);

const notFound = Object.entries(state.discovery).filter(([, v]) => !v.system).map(([n]) => n);
if (notFound.length) {
  console.log(`\nNo readable job board found for ${notFound.length} companies. Their own career sites:`);
  for (const n of notFound) console.log(`  ${n}: https://www.google.com/search?q=${encodeURIComponent(n + ' careers jobs')}`);
}
const last = state.runs?.at(-1);
if (last) console.log(`\nLast run: ${last.at}`);

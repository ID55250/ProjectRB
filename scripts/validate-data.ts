import { formerClubs, loadGameData, validateGameData } from '../src/data/index.ts';
import { CLUB_MIN_FORMER } from '../src/shared/modes.ts';

const data = loadGameData();
const errors = validateGameData(data);
const honours = ['PL', 'LL', 'BL', 'SA', 'CL', 'WC', 'EU'] as const;
console.log(`snapshot: ${data.catalog.stats.snapshot}  players: ${data.players.length}  clubs: ${data.clubs.length}  managers: ${data.managers.length}  moments: ${data.moments.length}`);
console.log(`icons: ${data.players.filter((p) => p.icon).length}  club-guesser eligible: ${data.players.filter((p) => formerClubs(p).length >= CLUB_MIN_FORMER).length}`);
console.log(honours.map((h) => `${h}: ${data.players.filter((p) => p.honours.includes(h)).length}`).join('  '));
console.log(`catalog version ${data.catalog.version}, ${JSON.stringify(data.catalog).length} bytes`);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log('data OK');

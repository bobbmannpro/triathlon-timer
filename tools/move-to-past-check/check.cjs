// Compile index.html's babel block, and test the Move to past lock rule.
const fs = require('fs'); const Babel = require(process.env.BABEL || '@babel/standalone');
const html = fs.readFileSync(process.argv[2], 'utf8');
const blocks = [...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
blocks.forEach(b => Babel.transform(b, { presets: ['react'] })); console.log('compiled', blocks.length, 'babel block(s)');
// Pull the lock lines out of the source so the test runs the real code.
const src = html.slice(html.indexOf('const upAt = r.endsAt'), html.indexOf('return <button onClick={() => { if (!locked)'));
const lock = new Function('r', 'Date', src + 'return { locked, wait };');
const at = s => new Date(s).getTime();
const NOW = at('2026-12-17T15:00:00');
const D = { now: () => NOW }; const FakeDate = function (x) { return new Date(x); }; FakeDate.now = () => NOW;
const cases = [
  ['challenge ending Jan 31 (Endurance)', { endsAt: at('2027-01-31T23:59:59'), startsAt: at('2027-01-01T00:00'), isPast: false }, true, 'after Jan 31'],
  ['challenge that ended Dec 10', { endsAt: at('2026-12-10T23:59:59'), startsAt: at('2026-12-01T00:00'), isPast: false }, false, ''],
  ['race on Dec 20', { endsAt: null, startsAt: at('2026-12-20T08:00'), isPast: false }, true, 'on Dec 20'],
  ['race started earlier today', { endsAt: null, startsAt: at('2026-12-17T08:00'), isPast: false }, false, ''],
  ['no date set', { endsAt: null, startsAt: null, isPast: false }, false, ''],
  ['already in Past with a future date (Back stays open)', { endsAt: at('2027-01-31T23:59:59'), startsAt: null, isPast: true }, false, ''],
];
let bad = 0;
for (const [name, r, wantLocked, wantWait] of cases) {
  const g = lock(r, FakeDate); const ok = g.locked === wantLocked && g.wait === wantWait;
  if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(g));
}
process.exit(bad ? 1 : 0);

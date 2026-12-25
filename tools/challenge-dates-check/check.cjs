// Checks the challenge date helpers and the file sport reader from index.html in
// several time zones. Run: for z in America/Chicago America/New_York America/Los_Angeles Asia/Tokyo; do TZ=$z node tools/challenge-dates-check/check.cjs index.html; done
const fs = require('fs'); const src = fs.readFileSync(process.argv[2] || 'index.html', 'utf8');
const grab = name => { const i = src.indexOf('function ' + name + '('); const j = src.indexOf('\n      }', i); const one = src.indexOf('\n', i);
  const line = src.slice(i, one); return line.trim().endsWith('}') && !line.includes('{\n') && (line.match(/{/g) || []).length === (line.match(/}/g) || []).length ? line : src.slice(i, j + 8); };
const code = ['chDay', 'chDayD', 'chBefore', 'actSport'].map(grab).join('\n');
const f = new Function(code + '; return { chDay, chDayD, chBefore, actSport };')();
const c = { startDate: '2027-01-01', endDate: '2027-01-31', startAt: 1798783200000, endAt: 1801461599999 };
const tz = process.env.TZ || 'local'; let bad = 0;
const ok = (name, got, want) => { const p = got === want; if (!p) bad++; console.log((p ? 'PASS' : 'FAIL') + ' [' + tz + '] ' + name + ' -> ' + JSON.stringify(got) + (p ? '' : ' (want ' + JSON.stringify(want) + ')')); };
ok('first day label', f.chDayD(c.startDate, c.startAt), 'Jan 1');
ok('last day label', f.chDayD(c.endDate, c.endAt), 'Jan 31');
// a workout at 12:30 AM on Jan 1 in the athlete's own zone is not "before the start"
const local1230 = new Date(2027, 0, 1, 0, 30).getTime();
ok('12:30 AM Jan 1 local counts', f.chBefore(c, local1230), false);
ok('11 PM Dec 31 local is before', f.chBefore(c, new Date(2026, 11, 31, 23, 0).getTime()), true);
ok('noon Jan 15 local counts', f.chBefore(c, new Date(2027, 0, 15, 12).getTime()), false);
// whatever chBefore lets through must also pass the database rule: at >= startAt - 1 day
ok('rules allow 12:30 AM Jan 1 local', local1230 >= c.startAt - 86400000, true);
ok('walk file', f.actSport('walking'), 'walk');
ok('hike file', f.actSport('hiking'), 'walk');
ok('treadmill run', f.actSport('treadmill_running'), 'run');
ok('run', f.actSport('running'), 'run');
ok('ride', f.actSport('cycling'), 'bike');
ok('swim', f.actSport('lap_swimming'), 'swim');
process.exit(bad ? 1 : 0);

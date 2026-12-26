const day = 86400000;
const offset = 8 * 3600000;

// Day 1 is the incident's Malaysian calendar date. External proceedings
// extend school resolution only. PPD/JPN updates remain visible throughout.
export function monitor(occurredAt, events, closedAt, now = Date.now()) {
  const start = Math.floor((+new Date(occurredAt) + offset) / day) * day - offset;
  const milestones = [1,3,7].map(n => {
    const due = start + n * day;
    const report = events.find(e => e.kind === 'report' && e.details.day === n);
    const sent = report && Date.parse(report.details.sentAt + '+08:00');
    const status = report ? (sent >= due ? 'Dihantar lewat' : 'Dihantar')
      : now >= due ? 'Lewat' : now >= due-day ? 'Hari ini' : 'Akan datang';
    return {day:n, due:new Date(due-1), status};
  });
  const end = closedAt ? +new Date(closedAt) : now;
  let paused = null, excluded = 0;
  for (const event of events) {
    const at = +new Date(event.recordedAt);
    if (at > end) break;
    if (event.kind === 'pause') paused = at;
    if (event.kind === 'resume' && paused !== null) {
      excluded += at-paused;
      paused = null;
    }
  }
  if (paused !== null) excluded += end-paused;
  const due = start + 7*day + excluded;
  const resolution = closedAt ? (end >= due ? 'Selesai lewat' : 'Selesai') :
    end >= due ? 'Lewat' : paused !== null ? 'Proses luar' : 'Terbuka';
  return {milestones,resolution,due:new Date(due-1),paused:paused!==null,excluded};
}

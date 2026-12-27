export function getBallBadge(ball) {
  if (ball.isWicket) {
    return { label: 'W', cls: 'bg-red-600 text-white ring-1 ring-red-700/20' };
  }
  if (ball.extraType === 'WD' || ball.extraType === 'NB' || ball.extraType === 'LB' || ball.extraType === 'B') {
    return {
      label: ball.extraType,
      cls: 'bg-amber-500 text-white ring-1 ring-amber-600/20',
    };
  }
  if (ball.runs === 6) {
    return { label: '6', cls: 'bg-indigo-600 text-white ring-1 ring-indigo-700/20' };
  }
  if (ball.runs === 4) {
    return { label: '4', cls: 'bg-emerald-600 text-white ring-1 ring-emerald-700/20' };
  }
  if (ball.runs >= 1 && ball.runs <= 3) {
    return { label: String(ball.runs), cls: 'bg-sky-600 text-white ring-1 ring-sky-700/20' };
  }
  return { label: '0', cls: 'bg-slate-200 text-slate-700' };
}

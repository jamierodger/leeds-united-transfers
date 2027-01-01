// Credibility: how well sourced a link is (0-100), not the odds of it happening.
// Heat: how much it is being reported right now, compared with three days ago.
import { reliability, squadNo, norm, isContract } from './extract.mjs';
import { ageOn } from './players.mjs';
import { instagramFor } from './socials.mjs';
import { looksUs } from './club.mjs';
const DAY = 864e5, HALF = 3 * DAY;
// Opinion, pundit chat and "what if" pieces count for little. "Report" with no source named counts for less than a named one.
const KIND = { opinion: 0.3, chat: 0.35, if: 0.35 };
const weight = r => reliability(r.origin) * (r.origin === r.source ? 1 : 0.92) * (KIND[r.kind] ?? (r.opinion ? 0.3 : 1)) * (r.vague ? 0.8 : 1);
// Old news fades: full strength for three weeks, then half as strong every 45 days.
const aged = (r, now) => now ? 0.5 ** (Math.max(0, (now - new Date(r.date)) / DAY - 21) / 45) : 1;
const talk = r => r.opinion || r.kind === 'chat' || r.kind === 'if';
export function credibility(reports, now) {
  if (reports.some(r => r.stage === 'Confirmed')) return { score: 100, label: 'Confirmed', why: ['Announced by the club'] };
  const doneBy = [...new Set(reports.filter(r => r.done && reliability(r.origin) >= 0.7).map(r => r.origin))];
  if (doneBy.length > 1) return { score: 95, label: 'Near certain', why: [`Reported as done by ${doneBy.slice(0, 3).join(' and ')}`] };
  const best = new Map(); for (const r of reports) best.set(r.origin, Math.max(best.get(r.origin) || 0, weight(r) * aged(r, now)));
  let miss = 1; for (const w of best.values()) miss *= 1 - 0.7 * w;
  let s = 100 * (1 - miss);
  const days = new Set(reports.map(r => r.date.slice(0, 10))), ts = reports.map(r => +new Date(r.date)), span = (Math.max(...ts) - Math.min(...ts)) / DAY;
  const top = [...best].sort((a, b) => b[1] - a[1])[0], why = [`${best.size} original source${best.size > 1 ? 's' : ''}, strongest: ${top[0]}`];
  if (days.size >= 3 && span >= 7) { s += 6; why.push(`Repeated on ${days.size} days over ${Math.round(span)} days`); }
  const latest = [...reports].sort((a, b) => b.date.localeCompare(a.date)), recent = latest.filter(r => +new Date(latest[0].date) - new Date(r.date) < 14 * DAY);
  const adv = recent.find(r => !r.denied && !talk(r) && ['Medical', 'Deal agreed'].includes(r.stage)); if (adv) { s += 10; why.push(`Reported stage: ${adv.stage.toLowerCase()}`); }
  // Shut down: the last solid word is that he is staying put or going elsewhere. Anything newer that says otherwise reopens it.
  // It takes someone at least as reliable, and not just repeating the same outlet. Until then a denial stands for a month.
  const since = d => latest.filter(r => r.date > d.date && !(r.origin === d.origin && r.source !== r.origin) && !r.denied && !talk(r) && reliability(r.origin) >= reliability(d.origin));
  const denials = latest.filter(r => r.denied && !talk(r)), holds = d => !since(d).length && new Date(latest[0].date) - new Date(d.date) < 30 * DAY;
  const shut = denials.find(holds) ?? denials[0], after = shut ? since(shut) : [];
  const over = shut && !after.length && ['staying', 'elsewhere'].includes(shut.why) && recent.includes(shut);
  if (over) { s = Math.min(s * 0.25, 12); why.push(shut.why === 'staying' ? `${shut.origin} says he is staying where he is` : `${shut.origin} says he is going to another club`); }
  else if (shut && (recent.includes(shut) || holds(shut))) { const no = ['no-plan', 'not-for-sale'].includes(shut.why); s *= no ? 0.3 : 0.55; why.push(no ? `${shut.origin} reports no plan for this to happen` : 'Someone involved has denied or played it down'); }
  if (reports.every(talk)) why.push('Only opinion or pundit talk, so scored low');
  else if (now && now - new Date(latest[0].date) > 21 * DAY) why.push('Nothing new for over three weeks, so the score is fading');
  s = Math.round(Math.max(3, Math.min(95, s)));
  return { score: s, label: over ? 'Looks over' : s < 25 ? 'Long shot' : s < 45 ? 'Rumour' : s < 65 ? 'Credible' : s < 85 ? 'Strong' : 'Near certain', why };
}
export function heat(reports, now) {
  const seen = new Map(); for (const r of reports) { const k = r.source + r.origin + r.date.slice(0, 10); if (!seen.has(k)) seen.set(k, r); }
  const at = t => [...seen.values()].reduce((a, r) => { const age = t - new Date(r.date); return age < 0 ? a : a + (0.4 + weight(r)) * 0.5 ** (age / HALF); }, 0);
  const cur = at(now), prev = at(now - 3 * DAY), ts = reports.map(r => +new Date(r.date)), first = Math.min(...ts), last = Math.max(...ts);
  const trend = now - last > 10 * DAY ? 'quiet' : now - first < 3 * DAY ? 'new' : cur > prev * 1.25 ? 'hotter' : cur < prev * 0.75 ? 'colder' : 'steady';
  return { heat: +cur.toFixed(2), trend, days: Array.from({ length: 14 }, (_, i) => { const end = now - (13 - i) * DAY; return reports.filter(r => { const t = +new Date(r.date); return t <= end && t > end - DAY; }).length; }) };
}
export function build(state, now) {
  const by = new Map();
  for (const r of state.reports) for (const p of r.players) { if (!by.has(p.id)) by.set(p.id, []); by.get(p.id).push({ ...r, ...p, players: undefined }); }
  const players = [...by].map(([id, reps]) => {
    reps.sort((a, b) => b.date.localeCompare(a.date));
    const info = state.players[id] || { name: id }, tally = {}, move = (state.moves || []).find(m => norm(m.name) === norm(info.name));
    let done = null;
    if (move) { // once a move is complete, only newer stories count as a live link
      const later = reps.filter(r => !r.done && new Date(r.date) > +new Date(move.date) + DAY);
      if (later.length) reps = later; else { if (now - new Date(move.date) > 14 * DAY) return null; done = { type: move.type, club: move.club, date: move.date }; }
    }
    for (const r of reps) if (r.club) tally[r.club] = (tally[r.club] || 0) + weight(r);
    const order = ['Confirmed', 'Reported done', 'Medical', 'Deal agreed', 'Bid', 'Contract talks', 'Talks', 'Interest'], recent = reps.filter(r => new Date(reps[0].date) - new Date(r.date) < 14 * DAY);
    return { id, name: info.name, done, dir: reps[0].dir, no: reps[0].dir !== 'in' ? squadNo(info.name) : null, ...(reps[0].dir === 'stay' && { loanFrom: reps[0].club }), clubs: reps[0].dir === 'in' && info.club && !looksUs(info.club) ? [info.club] : Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]),
      age: ageOn(info.dob, now), nat: info.nat || null, pos: info.pos || null, stats: info.stats || null, wiki: info.wiki || null, verified: !!info.wiki || !!info.known,
      stage: order.find(s => (recent.some(r => !talk(r)) ? recent.filter(r => !talk(r)) : recent).some(r => r.stage === s)),
      firm: reps[0].dir === 'in' && info.club && !looksUs(info.club) ? [info.club] : [...new Set(reps.filter(r => r.club && !talk(r)).map(r => r.club))].slice(0, 3), cred: credibility(reps, now), ...heat(reps, now), first: reps.at(-1).date, last: reps[0].date,
      reports: reps.map(({ title, url, source, origin, date, note, kind }) => ({ title, url, source, origin, date, ...(note && { note }), ...(kind && kind !== 'report' && { kind }) })) };
  }).filter(Boolean).sort((a, b) => b.heat - a.heat);
  // The newest 150, plus older kit news: leaks are rare and build up over a season.
  const news = state.reports.filter(r => !r.players.length || isContract(r)).sort((a, b) => b.date.localeCompare(a.date)).filter((r, i) => i < 150 || r.category === 'Kits').map(({ title, url, source, origin, date, category, players, about, note, unsure }) => ({ title, url, source, origin, date, category, ...(note && { note }), ...(unsure && { unsure: true }), ...(isContract({ title, url }) && { contract: true }), ...((players.length || about?.length) && { who: [...players.map(p => p.id), ...(about || [])] }) }));
  const squad = Object.entries(state.book || {}).filter(([, e]) => e.status !== 'left').map(([k, e]) => { const i = state.players[e.id] || Object.values(state.players).find(p => norm(p.name) === k) || {};
    return { name: e.name, no: e.status === 'here' ? e.no : null, pos: e.pos, out: e.status === 'loan-out', club: e.club, until: e.until, loanFrom: e.loanFrom, age: ageOn(i.dob, now), nat: i.nat || null, stats: i.stats || null, wiki: i.wiki || null, ig: instagramFor(e, state, now), link: players.find(p => norm(p.name) === norm(i.name || e.name))?.id || null }; })
    .sort((a, b) => (a.no ?? 999) - (b.no ?? 999) || a.name.localeCompare(b.name));
  return { squad, moves: (state.moves || []).slice(0, 15), updated: state.updated, seeded: !!state.seeded, players, news, sources: state.sources };
}

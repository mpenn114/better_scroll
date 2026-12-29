// Parsing and ranking for the feed behind bbc.co.uk/sport/{football,cricket}/scores-fixtures.
// It is unofficial and undocumented, so every field is treated as possibly missing or changed.

export type Sport = 'football' | 'cricket';
export const SPORTS: Sport[] = ['football', 'cricket'];
/** pre: not started. live: in play, or a short interval. break: stumps. off: postponed, abandoned and the like. */
export type Phase = 'pre' | 'live' | 'break' | 'done' | 'off';
export interface Star { id: string; name: string }

export interface Side {
  id: string;
  name: string;
  short: string;
  score: string; // '' before play; cricket: "228 & 233-4"
  overs: string; // cricket, latest innings
  pens: string;
  scorers: string[];
}

export interface Match {
  id: string;
  sport: Sport;
  comp: Star;
  slug: string; // competition slug from its urn
  title: string; // cricket: "… - 3rd Test"
  start: number; // epoch ms
  timeKnown: boolean;
  first: string; // local dates covered, YYYY-MM-DD
  last: string;
  day: string; // "Day 3 of 4"
  phase: Phase;
  label: string; // short: "73'", "HT", "FT", "Stumps"; '' before the start
  state: string; // spoken form of the label
  note: string; // result or match state, penalties, aggregate
  home: Side;
  away: Side;
  url: string;
}

const BBC = 'https://www.bbc.co.uk';

export const fixturesUrl = (sport: Sport, date?: string) => `${BBC}/sport/${sport}/scores-fixtures${date ? `/${date}` : ''}`;

export function localDate(t: number | Date): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localDate(d);
}

/**
 * A multi-day match is listed under only some of its dates (in practice today, or the day play
 * last happened), so cricket is asked for a window around the day and filtered afterwards.
 */
export const WINDOW = 4;

export function apiUrl(sport: Sport, date: string, today: string, windowed = sport === 'cricket'): string {
  const q = new URLSearchParams({
    selectedStartDate: windowed ? addDays(date, -WINDOW) : date,
    selectedEndDate: windowed ? addDays(date, WINDOW) : date,
    todayDate: today,
    urn: `urn:bbc:sportsdata:${sport}:tournament-collection:collated`,
  });
  return `https://web-cdn.api.bbci.co.uk/wc-poll-data/container/sport-data-scores-fixtures?${q}`;
}

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Obj) : {});
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const str = (x: unknown): string => (typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : '');

const PATH = /^\/sport\/[a-z0-9/-]+$/i;
const bbcPath = (x: unknown) => (PATH.test(str(x)) ? BBC + str(x) : '');

const PHASES: Record<string, Phase> = {
  PreEvent: 'pre', Delayed: 'off', MidEvent: 'live', Intermission: 'live', InPlay: 'live', Lunch: 'live', Tea: 'live',
  Dinner: 'live', StrategicTimeout: 'live', ScheduledBreak: 'break', PostEvent: 'done', Postponed: 'off',
  Cancelled: 'off', Abandoned: 'off', Suspended: 'off',
};

/** Scorers and dismissals: "Calvert-Lewin 5' pen, 80'". */
function scorers(actions: unknown): string[] {
  return arr(actions).flatMap((a) => {
    const player = obj(a);
    const name = str(player.playerName);
    const red = player.actionType === 'card';
    const times = arr(player.actions).flatMap((x) => {
      const act = obj(x);
      const at = str(obj(act.timeLabel).value);
      const type = str(act.type);
      if (red) return type === 'Red Card' || type === 'Two Yellow Cards' ? [`${at} red card`] : [];
      return [type === 'Penalty' ? `${at} pen` : type === 'Own Goal' ? `${at} og` : at];
    });
    return name && times.length ? [`${name} ${times.join(', ')}`] : [];
  });
}

function footballSide(x: unknown, played: boolean): Side | null {
  const s = obj(x);
  const name = str(s.fullName) || str(s.shortName);
  if (!name) return null;
  return {
    id: str(s.urn) || `football:team:${name}`, name, short: str(s.shortName) || name,
    score: played ? str(s.score) : '', overs: '', pens: played ? str(obj(s.runningScores).penaltyShootout) : '',
    scorers: played ? scorers(s.actions) : [],
  };
}

function football(e: Obj, date: string): Match | null {
  const status = str(e.status);
  const phase: Phase | undefined = PHASES[status];
  const start = Date.parse(str(e.startDateTime));
  if (!phase || !Number.isFinite(start)) return null;
  const played = phase === 'live' || phase === 'done' || status === 'Suspended';
  const home = footballSide(e.home, played);
  const away = footballSide(e.away, played);
  if (!home || !away) return null;
  const t = obj(e.tournament);
  const period = obj(e.periodLabel);
  let label = str(period.value);
  let state = str(period.accessible) || label;
  if (phase === 'pre') label = state = '';
  else if (phase === 'off') label = state = status;
  else if (label === 'PENS') label = 'Pens';
  if (phase === 'live' && !label) label = state = 'Live';
  if (phase === 'done' && !label) label = state = 'FT';

  const notes: string[] = [];
  if (home.pens && away.pens) {
    const lead = Number(home.pens) - Number(away.pens);
    notes.push(lead && phase === 'done'
      ? `${(lead > 0 ? home : away).short} win ${Math.max(+home.pens, +away.pens)}-${Math.min(+home.pens, +away.pens)} on penalties`
      : `Penalties ${home.pens}-${away.pens}`);
  }
  const aggHome = str(obj(obj(e.home).runningScores).aggregate);
  const aggAway = str(obj(obj(e.away).runningScores).aggregate);
  if (aggHome && aggAway) notes.push(`Aggregate ${aggHome}-${aggAway}`);

  const tipo = str(e.tipoTopicId);
  const urn = str(t.urn);
  return {
    id: str(e.id) || `${home.name}-${away.name}-${start}`, sport: 'football',
    comp: { id: urn || `football:${str(t.name)}`, name: str(t.disambiguatedName) || str(t.name) || 'Football' },
    slug: urn.split(':').pop() ?? '', title: str(obj(e.stage).name), start,
    timeKnown: obj(e.time).timeCertainty !== false, first: localDate(start), last: localDate(start), day: '',
    phase, label, state, note: notes.join(' · '), home, away,
    url: bbcPath(e.onwardJourneyLink) || (/^[a-z0-9]+$/i.test(tipo) ? `${BBC}/sport/football/live/${tipo}` : fixturesUrl('football', date)),
  };
}

function innings(x: unknown) {
  const list = arr(x).map(obj).filter((i) => str(i.runs) !== '')
    .sort((a, b) => Number(a.inningsNumber) - Number(b.inningsNumber));
  const score = list.map((i) => {
    const wickets = str(i.wickets);
    const all = i.isAllOut === true || wickets === '10' || !wickets;
    return `${str(i.runs)}${all ? '' : `-${wickets}`}${i.isDeclared === true ? 'd' : ''}`;
  }).join(' & ');
  return { score, overs: str(list[list.length - 1]?.overs).replace(/\.0$/, '') };
}

function cricketSide(x: unknown): Side | null {
  const s = obj(x);
  const name = str(s.name) || str(s.shortName);
  if (!name) return null;
  return { id: str(s.urn) || `cricket:team:${name}`, name, short: str(s.shortName) || name, ...innings(s.innings), pens: '', scorers: [] };
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

function cricket(e: Obj, date: string): Match | null {
  const status = str(e.status);
  const phase: Phase | undefined = PHASES[status];
  const start = Date.parse(str(e.startDateTime));
  const p = obj(e.participants);
  const home = cricketSide(p.homeTeam);
  const away = cricketSide(p.awayTeam);
  if (!phase || !Number.isFinite(start) || !home || !away) return null;
  const t = obj(e.tournament);
  const days = obj(e.matchDateSummary);
  // One-day games go by the local date they start; longer ones by the dates the BBC gives.
  const multi = isDate(str(days.startDate)) && isDate(str(days.endDate)) && str(days.startDate) < str(days.endDate);
  // A match won early was not played on its remaining scheduled days.
  const finalDay = Number(/^Day (\d+)/.exec(str(days.matchDay))?.[1]);
  const scheduled = str(days.endDate);
  const played = multi && status === 'PostEvent' && finalDay ? addDays(str(days.startDate), finalDay - 1) : scheduled;
  const summary = obj(e.matchSummary);
  let note = str(summary.resultString);
  if (/^(win|won)\b/.test(note) && str(summary.winnerTeamName)) note = `${str(summary.winnerTeamName)} ${note}`;
  if (phase === 'pre' && /toss/i.test(note)) note = '';
  const label =
    phase === 'pre' ? '' : status === 'InPlay' || status === 'MidEvent' ? 'Live' : status === 'StrategicTimeout' ? 'Time-out'
    : status === 'ScheduledBreak' ? (multi ? 'Stumps' : 'Break') : status === 'PostEvent' ? 'Result'
    : status === 'Suspended' ? 'Delay' : status;
  const urn = str(t.urn);
  return {
    id: str(e.id) || `${home.name}-${away.name}-${start}`, sport: 'cricket',
    comp: { id: urn || `cricket:${str(t.name)}`, name: str(t.name) || str(e.tournamentName) || 'Cricket' },
    slug: urn.split(':').pop() ?? '',
    title: str(e.tournamentDescriptionLabel).split(' - ').slice(1).join(' - '), start, timeKnown: true,
    first: multi ? str(days.startDate) : localDate(start), last: multi ? (played < scheduled ? played : scheduled) : localDate(start),
    day: multi ? str(days.matchDay) : '', phase, label,
    state: status === 'PostEvent' ? 'Finished' : status === 'InPlay' ? 'In play' : label, note, home, away,
    url: bbcPath(e.conciseViewScorecardLinkUrl) || fixturesUrl('cricket', date),
  };
}

/** The matches on `date`, or null when the response no longer looks like scores. */
export function parse(sport: Sport, json: unknown, date: string): Match[] | null {
  const groups = obj(json).eventGroups;
  if (!Array.isArray(groups)) return null;
  const events = groups.flatMap((g) => arr(obj(g).secondaryGroups).flatMap((s) => arr(obj(s).events)));
  const out = new Map<string, Match>();
  let read = 0;
  for (const e of events) {
    let m: Match | null = null;
    try {
      m = (sport === 'football' ? football : cricket)(obj(e), date);
    } catch {
      // one odd event must not lose the rest
    }
    if (!m) continue;
    read++;
    // Football is asked for one day, and the BBC's idea of that day stands.
    if (sport === 'football' || (m.first <= date && date <= m.last)) out.set(m.id, m);
  }
  return events.length && !read ? null : [...out.values()];
}

// ---- ranking ------------------------------------------------------------------------------

const england = (m: Match) =>
  [m.home, m.away].reduce((best, s) => Math.max(best, /(:|^)england$|^England$/i.test(s.id) || s.name === 'England' ? 100 : s.name === 'England Women' ? 85 : 0), 0);

const FOOTBALL: [RegExp, number][] = [
  [/^premier-league$/, 70], [/^champions-league$/, 68], [/^fa-cup$/, 66], [/^league-cup$/, 62],
  [/^europa-league$/, 56], [/^europa-conference-league$/, 46],
  [/^(world-cup|european-championship)/, 80], [/^nations-league$/, 50],
  [/^(international-friendlies|world-cup-qualif|euro.*qualif)/, 32], [/^womens-(champions-league|super-league|world-cup|euro)$|^fa-womens-cup$/, 22],
  [/^(asian-cup|african-cup-of-nations|copa-america)$/, 24],
];

/** How much a match matters unprompted; 0 keeps it out of the strip. */
export function weight(m: Match): number {
  if (m.sport === 'football') {
    const youth = /under-\d|u\d\d/i.test(`${m.slug} ${m.comp.name}`);
    if (youth) return 0;
    const base = FOOTBALL.find(([re]) => re.test(m.slug))?.[1] ?? (/world cup|euro 20|international/i.test(m.comp.name) ? 30 : 0);
    const e = england(m);
    if (e && /international|nations|world|euro/.test(`${m.slug} ${m.comp.name.toLowerCase()}`) && !/club/i.test(m.comp.name)) return e;
    if (base) return base;
    return m.slug === 'championship' && m.phase === 'live' ? 40 : 0;
  }
  const name = `${m.slug} ${m.comp.name}`.toLowerCase();
  if (/youth|under-\d|unofficial/.test(name)) return 0;
  if (/international|world.?cup|champions.?trophy|ashes/.test(name) && !/league|emirates-international/.test(name))
    return england(m) || (/women/.test(name) ? 45 : 60);
  if (/hundred|blast|county|vitality|metro bank|one-day cup/.test(name)) return 55;
  if (/indian.premier|\bipl\b/.test(name)) return 40;
  if (/big bash|australia-twenty20/.test(name)) return 20;
  return 0;
}

export const starred = (m: Match, stars: ReadonlySet<string>) => stars.has(m.comp.id) || stars.has(m.home.id) || stars.has(m.away.id);

const PHASE_ORDER: Record<Phase, number> = { live: 0, pre: 1, break: 1, done: 1, off: 2 };

/** Starred, then live, then by weight and time. */
export function order(stars: ReadonlySet<string>) {
  return (a: Match, b: Match) =>
    Number(starred(b, stars)) - Number(starred(a, stars)) ||
    PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase] ||
    weight(b) - weight(a) || a.start - b.start || a.home.name.localeCompare(b.home.name);
}

export const STRIP_MAX = 12;

export const stripMatches = (matches: Match[], stars: ReadonlySet<string>) =>
  matches.filter((m) => starred(m, stars) || (weight(m) > 0 && (m.phase !== 'off' || weight(m) >= 60))).sort(order(stars)).slice(0, STRIP_MAX);

/** Competitions in the order their best match would come. */
export function byCompetition(matches: Match[], stars: ReadonlySet<string>): { comp: Star; matches: Match[] }[] {
  const groups = new Map<string, { comp: Star; matches: Match[] }>();
  for (const m of matches) {
    const g = groups.get(m.comp.id) ?? { comp: m.comp, matches: [] };
    g.matches.push(m);
    groups.set(m.comp.id, g);
  }
  const rank = (g: { comp: Star; matches: Match[] }) =>
    (stars.has(g.comp.id) ? 2000 : g.matches.some((m) => starred(m, stars)) ? 1000 : 0) + Math.max(...g.matches.map(weight));
  const list = [...groups.values()].sort((a, b) => rank(b) - rank(a) || a.comp.name.localeCompare(b.comp.name));
  for (const g of list)
    g.matches.sort((a, b) => Number(starred(b, stars)) - Number(starred(a, stars)) || a.start - b.start || a.home.name.localeCompare(b.home.name));
  return list;
}

export const clock = (m: Match) =>
  m.timeKnown ? new Date(m.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'TBC';

/** One sentence for screen readers. */
export function spoken(m: Match): string {
  const side = (s: Side) => [s.name, s.score.replace(/-(?=\d+d?(\s|$))/g, m.sport === 'cricket' ? ' for ' : '-'), s.pens && `(${s.pens} penalties)`].filter(Boolean).join(' ');
  const when = m.phase === 'pre' ? `${m.sport === 'cricket' ? 'starts' : 'kick-off'} ${clock(m)}` : m.state;
  const goals = [...m.home.scorers, ...m.away.scorers].join(', ');
  return [`${side(m.home)}, ${side(m.away)}`, when, m.note, goals, m.comp.name].filter(Boolean).join('. ');
}

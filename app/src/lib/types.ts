// Contracts shared by the pipeline, generators and app. See docs/ARCHITECTURE.md.

export type Topic = 'football' | 'cricket' | 'chess' | 'ai' | 'tech' | 'stats' | 'ml' | 'politics' | 'spanish';

export interface FeedItem {
  id: string; // stable hash of canonical URL (arXiv id for papers)
  url: string;
  title: string;
  summary: string; // plain text (papers: abstract, may contain $tex$); may be ''
  source: string; // slug, e.g. 'bbc-football'
  sourceName: string;
  topic: Topic;
  kind: 'news' | 'paper' | 'blog' | 'discussion';
  authors?: string[];
  publishedAt: string; // ISO 8601 UTC
  firstSeen?: string; // ISO UTC, papers: when the pipeline first saw it; recency ranking uses publishedAt for news, firstSeen ?? publishedAt for papers
  image?: string;
  about?: Topic; // the interest behind an item filed elsewhere: 'football' for a football analytics paper (topic stats/ml), or the subject of a Spanish article
  lang?: string; // 'es' for Spanish articles; absent means English
  buzz: number; // 0..1 importance: cross-source coverage, points etc.
  alsoIn?: { sourceName: string; url: string }[];
  emb?: string; // base64 int8[embDim]
}
export interface Feed {
  version: 1;
  generatedAt: string;
  embVersion: string;
  embDim: number;
  items: FeedItem[];
}

export type LessonBlock =
  | { type: 'md'; text: string }
  | { type: 'quiz'; question: string; options: string[]; answer: number; explain: string }
  | { type: 'derivation'; title: string; text: string };
export interface Lesson {
  id: string; // '01-slug'
  title: string;
  summary: string;
  minutes: number;
  blocks: LessonBlock[];
  cards: { title: string; body: string }[];
}
export interface Course {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  level: string;
  order: number;
  prerequisites: string[];
  references: { text: string; url?: string }[];
  lessons: Lesson[];
}
export interface Courses { version: 1; hash: string; courses: Course[] }

/** Cells are always row-major indices: r * n + c. */
/** Three original problems in the style of a UK school maths challenge, easiest first. */
export interface ChallengePuzzle {
  questions: {
    id: string; // stable, e.g. 'digits-07'
    level: 1 | 2 | 3;
    prompt: string; // markdown + $tex$
    options?: string[]; // five choices (markdown + $tex$); absent when the answer is a whole number to type
    answer: number; // index into options, or the whole number itself
    hint: string; // markdown + $tex$
    solution: string; // markdown + $tex$
  }[];
}
/** Two short Python puzzles of different kinds. */
export interface CodePuzzle {
  rounds: {
    id: string;
    kind: 'output' | 'bug' | 'blank' | 'cost'; // what does it print | which line is wrong | fill ____ | running time
    title: string;
    prompt: string; // markdown + $tex$
    code: string; // Python 3, at most 14 lines of at most 44 characters
    options?: string[]; // four plain-text choices, shown in monospace; absent for 'bug'
    answer: number; // index into options; for 'bug', the 1-based line number
    explain: string; // markdown + $tex$
  }[];
}
/** Make the target from the numbers, each used at most once, with + - x / and whole positive steps. */
export interface TargetPuzzle {
  numbers: number[]; // six
  target: number; // 101 to 999, always reachable exactly
  solution: string[]; // steps, e.g. ['75 + 3 = 78', '78 × 8 = 624']
}
/** Guess one side's team sheet from a real match in the last 15 years. */
export interface LineupPuzzle {
  matchId: string;
  competition: string; // 'Champions League'
  stage?: string; // 'Final', 'Matchday 29'
  season: string; // '2018/19' or '2022' for tournaments
  date: string; // YYYY-MM-DD
  venue?: string;
  home: string;
  away: string;
  score: string; // '2-1', home first; with 'aet' / pens suffix when relevant
  side: 'home' | 'away'; // the team to guess
  formation?: string; // '4-3-3'
  players: LineupPlayer[]; // 11 starters (GK first, then back to front), then subs used in order of entry
}
export interface LineupPlayer {
  name: string; // display name, 'Mohamed Salah'
  accept: string[]; // normalised accepted answers (lower case, no accents): surname, full name, common name
  started: boolean;
  position: 'GK' | 'DF' | 'MF' | 'FW';
  x?: number; y?: number; // starters: pitch position 0..1 (x left to right, y own goal to opponent's)
  shirt?: number;
  minuteOn?: number; // subs
  nationality: string; // hint 1, national team at the time or main citizenship: 'Egypt'
  career: { club: string; from: string; to?: string }[]; // hint 2, senior clubs in order, years; no youth teams
  initials: string; // hint 3, 'M. S.'
}
export interface ChessPuzzle {
  id: string;
  fen: string; // position with the SOLVER to move (opponent's setup move already applied)
  lastMove?: string; // UCI of that setup move
  moves: string[]; // UCI, solver first, alternating
  rating: number;
  themes: string[];
}
export interface PosteriorPuzzle {
  rounds: PosteriorRound[]; // 3 rounds
}
export type PosteriorRound =
  | {
      type: 'interval'; // give a central 80% credible interval; scored by interval score vs the exact posterior
      prompt: string; // markdown + $tex$
      data: number[];
      dataLabel: string;
      min: number; max: number; step: number; // slider bounds
      lo: number; hi: number; // exact 10% and 90% posterior quantiles
      density: { x: number; y: number }[]; // posterior density for the reveal
      explain: string;
    }
  | {
      type: 'probability'; // give P(statement | data); quadratic scoring vs the exact answer
      prompt: string;
      data: number[];
      dataLabel: string;
      answer: number; // exact, 0..1
      explain: string;
    };

export interface DailyGames {
  date: string; // YYYY-MM-DD
  challenge: ChallengePuzzle;
  code: CodePuzzle;
  target: TargetPuzzle;
  lineup: LineupPuzzle;
  chess: ChessPuzzle;
  posterior: PosteriorPuzzle;
}
export interface Games { version: 1; generatedAt: string; days: DailyGames[] } // newest first
export type GameId = Exclude<keyof DailyGames, 'date'>;

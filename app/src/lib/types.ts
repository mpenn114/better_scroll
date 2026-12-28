// Contracts shared by the pipeline, generators and app. See docs/ARCHITECTURE.md.

export type Topic = 'football' | 'cricket' | 'chess' | 'ai' | 'tech' | 'stats' | 'ml' | 'politics';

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
export interface CrownsPuzzle { n: number; regions: number[]; solution: number[] /* column of crown, by row */ }
export interface DuoPuzzle {
  n: 6;
  givens: (0 | 1 | null)[];
  edges: { a: number; b: number; rel: '=' | 'x' }[];
  solution: (0 | 1)[];
}
export interface TrailPuzzle {
  n: number;
  numbers: { cell: number; k: number }[]; // k = 1..K; 1 is the start and K the end
  walls: { a: number; b: number }[]; // blocked adjacent pairs
  solution: number[]; // cells in visiting order
}
export interface SudokuPuzzle { givens: (number | null)[]; solution: number[] } // 6x6, boxes 2 rows x 3 cols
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
  crowns: CrownsPuzzle;
  duo: DuoPuzzle;
  trail: TrailPuzzle;
  sudoku: SudokuPuzzle;
  chess: ChessPuzzle;
  posterior: PosteriorPuzzle;
}
export interface Games { version: 1; generatedAt: string; days: DailyGames[] } // newest first
export type GameId = Exclude<keyof DailyGames, 'date'>;

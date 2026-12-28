import { memo, useState, type MouseEvent, type ReactNode } from 'react';
import { BookmarkIcon, ChevronIcon, CheckIcon, HeartIcon, LessIcon, MoreIcon, ShareIcon } from '../components/icons';
import { Motif } from '../games/art';
import { ago, TOPIC_NAMES, topicColour } from '../lib/format';
import { Markdown, MathText } from '../lib/Markdown';
import { openInApp } from '../lib/open';
import { arxivId, lessLike, openItem, record, toggleLike, toggleSave } from '../lib/store';
import type { FeedItem, GameId, Topic } from '../lib/types';
import type { GameStatus, Teaser } from './compose';
import { shareItem } from './share';

export type Variant = 'lead' | 'story' | 'compact' | 'paper';

export function Kicker({ topic, children }: { topic: Topic; children?: ReactNode }) {
  return (
    <p className="kicker">
      <b style={{ color: topicColour(topic) }}><i className="marker" style={{ background: topicColour(topic) }} />{TOPIC_NAMES[topic]}</b>
      {children && <span>{children}</span>}
    </p>
  );
}

function Picture({ src, className }: { src: string; className: string }) {
  const [bad, setBad] = useState(false);
  return bad ? null : (
    <img className={className} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />
  );
}

interface Props { item: FeedItem; variant: Variant; liked: boolean; saved: boolean; onMore?: (item: FeedItem) => void }

export const ItemCard = memo(function ItemCard({ item, variant, liked, saved, onMore }: Props) {
  const [expanded, setExpanded] = useState(false);
  const paper = variant === 'paper';
  const open = (e: MouseEvent) => {
    if (!(e.target as HTMLElement).closest('button, a')) void openItem(item);
  };
  const authors = item.authors ?? [];
  const title = (
    <h2>
      <button className="title-btn" onClick={() => void openItem(item)}>{paper ? <MathText text={item.title} /> : item.title}</button>
    </h2>
  );
  const like = (
    <button className="icon-btn like" aria-pressed={liked} aria-label="Like" onClick={() => toggleLike(item)}><HeartIcon filled={liked} /></button>
  );
  // Text-only feed items: like and overflow sit beside the headline; the rest is in the overflow sheet.
  const tight = variant === 'compact' && !!onMore;
  return (
    <article className={`card card-${variant}${tight ? ' card-tight' : ''}`} data-id={item.id} onClick={open}>
      {variant === 'lead' && item.image && <Picture className="lead-img" src={item.image} />}
      <Kicker topic={item.topic}>
        {item.sourceName} · <time dateTime={item.publishedAt}>{ago(item.publishedAt)}</time>
        {paper && item.url.includes('arxiv.org') && ' · Preprint'}
      </Kicker>
      {variant === 'story' && item.image ? (
        <div className="story-row">
          <div>{title}</div>
          <Picture className="thumb" src={item.image} />
        </div>
      ) : tight ? (
        <div className="tight-row">
          {title}
          <div className="actions">
            {like}
            <button className="icon-btn" aria-label="More options" onClick={() => onMore(item)}><MoreIcon /></button>
          </div>
        </div>
      ) : title}
      {paper && authors.length > 0 && (
        <p className="authors">{authors.slice(0, 4).join(', ')}{authors.length > 4 && ` and ${authors.length - 4} more`}</p>
      )}
      {paper && item.summary && (
        <>
          <p className={expanded ? 'abstract' : 'abstract clamp'}><MathText text={item.summary} /></p>
          <div className="paper-links">
            <button className="text-btn" aria-expanded={expanded}
              onClick={() => { if (!expanded) record(item, 'expand'); setExpanded(!expanded); }}>
              {expanded ? 'Show less' : 'More'}
            </button>
            {arxivId(item) && (
              <>
                <button className="text-btn" onClick={() => void openItem(item, 'pdf')}>PDF</button>
                <button className="text-btn" onClick={() => void openItem(item, 'abstract')}>Abstract page</button>
              </>
            )}
          </div>
        </>
      )}
      {!paper && variant !== 'compact' && item.summary && <p className="summary">{item.summary}</p>}
      {item.alsoIn?.length ? (
        <p className="also">
          Also in{' '}
          {item.alsoIn.slice(0, 3).map((a, i) => (
            <span key={a.url}>{i > 0 && ', '}<button className="link-btn" onClick={() => void openInApp(a.url, item.title)}>{a.sourceName}</button></span>
          ))}
        </p>
      ) : null}
      {!tight && <div className="actions">
        {like}
        <button className="icon-btn save" aria-pressed={saved} aria-label="Save" onClick={() => toggleSave(item)}><BookmarkIcon filled={saved} /></button>
        {onMore && <button className="icon-btn" aria-label="Less like this" onClick={() => lessLike(item)}><LessIcon /></button>}
        <span className="spacer" />
        <button className="icon-btn" aria-label="Share" onClick={() => { record(item, 'share'); void shareItem(item); }}><ShareIcon /></button>
        {onMore && <button className="icon-btn" aria-label="More options" onClick={() => onMore(item)}><MoreIcon /></button>}
      </div>}
    </article>
  );
});

export function CourseCard({ teaser, onOpen }: { teaser: Teaser; onOpen: () => void }) {
  return (
    <aside className="card teaser">
      <p className="eyebrow">From the course · {teaser.courseTitle}</p>
      <h2><Markdown text={teaser.title} inline /></h2>
      <Markdown text={teaser.body} />
      <button className="text-btn" onClick={onOpen}><span>Read “{teaser.lessonTitle}”</span><ChevronIcon size={16} /></button>
    </aside>
  );
}

const BLURB: Record<GameId, string> = {
  crowns: 'One crown in every row, column and region.',
  duo: 'Three of each shape, never three in a row.',
  trail: 'One path through every square, in order.',
  lineup: 'Name a side from a big match, starters and subs.',
  chess: 'Find the best line.',
  posterior: 'How well calibrated are you today?',
};

export function GameCard({ game, onOpen }: { game: GameStatus; onOpen: (id: GameId) => void }) {
  return (
    <aside className="card invite">
      <button onClick={() => onOpen(game.id)}>
        <Motif id={game.id} />
        <span className="invite-text">
          <span className="eyebrow">{game.done ? 'Solved today' : 'Today’s puzzle'}</span>
          <strong>{game.name}</strong>
          <span>{BLURB[game.id]}</span>
        </span>
        {game.done ? <CheckIcon /> : <ChevronIcon />}
      </button>
    </aside>
  );
}

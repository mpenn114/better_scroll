// One stroke weight (1.6) on a 24px grid.
import type { ReactNode } from 'react';

const icon = (paths: ReactNode) =>
  function Icon({ size = 20, filled = false }: { size?: number; filled?: boolean }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor"
        strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {paths}
      </svg>
    );
  };

export const FeedIcon = icon(<path d="M4 5h16M4 10h16M4 15h10M4 20h10" />);
export const LearnIcon = icon(<path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5Zm0 0v13" />);
export const PlayIcon = icon(<path d="M4 4h16v16H4zM4 12h16M12 4v16" />);
export const BibleIcon = icon(<path d="M6 3h13v18H7a2 2 0 0 1-2-2V4a1 1 0 0 1 1-1ZM5 19a2 2 0 0 1 2-2h12M12 6.5v7M9.5 9h5" />);
export const YouIcon = icon(<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-4 3.5-5.5 7-5.5s6.2 1.5 7 5.5" /></>);
export const LockIcon = icon(<path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z" />);
const THUMB = 'M7.5 10.5v9H4.5v-9ZM7.5 10.5 11 4c1.6 0 2.5 1.2 2.2 2.8L12.6 9.5h5.2a1.7 1.7 0 0 1 1.7 2.1l-1.6 6.5a1.8 1.8 0 0 1-1.7 1.4H7.5';
export const ThumbUpIcon = icon(<path d={THUMB} />);
export const ThumbDownIcon = icon(<path d={THUMB} transform="rotate(180 12 12)" />);
export const BookmarkIcon = icon(<path d="M6.5 4h11v16L12 16.2 6.5 20Z" />);
export const ShareIcon = icon(<path d="M12 15V4M8 7.5 12 3.5l4 4M6 12v7.5h12V12" />);
export const MoreIcon = icon(<path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="2.6" />);
export const BackIcon = icon(<path d="M19 12H5M11 6l-6 6 6 6" />);
export const CloseIcon = icon(<path d="m6 6 12 12M18 6 6 18" />);
export const RefreshIcon = icon(<><path d="M19 12a7 7 0 1 1-2.1-5" /><path d="M19 4v4h-4" /></>);
export const CheckIcon = icon(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const ChevronIcon = icon(<path d="m9 5 7 7-7 7" />);

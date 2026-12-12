import React from 'react';

const frame = (className = 'h-5 w-5') => className;

export const HomeMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M3.5 10.5L12 3.5l8.5 7v9.5H14.5v-6h-5v6H3.5v-9.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
  </svg>
);

export const AlertMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M6 16.5V10a6 6 0 0 1 12 0v6.5H6z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
    <path d="M10 18.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const GripMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="currentColor">
    <circle cx="9" cy="7" r="1.15" />
    <circle cx="15" cy="7" r="1.15" />
    <circle cx="9" cy="12" r="1.15" />
    <circle cx="15" cy="12" r="1.15" />
    <circle cx="9" cy="17" r="1.15" />
    <circle cx="15" cy="17" r="1.15" />
  </svg>
);

export const BoardMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <line x1="4" y1="6" x2="20" y2="6" stroke="currentColor" strokeWidth="1.5" />
    <line x1="4" y1="12" x2="20" y2="12" stroke="currentColor" strokeWidth="1.5" />
    <line x1="4" y1="18" x2="14" y2="18" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const GroupsMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <circle cx="8" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="16" cy="10" r="2.8" stroke="currentColor" strokeWidth="1.3" />
    <path d="M2.5 19.5c0-3.3 2.7-5.5 5.5-5.5s5.5 2.2 5.5 5.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M14.5 15.5c1.8-.2 4 1 4 4" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

export const MessagesMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <rect x="3" y="5.5" width="18" height="13" stroke="currentColor" strokeWidth="1.5" />
    <path d="M3.5 6.5l8.5 7 8.5-7" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="miter" />
  </svg>
);

export const UnreadMark = ({ className = 'h-4 w-4' }) => (
  <svg role="img" aria-label="Unread" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <rect x="7" y="7" width="10" height="10" className="fill-secondary stroke-secondary" strokeWidth="1" />
  </svg>
);

export const CloseMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <line x1="5.5" y1="5.5" x2="18.5" y2="18.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    <line x1="18.5" y1="5.5" x2="5.5" y2="18.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
  </svg>
);

export const LikeMark = ({ className = 'h-5 w-5', filled = false }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill={filled ? 'currentColor' : 'none'}>
    <path
      d="M12 20.2l-1.2-1.1C6 15.1 3 12.3 3 8.7 3 5.8 5.2 3.6 8.1 3.6c1.6 0 3.2.8 3.9 2 .7-1.2 2.3-2 3.9-2C18.8 3.6 21 5.8 21 8.7c0 3.6-3 6.4-7.8 10.4L12 20.2z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="miter"
    />
  </svg>
);

export const CommentMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M4 5h16v11H8.5L4 19.5V5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
  </svg>
);

export const MediaMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <rect x="3.5" y="5" width="17" height="14" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="8.5" cy="9.5" r="1.6" stroke="currentColor" strokeWidth="1.5" />
    <path d="M4 16.5l4.2-3.2 3 2.2 3.2-2.4L20 16.5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
  </svg>
);

export const GifMark = ({ className = 'h-5 w-8' }) => (
  <span
    aria-hidden="true"
    className={`inline-flex shrink-0 items-center justify-center border border-current px-space-xs font-mono text-caption uppercase leading-none tracking-normal ${frame(className)}`}
  >
    GIF
  </span>
);

export const CopyMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <rect x="8" y="8" width="11" height="12" stroke="currentColor" strokeWidth="1.5" />
    <path d="M6 16H5V4h11v2" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const PencilMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M14.5 5.5l4 4L8 20H4v-4L14.5 5.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
    <path d="M12.5 7.5l4 4" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const HeartMark = ({ className = 'h-4 w-4' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path
      d="M12 20.5l-1.3-1.18C5.8 14.9 2.5 11.9 2.5 8.1 2.5 5 4.9 2.6 8 2.6c1.74 0 3.41.81 4 2.09.59-1.28 2.26-2.09 4-2.09 3.1 0 5.5 2.4 5.5 5.5 0 3.8-3.3 6.8-8.2 11.22L12 20.5z"
      className="fill-secondary stroke-secondary"
      strokeWidth="1.5"
      fillOpacity="0.08"
    />
  </svg>
);

export const ExclaimMark = ({ className = 'h-4 w-4' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <rect x="10.8" y="4" width="2.4" height="10.5" className="fill-current" />
    <rect x="10.8" y="17.2" width="2.4" height="2.8" className="fill-current" />
  </svg>
);

export const ThumbsDownMark = ({ className = 'h-4 w-4' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M7 3h-3.5v10H7m0-10l9.5 0c1.2 0 2.2.9 2.3 2.1l.9 6c.1 1.3-.9 2.4-2.2 2.4H14v6c0 1.4-.9 2.5-2.2 2.5-.9 0-1.5-.6-1.7-1.4L7 13V3z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
  </svg>
);

export const QuestionMark = ({ className = 'h-4 w-4' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M8.5 7.5C8.5 5.5 10.1 4 12.2 4c2.2 0 3.8 1.4 3.8 3.3 0 1.8-1.2 2.7-2.4 3.6-1.1.8-1.6 1.7-1.6 3.1h2M12 17.5v2.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
  </svg>
);

export const CalendarMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <rect x="3.5" y="4.5" width="17" height="16" stroke="currentColor" strokeWidth="1.5" />
    <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" stroke="currentColor" strokeWidth="1.5" />
    <line x1="7.5" y1="2.5" x2="7.5" y2="5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    <line x1="16.5" y1="2.5" x2="16.5" y2="5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    <rect x="7" y="12.5" width="3" height="3" className="fill-secondary" />
    <circle cx="14" cy="14" r="1.2" className="fill-current" />
    <circle cx="17" cy="14" r="1.2" className="fill-current" />
    <circle cx="14" cy="17.5" r="1.2" className="fill-current" />
    <circle cx="17" cy="17.5" r="1.2" className="fill-current" />
  </svg>
);

export const HahaMark = ({ className = 'h-4 w-4' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" />
    <path d="M7.5 9l2 1.5-2 1.5M16.5 9l-2 1.5 2 1.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="square" />
    <path d="M7.5 14.5c1 2.2 2.5 3 4.5 3s3.5-.8 4.5-3H7.5z" stroke="currentColor" strokeWidth="1.4" className="fill-current" fillOpacity="0.12" />
  </svg>
);

export const AdminMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <rect x="4" y="3.5" width="16" height="17" stroke="currentColor" strokeWidth="1.5" />
    <line x1="8" y1="8" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" />
    <line x1="8" y1="12" x2="16" y2="12" stroke="currentColor" strokeWidth="1.5" />
    <line x1="8" y1="16" x2="13" y2="16" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const ChatMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M3.75 5.25h16.5v11.5H8.25L4.5 19.75v-3H3.75V5.25z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
    <line x1="7" y1="9" x2="17" y2="9" stroke="currentColor" strokeWidth="1.2" />
    <line x1="7" y1="12.5" x2="13.5" y2="12.5" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const PlusMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <circle cx="12" cy="12" r="8.75" stroke="currentColor" strokeWidth="1.5" />
    <line x1="12" y1="7.5" x2="12" y2="16.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    <line x1="7.5" y1="12" x2="16.5" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
  </svg>
);

export const CheckMark = ({ className = 'h-4 w-4' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter" />
  </svg>
);

export const ThumbsUpMark = ({ className = 'h-4 w-4' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M7 21h-3.5v-10H7m0 10l9.5 0c1.2 0 2.2-.9 2.3-2.1l.9-6c.1-1.3-.9-2.4-2.2-2.4H14V4.5c0-1.4-.9-2.5-2.2-2.5-.9 0-1.5.6-1.7 1.4L7 11v10z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
  </svg>
);

export const GearMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <path d="M10.2 2.5h3.6l.5 2.1c.5.2 1 .5 1.5.8l2-1 2.6 2.6-1 2c.3.5.6 1 .8 1.5l2.1.5v3.6l-2.1.5c-.2.5-.5 1-.8 1.5l1 2-2.6 2.6-2-1c-.5.3-1 .6-1.5.8l-.5 2.1h-3.6l-.5-2.1c-.5-.2-1-.5-1.5-.8l-2 1-2.6-2.6 1-2c-.3-.5-.6-1-.8-1.5l-2.1-.5v-3.6l2.1-.5c.2-.5.5-1 .8-1.5l-1-2 2.6-2.6 2 1c.5-.3 1-.6 1.5-.8l.5-2.1z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="3.25" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const TikTokMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 28 28" className={frame(className)}>
    <path d="M24.0277 7.46994V6.64955C22.7751 6.56126 21.4635 6.16762 20.3102 5.40885C21.3716 6.50147 22.6941 7.16643 24.0277 7.46994ZM12.6452 0V18.3401C12.6452 20.7433 10.9153 22.2884 8.81185 22.2884C8.11378 22.2884 7.45158 22.1256 6.87584 21.8249C7.60702 22.7565 8.76035 23.2918 10.0259 23.2918C12.1293 23.2918 13.8593 21.7467 13.8593 19.3416V1.00157H17.1933C17.1022 0.682429 17.0277 0.348572 16.9707 0H12.6452ZM9.91 10.6623V9.75359C9.48877 9.68369 9.06753 9.6607 8.71896 9.6607C3.9732 9.6607 0 13.4628 0 18.1773C0 21.2721 1.50926 23.9181 3.80213 25.4844C2.20457 23.9016 1.21403 21.6869 1.21403 19.1788C1.21403 14.4717 5.17435 10.6724 9.91 10.6623Z" fill="#2DCCD3" />
    <path d="M20.3092 5.41015C19.2837 4.35708 18.5011 2.90669 18.1828 1.00195H17.1923C17.7579 3.06028 18.9223 4.49687 20.3092 5.41015ZM24.0267 10.9432C22.1008 10.9432 20.278 10.5762 18.6721 9.49645C20.5419 11.3635 22.8109 11.9466 25.2408 11.9466V7.65242C24.8407 7.62575 24.4314 7.56597 24.0267 7.47124V10.9432ZM6.87486 21.8262C6.35889 21.175 6.05078 20.3326 6.05078 19.3429C6.05078 16.5672 8.22409 15.1003 11.1221 15.4047V10.7555C10.7009 10.6856 10.2797 10.6627 9.92925 10.6627H9.90902V14.4004C7.01097 14.0978 4.83767 15.5629 4.83767 18.3404C4.83767 19.9647 5.6691 21.1971 6.87486 21.8262ZM17.4581 18.0388C17.4581 23.8955 12.9708 26.9987 8.74097 26.9987C6.9098 26.9987 5.20924 26.4468 3.80115 25.4857C5.38215 27.052 7.55821 28.0002 9.955 28.0002C14.1848 28.0002 18.6721 24.8971 18.6721 19.0403V9.49645C18.2509 9.21226 17.8462 8.88116 17.4581 8.49396V18.0388Z" fill="#F1204A" />
    <path d="M17.1933 1.00195H13.8593V19.342C13.8593 21.7471 12.1293 23.2922 10.0259 23.2922C8.76037 23.2922 7.60704 22.756 6.87586 21.8253C5.6701 21.1971 4.83868 19.9647 4.83868 18.3404C4.83868 15.5629 7.01198 14.0978 9.91002 14.4004V10.6627C5.17437 10.6728 1.21313 14.473 1.21313 19.1792C1.21313 21.6873 2.20367 23.902 3.80123 25.4848C5.20932 26.445 6.90989 26.9977 8.74105 26.9977C12.9709 26.9977 17.4582 23.8946 17.4582 18.0379V8.49304C17.8463 8.88024 18.251 9.21226 18.6722 9.49645C20.278 10.5762 22.1009 10.9432 24.0268 10.9432V7.47124C22.6932 7.16865 21.3697 6.50278 20.3093 5.41015C18.9224 4.49688 17.7589 3.0612 17.1933 1.00195Z" fill="currentColor" />
  </svg>
);

export const SmileyMark = ({ className = 'h-5 w-5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={frame(className)} fill="none">
    <circle cx="11.5" cy="12.5" r="8" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="9" cy="10.5" r="1" className="fill-current" />
    <circle cx="14" cy="10.5" r="1" className="fill-current" />
    <path d="M8.5 14.5c.8 1.4 2.2 2 3 2s2.2-.6 3-2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
    <circle cx="18.5" cy="5.5" r="4.25" className="fill-background stroke-current" strokeWidth="1.2" />
    <line x1="18.5" y1="3.5" x2="18.5" y2="7.5" className="stroke-secondary" strokeWidth="1.3" strokeLinecap="square" />
    <line x1="16.5" y1="5.5" x2="20.5" y2="5.5" className="stroke-secondary" strokeWidth="1.3" strokeLinecap="square" />
  </svg>
);

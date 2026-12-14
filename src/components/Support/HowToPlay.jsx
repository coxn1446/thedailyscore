import React from 'react';
import instagramLogo from '../../assets/instagram.png';
import { CheckMark, CopyMark, PlusMark } from '../Brand/Marks';

const calloutClass = 'border border-secondary bg-background px-space-sm py-space-xs font-sans text-caption text-primary';

const Note = ({ mark, children }) => (
  <li className={`flex items-center gap-space-sm ${calloutClass}`}>
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center text-primary">
      {mark}
    </span>
    <span>{children}</span>
  </li>
);

const sampleButton =
  'inline-flex items-center justify-center gap-space-xs bg-primary px-space-sm py-space-sm font-sans text-caption font-bold uppercase tracking-kicker text-on-primary';

const quietButton =
  'inline-flex items-center justify-center gap-space-xs bg-module px-space-sm py-space-sm font-sans text-caption font-bold uppercase tracking-kicker text-muted';

const HowToPlay = () => (
  <figure className="mt-space-lg">
    <p className={`${calloutClass} text-center`}>Paste your daily game score here</p>
    <div aria-hidden="true" className="flex flex-col items-center">
      <div className="h-3 w-px bg-secondary" />
      <div className="h-1.5 w-1.5 bg-secondary" />
    </div>
    <div className="border border-primary bg-background px-space-sm py-space-sm">
      <p className="font-masthead text-headline-md text-primary text-balance">What did you play today?</p>
      <div className="mt-space-sm border border-border-strong">
        <p className="px-space-sm py-space-md font-mono text-caption text-muted">
          copy and paste your score from any daily game here.
        </p>
        <div className="flex items-center gap-space-sm border-t border-border px-space-sm py-space-sm text-primary">
          <span className={`${sampleButton} min-w-0 flex-1`}>Play<PlusMark className="h-4 w-4" /></span>
          <span className={`${quietButton} min-w-0 flex-1`}>Copy<CopyMark className="h-4 w-4" /></span>
          <span className={`${sampleButton} min-w-0 flex-1`}>Post<CheckMark className="h-4 w-4" /></span>
        </div>
      </div>
    </div>
    <ul className="mt-space-sm grid gap-space-sm">
      <Note mark={<span className={sampleButton}>Play</span>}>Opens a modal with links to games</Note>
      <Note mark={<span className={sampleButton}>Copy</span>}>Copies the scores you select</Note>
      <Note mark={<span className={sampleButton}>Add caption</span>}>
        Replaces Copy once a score is pasted
      </Note>
      <Note mark={<img src={instagramLogo} alt="" className="h-4 w-4 object-contain" />}>
        Shares your Daily Score to Instagram
      </Note>
      <Note mark={<span className={sampleButton}>Post</span>}>
        Posts your score
      </Note>
    </ul>
  </figure>
);

export default HowToPlay;

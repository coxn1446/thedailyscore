import React from 'react';
import { inkButtonClass } from '../Auth/AuthPageLayout';
import { CopyMark, PlusMark } from '../Brand/Marks';
import instagramLogo from '../../assets/instagram.png';

const calloutClass = 'border border-secondary bg-background px-space-sm py-space-xs font-sans text-caption text-primary';

const Note = ({ mark, children }) => (
  <li className={`flex items-center gap-space-sm ${calloutClass}`}>
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center text-primary">
      {mark}
    </span>
    <span>{children}</span>
  </li>
);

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
        <div className="flex items-center gap-space-md border-t border-border px-space-sm py-space-sm text-primary">
          <span aria-hidden="true" className="inline-flex border border-primary p-space-xs">
            <PlusMark className="h-4 w-4" />
          </span>
          <span aria-hidden="true">
            <CopyMark className="h-4 w-4" />
          </span>
          <img src={instagramLogo} alt="" className="h-4 w-4 object-contain" />
          <span className={`${inkButtonClass} ml-auto`}>Submit</span>
        </div>
      </div>
    </div>
    <ul className="mt-space-sm grid gap-space-sm">
      <Note mark={<PlusMark className="h-4 w-4" />}>Opens a modal with links to games</Note>
      <Note mark={<CopyMark className="h-4 w-4" />}>Copies your Daily Score to the Clipboard</Note>
      <Note mark={<img src={instagramLogo} alt="" className="h-4 w-4 object-contain" />}>
        Shares your Daily Score to Instagram
      </Note>
      <Note mark={<span className="bg-primary px-space-xs font-sans text-kicker font-bold uppercase tracking-kicker text-on-primary">Submit</span>}>
        Submit your score after pasting it from a daily game
      </Note>
    </ul>
  </figure>
);

export default HowToPlay;

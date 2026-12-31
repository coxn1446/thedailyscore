import React from 'react';
import BrandMark from '../Brand/BrandMark';

const AuthPageLayout = ({ title, children, mark = true }) => (
  <div className="flex min-h-dvh w-full justify-center bg-background px-margin pb-safe-bottom pt-safe-top animate-fade-up md:items-center md:px-margin-desktop">
    <div
      data-testid="auth-panel"
      className="w-full max-w-md bg-background py-space-lg md:border md:border-primary md:p-space-lg md:py-space-xl"
    >
      {mark ? (
        <div className="border-b-2 border-primary pb-space-md">
          <BrandMark />
        </div>
      ) : null}
      <h1 className={`${mark ? 'mt-space-lg' : ''} font-masthead text-headline-lg-mobile text-primary text-balance md:text-headline-lg`}>
        {title}
      </h1>
      <div className="mt-space-lg">{children}</div>
    </div>
  </div>
);

export const checkboxClass = 'brand-check';

export const fieldClass =
  'mt-space-xs w-full border border-border-strong bg-background px-space-sm py-space-sm text-base text-primary outline-none focus:border-primary';

export const labelClass = 'font-sans text-kicker uppercase tracking-kicker text-muted';

export const primaryButtonClass =
  'w-full bg-primary px-space-md py-space-sm font-sans text-caption font-bold uppercase tracking-kicker text-on-primary hover:bg-secondary';

export const inkButtonClass =
  'inline-flex items-center justify-center bg-primary px-space-md py-space-sm font-sans text-caption font-bold uppercase tracking-kicker text-on-primary hover:bg-secondary';

export const ruleButtonClass =
  'inline-flex items-center justify-center border border-primary bg-transparent px-space-md py-space-sm font-sans text-caption font-bold uppercase tracking-kicker text-primary hover:bg-primary hover:text-on-primary';

export const dialogOverlayClass =
  'fixed inset-0 z-50 flex items-center justify-center bg-inset p-4';

export const dialogScrimClass =
  'fixed inset-0 z-50 flex items-center justify-center bg-primary/60 p-4';

export const dialogShellClass =
  'flex max-h-full min-h-0 w-full flex-col overflow-hidden border border-primary bg-background';

export const dialogHeaderClass =
  'flex shrink-0 items-start justify-between gap-space-md border-b-2 border-primary p-space-lg';

export const dialogTitleClass = 'font-masthead text-headline-md text-primary';

export const dialogKickerClass = 'font-sans text-kicker uppercase tracking-kicker text-secondary';

export const dialogCloseClass =
  'inline-flex h-8 w-8 shrink-0 items-center justify-center border border-border text-primary hover:border-primary';

export const dialogBodyClass = 'min-h-0 flex-1 overflow-y-auto overscroll-contain p-space-lg';

export const dialogListClass = 'border border-border divide-y divide-border';

export const dialogRowClass =
  'flex w-full items-center justify-between gap-space-md px-space-sm py-space-sm text-left font-sans text-body-md text-primary hover:bg-inset';

export default AuthPageLayout;

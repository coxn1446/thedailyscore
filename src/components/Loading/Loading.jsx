import React from 'react';

const Loading = ({ label = 'Setting type…' }) => (
  <div className="flex w-full items-center justify-center py-space-xl font-mono text-caption uppercase tracking-kicker text-muted animate-soft-pulse">
    {label}
  </div>
);

export default Loading;

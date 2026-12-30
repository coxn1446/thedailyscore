import React from 'react';
import { useSelector } from 'react-redux';
import ScoreFeed from '../components/Home/ScoreFeed';
import { MastheadSlot } from '../components/Layout/MastheadSlot';
import { selectUser } from '../store/auth.reducer';

const Feed = () => {
  const user = useSelector(selectUser);
  const feedScope = user?.feed_scope === 'friends' ? 'friends' : 'everyone';

  return (
    <section data-testid="desk-feed" className="mx-auto w-full max-w-measure pt-space-md">
      <div className="flex items-center justify-between gap-space-sm">
        <h1 className="min-w-0 font-masthead text-headline-lg text-primary">Feed</h1>
        <MastheadSlot />
      </div>
      <div className="mt-space-md">
        <ScoreFeed feedScope={feedScope} />
      </div>
    </section>
  );
};

export default Feed;

import React, { useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import ScoreFeed from '../components/Home/ScoreFeed';
import { MastheadSlot } from '../components/Layout/MastheadSlot';
import { saveFeedScope } from '../helpers/feedHelpers';
import { notifyLoginRequired } from '../helpers/loginRequired';
import { selectUser } from '../store/auth.reducer';

const SCOPES = [
  { id: 'global', label: 'Global' },
  { id: 'friends', label: 'Friends' },
];

const tabClass = (active) =>
  `inline-flex items-center gap-space-sm border-b-2 py-space-sm font-sans text-kicker uppercase tracking-kicker ${
    active ? 'border-secondary text-primary' : 'border-transparent text-muted hover:text-primary'
  }`;

const Feed = () => {
  const user = useSelector(selectUser);
  const [scope, setScope] = useState(() => (user?.feed_scope === 'friends' ? 'friends' : 'global'));
  const [scopePending, setScopePending] = useState(false);

  const chooseScope = useCallback(async (next) => {
    if (next === scope || scopePending) return;
    if (next === 'friends' && !user?.user_id) {
      notifyLoginRequired('friends_feed');
      return;
    }
    const previous = scope;
    setScopePending(true);
    try {
      if (user?.user_id) {
        await saveFeedScope(next === 'friends' ? 'friends' : 'everyone');
      }
      setScope(next);
    } catch (err) {
      setScope(previous);
      toast.error(err.message || 'Could not save the scope');
    } finally {
      setScopePending(false);
    }
  }, [scope, scopePending, user?.user_id]);

  return (
    <section data-testid="desk-feed" className="mx-auto w-full max-w-measure pt-space-md">
      <div className="flex items-center justify-between gap-space-sm">
        <h1 className="min-w-0 font-masthead text-headline-lg text-primary">Feed</h1>
        <MastheadSlot />
      </div>
      <div className="mt-space-md flex justify-center bg-inset px-space-md py-space-sm">
        <nav aria-label="Feed scope" className="flex gap-space-lg">
          {SCOPES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === scope}
              data-track={`Scope · ${item.label}`}
              onClick={() => chooseScope(item.id)}
              className={tabClass(item.id === scope)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
      <div className="mt-space-md">
        <ScoreFeed feedScope={scope === 'friends' ? 'friends' : 'everyone'} />
      </div>
    </section>
  );
};

export default Feed;

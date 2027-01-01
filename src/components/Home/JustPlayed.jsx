import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ScoreCard } from './ScoreFeed';
import { fetchFeed } from '../../helpers/feedHelpers';
import { FRIENDS_EVENT } from '../../helpers/friendHelpers';
import { SCORE_POSTED } from '../../helpers/scoreHelpers';
import { selectUser } from '../../store/auth.reducer';
import { visitRead, visitWrite } from '../../utils/visitCache';
import Loading from '../Loading/Loading';

const JUST_PLAYED_LIMIT = 3;

const JustPlayed = ({ scope = 'global' }) => {
  const user = useSelector(selectUser);
  const activeScope = scope === 'friends' ? 'friends' : 'global';
  const [posts, setPosts] = useState(() => {
    const cached = visitRead(user?.user_id, 'just-played', activeScope);
    return Array.isArray(cached?.posts) ? cached.posts.slice(0, JUST_PLAYED_LIMIT) : null;
  });
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'just-played', activeScope);
    if (Array.isArray(cached?.posts)) setPosts(cached.posts.slice(0, JUST_PLAYED_LIMIT));
    else setPosts(null);

    const load = () => {
      fetchFeed({ scope: activeScope })
        .then((data) => {
          const next = (Array.isArray(data?.posts) ? data.posts : []).slice(0, JUST_PLAYED_LIMIT);
          visitWrite(user?.user_id, 'just-played', activeScope, { posts: next });
          if (!cancelled) {
            setPosts(next);
            setError('');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setPosts((current) => current || []);
            setError(err.message || 'Could not load the latest posts');
          }
        });
    };
    load();
    window.addEventListener(SCORE_POSTED, load);
    window.addEventListener(FRIENDS_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SCORE_POSTED, load);
      window.removeEventListener(FRIENDS_EVENT, load);
    };
  }, [activeScope, user?.user_id]);

  const replace = (next) => {
    setPosts((current) => {
      const updated = (current || []).map((post) => (post.score_id === next.score_id ? next : post));
      visitWrite(user?.user_id, 'just-played', activeScope, { posts: updated });
      return updated;
    });
  };

  return (
    <section aria-label="Just Played" data-testid="just-played" className="mt-space-lg w-full border border-border-strong bg-background px-space-md py-space-md">
      <div className="flex items-baseline justify-between gap-space-sm border-b-2 border-primary pb-space-xs">
        <h2 className="font-masthead text-headline-md text-primary">Just Played</h2>
        <Link
          to="/feed"
          data-track="View All"
          className="font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
        >
          View All
        </Link>
      </div>
      {error ? (
        <p role="alert" className="mt-space-sm font-sans text-body-md text-error">{error}</p>
      ) : null}
      {!posts && !error ? <Loading /> : null}
      {posts && !posts.length && !error ? (
        <p className="mt-space-sm font-masthead text-headline-md text-primary">No scores yet.</p>
      ) : null}
      {(posts || []).map((post) => (
        <ScoreCard
          key={post.score_id}
          post={post}
          viewerId={user?.user_id}
          onChange={replace}
        />
      ))}
    </section>
  );
};

export default JustPlayed;

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import GameLogo from '../Brand/GameLogo';
import wordmark from '../../assets/the-daily-score-wordmark.png';
import { fetchNews, newsStoryPanel } from '../../helpers/newsHelpers';
import { FRIENDS_EVENT } from '../../helpers/friendHelpers';
import { SCORE_POSTED } from '../../helpers/scoreHelpers';
import { selectUser } from '../../store/auth.reducer';
import { visitRead, visitWrite } from '../../utils/visitCache';

const storyHref = (story) => {
  if (typeof story?.href === 'string' && story.href.trim()) return story.href.trim();
  if (story?.score_id) return `/post/${story.score_id}`;
  return '/';
};

const isExternalHref = (href) => /^https?:\/\//i.test(href);

const StoryLink = ({ story, className, testId, children }) => {
  const href = storyHref(story);
  const track = {
    'data-track': 'News story',
    'data-track-game': story.game?.slug || undefined,
  };
  if (isExternalHref(href)) {
    return (
      <a href={href} target="_blank" rel="noreferrer" data-testid={testId} className={className} {...track}>
        {children}
      </a>
    );
  }
  return (
    <Link to={href} data-testid={testId} className={className} {...track}>
      {children}
    </Link>
  );
};

const HOUR_MS = 60 * 60 * 1000;

const isBreaking = (createdAt) => {
  const filed = new Date(createdAt).getTime();
  if (!Number.isFinite(filed)) return false;
  const age = Date.now() - filed;
  return age >= 0 && age < HOUR_MS;
};

const StoryMark = ({ story, className = 'h-6 w-auto' }) => {
  if (story?.game?.slug) return <GameLogo slug={story.game.slug} className={className} />;
  return (
    <span className="wordmark-plate shrink-0 px-space-xs py-space-xs">
      <img src={wordmark} alt="" className={`object-contain ${className}`} />
    </span>
  );
};

const TopStory = ({ story }) => {
  if (!story) return null;
  return (
    <StoryLink
      story={story}
      testId="news-top"
      className={`mt-space-md block px-space-sm pb-space-xl pt-space-sm ${newsStoryPanel(story)}`}
    >
      <div className="flex items-center justify-between gap-space-md">
        <p className="font-sans text-kicker uppercase tracking-kicker">Top Story</p>
        {story.game?.slug ? (
          <GameLogo slug={story.game.slug} className="h-16 w-16 shrink-0 text-headline-lg" />
        ) : (
          <StoryMark story={story} className="h-8 w-auto" />
        )}
      </div>
      <h2 className="mt-space-md font-masthead text-headline-lg-mobile text-balance md:text-headline-lg">
        {story.headline}
      </h2>
    </StoryLink>
  );
};

const RegularStory = ({ story }) => (
  <StoryLink
    story={story}
    className={`relative flex h-full min-w-0 shrink-0 basis-4/5 flex-col justify-between px-space-md py-space-md sm:basis-1/2 ${newsStoryPanel(story)}`}
  >
    <div className="flex items-center justify-between gap-space-sm">
      <p className="min-w-0 font-sans text-kicker uppercase tracking-kicker">
        {story.game?.name || 'The Daily Score'}
      </p>
      <StoryMark story={story} className={story.game?.slug ? 'h-6 w-6' : 'h-6 w-auto'} />
    </div>
    <p className="mt-space-sm font-masthead text-headline-md text-balance">{story.headline}</p>
  </StoryLink>
);

const NewsDesk = ({ scope = 'global' }) => {
  const user = useSelector(selectUser);
  const activeScope = scope === 'friends' ? 'friends' : 'global';
  const [edition, setEdition] = useState(() => {
    const cached = visitRead(user?.user_id, 'news');
    if (!cached) return null;
    const cachedScope = cached.scope === 'friends' ? 'friends' : 'global';
    return cachedScope === activeScope ? cached : null;
  });
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'news');
    const cachedScope = cached?.scope === 'friends' ? 'friends' : 'global';
    if (cached && cachedScope === activeScope) setEdition(cached);
    else if (cached) setEdition(null);

    const load = () => {
      fetchNews({ scope: activeScope })
        .then((data) => {
          visitWrite(user?.user_id, 'news', '', data);
          if (!cancelled) {
            setEdition(data);
            setError('');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setEdition((current) => current || { top: null, stories: [] });
            setError(err.message || 'Could not load the news');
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

  const stories = Array.isArray(edition?.stories) ? edition.stories : [];

  return (
    <section aria-label="News" data-testid="news-desk" className="w-full border-t border-border pt-space-md">
      {error ? (
        <p role="alert" className="font-sans text-body-md text-error">{error}</p>
      ) : null}
      {edition && !edition.top && !stories.length && !error ? (
        <p className="font-masthead text-headline-md text-primary">No news today.</p>
      ) : null}
      {isBreaking(edition?.top?.created_at) ? (
        <p className="font-sans text-kicker uppercase tracking-kicker text-secondary">
          <span>BREAKING NEWS!</span>
        </p>
      ) : null}
      <TopStory story={edition?.top} />
      {stories.length ? (
        <div
          data-testid="news-carousel"
          className="mt-space-md flex gap-space-sm touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain"
        >
          {stories.map((story) => (
            <div key={story.id} className="h-40 min-w-0 shrink-0 basis-4/5 sm:basis-1/2">
              <RegularStory story={story} />
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
};

export default NewsDesk;

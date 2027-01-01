import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import GameLogo from '../Brand/GameLogo';
import { CommentMark, LikeMark, TikTokMark } from '../Brand/Marks';
import wordmark from '../../assets/the-daily-score-wordmark.png';
import { fetchNews, likeNewsStory, newsCommentHref, newsStoryKicker, newsStoryKickerClass, newsStoryPanel, unlikeNewsStory } from '../../helpers/newsHelpers';
import { likeScore, unlikeScore } from '../../helpers/feedHelpers';
import { FRIENDS_EVENT } from '../../helpers/friendHelpers';
import { SCORE_POSTED } from '../../helpers/scoreHelpers';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import { selectUser } from '../../store/auth.reducer';
import { visitRead, visitWrite } from '../../utils/visitCache';
import { formatPuzzleDay } from '../../utils/relativeTime';
import Loading from '../Loading/Loading';
import StreakDesk from './StreakDesk';
import YouVsUsual from './YouVsUsual';
import JustPlayed from './JustPlayed';

const DESKTOP_QUERY = '(min-width: 1024px)';
const PINNED_KINDS = new Set(['new_game', 'tiktok', 'product_update']);

const homeStories = (edition) => {
  const listed = Array.isArray(edition?.stories) ? edition.stories : [];
  const pinned = listed.filter((story) => PINNED_KINDS.has(story.kind));
  const rest = listed.filter((story) => !PINNED_KINDS.has(story.kind));
  return [...pinned, ...rest].slice(0, Math.max(8, pinned.length));
};

const storyHref = (story) => {
  if (typeof story?.href === 'string' && story.href.trim()) return story.href.trim();
  if (story?.score_id) return `/post/${story.score_id}`;
  if (story?.id) return `/news/${encodeURIComponent(story.id)}`;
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

const tiktokDay = (story) => {
  if (story?.kind !== 'tiktok' || !story.created_at) return '';
  return formatPuzzleDay(String(story.created_at).slice(0, 10));
};

const isBreaking = (createdAt) => {
  const filed = new Date(createdAt).getTime();
  if (!Number.isFinite(filed)) return false;
  const age = Date.now() - filed;
  return age >= 0 && age < HOUR_MS;
};

const StoryMark = ({ story, className = 'h-6 w-auto' }) => {
  if (story?.game?.slug) return <GameLogo slug={story.game.slug} className={className} />;
  if (story?.kind === 'tiktok') {
    return <TikTokMark className={className.includes('h-8') ? 'h-8 w-8 shrink-0' : 'h-6 w-6 shrink-0'} />;
  }
  return (
    <span className="wordmark-plate shrink-0 px-space-xs py-space-xs">
      <img src={wordmark} alt="" className={`object-contain ${className}`} />
    </span>
  );
};

const StoryActions = ({ story, viewerId, onChange }) => {
  const liked = Boolean(story?.liked);
  const likeCount = Number(story?.like_count) || 0;
  const commentCount = Number(story?.comment_count) || 0;
  const likeLabel = `${liked ? 'Liked' : 'Like'} ${likeCount}`;
  const commentLabel = `Comment ${commentCount}`;

  const toggleLike = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!viewerId) {
      notifyLoginRequired('like');
      return;
    }
    const previous = story;
    const nextLiked = !liked;
    onChange({
      ...story,
      liked: nextLiked,
      like_count: Math.max(0, likeCount + (nextLiked ? 1 : -1)),
    });
    try {
      const next = story.score_id
        ? (nextLiked ? await likeScore(story.score_id) : await unlikeScore(story.score_id))
        : (nextLiked ? await likeNewsStory(story.id) : await unlikeNewsStory(story.id));
      onChange({ ...previous, liked: next.liked, like_count: next.like_count });
    } catch (err) {
      onChange(previous);
      toast.error(err.message || 'Could not like');
    }
  };

  return (
    <div className="mt-auto flex items-center justify-end gap-space-md px-space-md pb-space-sm pt-space-xs text-primary">
      <button
        type="button"
        aria-label={likeLabel}
        aria-pressed={liked}
        data-track="Like news"
        onClick={toggleLike}
        className="inline-flex items-center gap-space-xs font-mono text-body-md text-secondary"
      >
        <LikeMark filled={liked} className="h-6 w-6" />
        {likeCount}
      </button>
      <Link
        to={newsCommentHref(story)}
        aria-label={commentLabel}
        data-track="Comment news"
        onClick={(event) => {
          if (!viewerId) {
            event.preventDefault();
            notifyLoginRequired('comment');
          }
        }}
        className="inline-flex items-center gap-space-xs font-mono text-body-md text-primary"
      >
        <CommentMark className="h-6 w-6" />
        {commentCount}
      </Link>
    </div>
  );
};

const TopStory = ({ story, viewerId, onChange }) => {
  if (!story) return null;
  return (
    <div className={`mt-space-md ${newsStoryPanel(story)}`}>
      <StoryLink
        story={story}
        testId="news-top"
        className="block px-space-md pb-space-md pt-space-md"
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
      <StoryActions story={story} viewerId={viewerId} onChange={onChange} />
    </div>
  );
};

const RegularStory = ({ story, viewerId, onChange, stacked = false }) => (
  <div className={`relative flex h-full min-w-0 flex-col justify-between ${stacked ? 'w-full' : 'shrink-0 basis-4/5 sm:basis-1/2'} ${newsStoryPanel(story)}`}>
    <StoryLink
      story={story}
      className="flex min-h-0 flex-1 flex-col justify-between px-space-md py-space-md"
    >
      <div className="flex items-center justify-between gap-space-sm">
        <p className={`min-w-0 ${newsStoryKickerClass(story)}`}>
          {newsStoryKicker(story)}
        </p>
        <StoryMark story={story} className={story.game?.slug ? 'h-6 w-6' : 'h-6 w-auto'} />
      </div>
      <p className="mt-space-sm line-clamp-3 font-masthead text-headline-md text-balance">{story.headline}</p>
      {tiktokDay(story) ? (
        <p className="mt-space-xs font-mono text-caption text-muted">{tiktokDay(story)}</p>
      ) : null}
    </StoryLink>
    <StoryActions story={story} viewerId={viewerId} onChange={onChange} />
  </div>
);

const StoryStack = ({ stories, viewerId, onChange, testId }) => {
  if (!stories.length) return null;
  return (
    <div data-testid={testId} className="mt-space-md grid grid-cols-2 gap-space-sm">
      {stories.map((story) => (
        <div key={story.id} className="h-48 min-w-0">
          <RegularStory story={story} viewerId={viewerId} onChange={onChange} stacked />
        </div>
      ))}
    </div>
  );
};

const useDesktop = () => {
  const [desktop, setDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia(DESKTOP_QUERY);
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  return desktop;
};

const useNewsEdition = (scope) => {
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

  const patchStory = (next) => {
    setEdition((current) => {
      if (!current) return current;
      const updated = {
        ...current,
        top: current.top?.id === next.id ? next : current.top,
        stories: (current.stories || []).map((story) => (story.id === next.id ? next : story)),
      };
      visitWrite(user?.user_id, 'news', '', updated);
      return updated;
    });
  };

  return { user, edition, error, patchStory };
};

const NewsStatus = ({ edition, error, stories }) => (
  <>
    {!edition && !error ? <Loading /> : null}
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
  </>
);

const NewsDesk = ({ scope = 'global' }) => {
  const { user, edition, error, patchStory } = useNewsEdition(scope);
  const stories = homeStories(edition);

  return (
    <section aria-label="News" data-testid="news-desk" className="w-full pt-space-lg">
      <NewsStatus edition={edition} error={error} stories={stories} />
      <TopStory story={edition?.top} viewerId={user?.user_id} onChange={patchStory} />
      {stories.length ? (
        <div
          data-testid="news-carousel"
          className="mt-space-md flex gap-space-sm overflow-x-auto overflow-y-hidden overscroll-x-contain"
        >
          {stories.map((story) => (
            <div key={story.id} className="h-48 min-w-0 shrink-0 basis-4/5 sm:basis-1/2">
              <RegularStory story={story} viewerId={user?.user_id} onChange={patchStory} />
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
};

export const HomeFold = ({ scope = 'global', games = null }) => {
  const desktop = useDesktop();
  const { user, edition, error, patchStory } = useNewsEdition(scope);
  const stories = homeStories(edition);
  const viewerId = user?.user_id;

  if (!desktop) {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-full flex-col">
        <section aria-label="News" data-testid="news-desk" className="w-full pt-space-lg">
          <NewsStatus edition={edition} error={error} stories={stories} />
          <TopStory story={edition?.top} viewerId={viewerId} onChange={patchStory} />
          {stories.length ? (
            <div
              data-testid="news-carousel"
              className="mt-space-md flex gap-space-sm overflow-x-auto overflow-y-hidden overscroll-x-contain"
            >
              {stories.map((story) => (
                <div key={story.id} className="h-48 min-w-0 shrink-0 basis-4/5 sm:basis-1/2">
                  <RegularStory story={story} viewerId={viewerId} onChange={patchStory} />
                </div>
              ))}
            </div>
          ) : null}
        </section>
        <StreakDesk scope={scope} games={games} />
        <YouVsUsual games={games} />
        <JustPlayed scope={scope} />
      </div>
    );
  }

  return (
    <div
      data-testid="home-fold"
      className="mx-auto grid w-full min-w-0 max-w-full grid-cols-2 gap-space-lg"
    >
      <div className="flex min-w-0 flex-col">
        <section aria-label="News" data-testid="news-desk" className="w-full pt-space-lg">
          <NewsStatus edition={edition} error={error} stories={stories} />
          <TopStory story={edition?.top} viewerId={viewerId} onChange={patchStory} />
          <StoryStack
            stories={stories.slice(0, 2)}
            viewerId={viewerId}
            onChange={patchStory}
            testId="news-lead"
          />
        </section>
        <YouVsUsual games={games} />
        <StoryStack
          stories={stories.slice(4, 6)}
          viewerId={viewerId}
          onChange={patchStory}
          testId="news-below-usual"
        />
      </div>
      <div className="flex min-w-0 flex-col pt-space-lg">
        <StoryStack
          stories={stories.slice(2, 4)}
          viewerId={viewerId}
          onChange={patchStory}
          testId="news-above-streaks"
        />
        <StreakDesk scope={scope} games={games} />
        <StoryStack
          stories={stories.slice(6, 8)}
          viewerId={viewerId}
          onChange={patchStory}
          testId="news-below-streaks"
        />
        <StoryStack
          stories={stories.slice(8)}
          viewerId={viewerId}
          onChange={patchStory}
          testId="news-pinned-overflow"
        />
        <JustPlayed scope={scope} />
      </div>
    </div>
  );
};

export default NewsDesk;

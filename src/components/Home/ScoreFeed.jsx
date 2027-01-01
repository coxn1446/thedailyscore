import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import GameLogo from '../Brand/GameLogo';
import TrophyTip from '../Brand/TrophyTip';
import wordmark from '../../assets/the-daily-score-wordmark.png';
import { CloseMark, CommentMark, CopyMark, GifMark, LikeMark, MediaMark } from '../Brand/Marks';
import { inkButtonClass, labelClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import UploadMeter from '../Loading/UploadMeter';
import Loading from '../Loading/Loading';
import PhotoViewer from './PhotoViewer';
import GifPicker from './GifPicker';
import { sendBeacon } from '../../helpers/beacon';
import { guestFeedPosts, guestFiledPuzzle, updateGuestCaption } from '../../helpers/guestCache';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import { selectUser } from '../../store/auth.reducer';
import { portraitInitial } from '../../helpers/portrait';
import { SCORE_POSTED, formatResult, formatScoreShare } from '../../helpers/scoreHelpers';
import { snippetFitScale } from '../../helpers/snippetFit';
import { relativeTime } from '../../utils/relativeTime';
import { copyText } from '../../utils/copyText';
import { useKeyboardInputClearance } from '../../hooks/useKeyboardInputClearance';
import { composerBottom, getScrollBehavior, keepKeyboardForPointerSelect } from '../../utils/keyboardInputClearance';
import {
  deleteComment,
  fetchComments,
  fetchFeed,
  fetchPost,
  likeComment,
  likeScore,
  postComment,
  reportComment,
  unlikeComment,
  setScoreCaption,
  unlikeScore,
  uploadPicture,
} from '../../helpers/feedHelpers';
import { fetchFriends, FRIENDS_EVENT } from '../../helpers/friendHelpers';
import {
  filterFriends,
  insertMention,
  mentionQueryAt,
  renderMentionParts,
} from '../../helpers/commentMentions';
import CaptionField from './CaptionField';
import FlagComment from './FlagComment';
import { visitRead, visitWrite } from '../../utils/visitCache';

const linkClass =
  'font-sans text-body-md text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary';

const nameOf = (user) => user?.display_name || user?.handle || 'Reader';

export const Portrait = ({ user, className = 'h-8 w-8' }) => {
  const initial = portraitInitial(nameOf(user));
  if (user?.portrait_url) {
    return <img src={user.portrait_url} alt="" className={`portrait ${className} shrink-0 border border-primary object-cover`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`portrait flex ${className} shrink-0 items-center justify-center border border-primary bg-background font-masthead text-body-md text-primary`}
    >
      {initial}
    </span>
  );
};

const MentionText = ({ text, className }) => (
  <p className={className}>
    {renderMentionParts(text).map((part, index) => (
      part.type === 'mention' ? (
        <Link
          key={`${part.handle}-${index}`}
          to={`/profile/${part.handle}`}
          className={linkClass}
        >
          {part.value}
        </Link>
      ) : (
        <span key={`t-${index}`}>{part.value}</span>
      )
    ))}
  </p>
);

const CommentBody = ({ body }) => (
  <MentionText text={body} className="font-sans text-body-md text-primary" />
);

const CommentList = ({ post, viewerId, onCount, scrollRef = null, composerHost = null }) => {
  const reader = useSelector(selectUser);
  const cachedComments = visitRead(viewerId, 'comments', String(post.score_id));
  const [comments, setComments] = useState(() => (
    Array.isArray(cachedComments?.comments) ? cachedComments.comments : null
  ));
  const [draft, setDraft] = useState('');
  const [picture, setPicture] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [viewer, setViewer] = useState('');
  const [uploadProgress, setUploadProgress] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [lifted, setLifted] = useState(false);
  const [friends, setFriends] = useState([]);
  const [mention, setMention] = useState(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [gifUrl, setGifUrl] = useState('');
  const [flagId, setFlagId] = useState(null);
  const [flagSending, setFlagSending] = useState(false);
  const formRef = useRef(null);
  const inputRef = useRef(null);
  const endRef = useRef(null);
  const sendingRef = useRef(false);
  const restoreFocus = useRef(false);
  const revealCommentRef = useRef(false);
  const keyboard = useKeyboardInputClearance({ scrollFocusedField: false });
  const keyboardOpen = keyboard.enabled && keyboard.keyboardFieldFocused;
  const pinned = Boolean(composerHost);
  const suggestions = mention ? filterFriends(friends, mention.query) : [];

  useEffect(() => {
    if (!picture || typeof URL.createObjectURL !== 'function') {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(picture);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [picture]);

  useEffect(() => {
    let cancelled = false;
    const cached = visitRead(viewerId, 'comments', String(post.score_id));
    if (cached) setComments(Array.isArray(cached.comments) ? cached.comments : []);
    fetchComments(post.score_id)
      .then((data) => {
        const next = Array.isArray(data?.comments) ? data.comments : [];
        visitWrite(viewerId, 'comments', String(post.score_id), { comments: next });
        if (cancelled) return;
        setComments((current) => {
          const pendingRows = (current || []).filter((row) => Number(row.comment_id) < 0);
          return pendingRows.length ? [...next, ...pendingRows] : next;
        });
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load comments');
      });
    return () => {
      cancelled = true;
    };
  }, [post.score_id, viewerId]);

  useEffect(() => {
    if (!viewerId) return undefined;
    let cancelled = false;
    fetchFriends()
      .then((data) => {
        if (!cancelled) setFriends(Array.isArray(data?.friends) ? data.friends : []);
      })
      .catch(() => {
        if (!cancelled) setFriends([]);
      });
    return () => {
      cancelled = true;
    };
  }, [viewerId]);

  useEffect(() => {
    if (!keyboardOpen) {
      setLifted(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setLifted(true), 0);
    return () => window.clearTimeout(timer);
  }, [keyboardOpen]);

  useLayoutEffect(() => {
    const form = formRef.current;
    if (!form || !pinned) return undefined;
    if (!lifted) {
      form.style.position = '';
      form.style.top = '';
      form.style.bottom = '';
      form.style.left = '';
      form.style.right = '';
      form.style.zIndex = '';
      if (scrollRef?.current) scrollRef.current.style.paddingBottom = '';
      return undefined;
    }
    const place = () => {
      const height = form.offsetHeight;
      const bottom = composerBottom(form, keyboard.keyboardClearancePx);
      form.style.position = 'fixed';
      form.style.left = '0';
      form.style.right = '0';
      form.style.top = 'auto';
      form.style.bottom = `${bottom}px`;
      form.style.zIndex = '50';
      if (scrollRef?.current) scrollRef.current.style.paddingBottom = `${height + bottom}px`;
    };
    place();
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', place);
    viewport?.addEventListener('scroll', place);
    return () => {
      viewport?.removeEventListener('resize', place);
      viewport?.removeEventListener('scroll', place);
    };
  }, [lifted, pinned, draft, error, picture, previewUrl, gifUrl, uploadProgress, keyboard.keyboardClearancePx, scrollRef]);

  useLayoutEffect(() => {
    if (!revealCommentRef.current) return;
    revealCommentRef.current = false;
    const scroller = scrollRef?.current;
    const behavior = getScrollBehavior();
    if (scroller?.scrollTo) {
      scroller.scrollTo({ top: scroller.scrollHeight, behavior });
      return;
    }
    endRef.current?.scrollIntoView?.({ block: 'end', behavior });
  }, [comments, scrollRef]);

  useEffect(() => {
    if (!keyboardOpen) return undefined;
    const dismissOnly = (event) => {
      if (formRef.current?.contains(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      inputRef.current?.blur();
    };
    document.addEventListener('pointerdown', dismissOnly, true);
    return () => document.removeEventListener('pointerdown', dismissOnly, true);
  }, [keyboardOpen]);

  const keepComposerFocus = () => {
    inputRef.current?.focus();
  };

  const rememberComments = (next) => {
    visitWrite(viewerId, 'comments', String(post.score_id), {
      comments: (next || []).filter((row) => Number(row.comment_id) > 0),
    });
    return next;
  };

  const send = async (event) => {
    event.preventDefault();
    const body = draft;
    const file = picture;
    const gif = gifUrl;
    const preview = previewUrl;
    if (!body.trim() && !file && !gif) return;
    sendingRef.current = true;
    keepComposerFocus();
    setError('');
    const tempId = -Date.now();
    const localImage = file && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file)
      : (gif || preview || null);
    const local = {
      comment_id: tempId,
      body,
      image_url: localImage,
      like_count: 0,
      liked: false,
      user: reader || { user_id: viewerId },
    };
    setComments((current) => rememberComments([...(current || []), local]));
    setDraft('');
    setPicture(null);
    setPreviewUrl('');
    setGifUrl('');
    onCount(1);
    revealCommentRef.current = true;
    if (file) setUploadProgress(0);
    setPending(true);
    try {
      let imageUrl = gif || '';
      if (file) {
        imageUrl = await uploadPicture(file, setUploadProgress);
        if (!imageUrl) throw new Error('Could not upload picture');
      }
      const saved = await postComment(post.score_id, body, imageUrl);
      setComments((current) => rememberComments((current || []).map((row) => (
        row.comment_id === tempId ? saved.comment : row
      ))));
    } catch (err) {
      setComments((current) => rememberComments((current || []).filter((row) => row.comment_id !== tempId)));
      onCount(-1);
      setDraft(body);
      setPicture(file);
      setGifUrl(gif);
      setError(err.message || 'Could not comment');
    } finally {
      if (file && localImage && String(localImage).startsWith('blob:')) {
        URL.revokeObjectURL(localImage);
      }
      restoreFocus.current = true;
      setPending(false);
      setUploadProgress(null);
    }
  };

  useLayoutEffect(() => {
    if (!restoreFocus.current) return;
    keepComposerFocus();
    restoreFocus.current = false;
    sendingRef.current = false;
  });

  const toggleLike = async (comment) => {
    if (!viewerId) {
      notifyLoginRequired('like');
      return;
    }
    if (Number(comment.comment_id) < 0) return;
    const liked = !comment.liked;
    const previous = comment;
    setComments((current) => rememberComments((current || []).map((row) => (
      row.comment_id === comment.comment_id
        ? { ...row, liked, like_count: Math.max(0, (Number(row.like_count) || 0) + (liked ? 1 : -1)) }
        : row
    ))));
    try {
      const next = liked ? await likeComment(comment.comment_id) : await unlikeComment(comment.comment_id);
      setComments((current) => rememberComments((current || []).map((row) => (
        row.comment_id === comment.comment_id
          ? { ...row, liked: next.liked, like_count: next.like_count }
          : row
      ))));
    } catch (err) {
      setComments((current) => rememberComments((current || []).map((row) => (
        row.comment_id === comment.comment_id ? previous : row
      ))));
      toast.error(err.message || 'Could not like');
    }
  };

  const submitFlag = async ({ reason, details }) => {
    if (!flagId || flagSending) return;
    setFlagSending(true);
    try {
      const saved = await reportComment(flagId, reason, details);
      toast.success(saved?.alreadyReported ? 'You already flagged this comment' : 'Thanks — your flag was submitted');
      setFlagId(null);
    } catch (err) {
      toast.error(err.message || 'Could not flag comment');
    } finally {
      setFlagSending(false);
    }
  };

  const remove = async (commentId) => {
    const previous = comments || [];
    const removed = previous.find((comment) => comment.comment_id === commentId);
    setComments(rememberComments(previous.filter((comment) => comment.comment_id !== commentId)));
    onCount(-1);
    if (Number(commentId) < 0) return;
    try {
      await deleteComment(commentId);
    } catch (err) {
      setComments(rememberComments(previous));
      onCount(1);
      toast.error(err.message || 'Could not delete comment');
      if (!removed) return;
    }
  };

  const composer = viewerId ? (
    <form
      ref={formRef}
      data-testid="comment-composer"
      onSubmit={send}
      className={`${lifted ? 'px-margin' : ''} shrink-0 border border-border-strong bg-background focus-within:border-primary`}
      onPointerDown={keyboard.onPointerDown}
      onFocus={keyboard.onFocusIn}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        if (sendingRef.current) {
          keepComposerFocus();
          return;
        }
        keyboard.onFocusOut(event);
      }}
    >
      {previewUrl || gifUrl ? (
        <div className="flex items-start gap-space-sm border-b border-border px-space-sm py-space-sm">
          <button
            type="button"
            aria-label="Open preview"
            onClick={() => setViewer(previewUrl || gifUrl)}
            className="min-w-0 cursor-pointer text-left"
          >
            <img src={previewUrl || gifUrl} alt="Preview" className="max-h-64 max-w-full border border-border object-contain object-left" />
          </button>
          <button
            type="button"
            aria-label={gifUrl ? 'Remove GIF' : 'Remove picture'}
            onClick={() => {
              setPicture(null);
              setPreviewUrl('');
              setGifUrl('');
            }}
            className="shrink-0 text-primary"
          >
            <CloseMark />
          </button>
        </div>
      ) : null}
      {uploadProgress !== null ? (
        <div className="border-b border-border px-space-sm py-space-sm">
          <UploadMeter value={uploadProgress} />
        </div>
      ) : null}
      <label htmlFor={`comment-${post.score_id}`} className="sr-only">Comment</label>
      <textarea
        id={`comment-${post.score_id}`}
        ref={inputRef}
        value={draft}
        onChange={(event) => {
          const value = event.target.value;
          setDraft(value);
          setMention(mentionQueryAt(value, event.target.selectionStart));
        }}
        onSelect={(event) => setMention(mentionQueryAt(draft, event.target.selectionStart))}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && mention) {
            event.preventDefault();
            setMention(null);
          }
        }}
        rows={2}
        placeholder="Comment"
        className="w-full resize-none bg-background px-space-sm pt-space-sm text-base text-primary outline-none"
      />
      {suggestions.length ? (
        <ul className="border-t border-border bg-inset">
          {suggestions.map((friend) => (
            <li key={friend.user_id}>
              <button
                type="button"
                className="flex w-full items-center gap-space-sm px-space-sm py-space-sm text-left font-sans text-body-md text-primary hover:bg-surface"
                onMouseDown={keepKeyboardForPointerSelect}
                onClick={() => {
                  const caret = inputRef.current?.selectionStart ?? draft.length;
                  const active = mentionQueryAt(draft, caret) || mention;
                  if (!active) return;
                  const next = insertMention(draft, caret, active.start, friend.handle);
                  setDraft(next.text);
                  setMention(null);
                  window.requestAnimationFrame(() => {
                    const node = inputRef.current;
                    if (!node) return;
                    node.focus();
                    node.setSelectionRange(next.caret, next.caret);
                  });
                }}
              >
                <Portrait user={friend} />
                <span>{friend.display_name || friend.handle}</span>
                <span className="font-mono text-caption text-muted">@{friend.handle}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-space-lg border-t border-border px-space-sm py-space-sm">
        <label htmlFor={`picture-${post.score_id}`} className="inline-flex cursor-pointer text-primary hover:text-secondary">
          <MediaMark className="h-5 w-5" />
        </label>
        <input
          id={`picture-${post.score_id}`}
          aria-label="Picture"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0] || null;
            event.target.value = '';
            setGifUrl('');
            setPicture(file);
          }}
        />
        <button
          type="button"
          aria-label="GIF"
          onPointerDown={keepKeyboardForPointerSelect}
          onMouseDown={keepKeyboardForPointerSelect}
          onClick={() => setGifOpen(true)}
          className="inline-flex text-primary hover:text-secondary"
        >
          <GifMark className="h-5 w-8" />
        </button>
        <button
          type="submit"
          onPointerDown={keepKeyboardForPointerSelect}
          onMouseDown={keepKeyboardForPointerSelect}
          className={`${inkButtonClass} ml-auto`}
        >
          Post
        </button>
      </div>
    </form>
  ) : (
    <button
      type="button"
      onClick={() => notifyLoginRequired('comment')}
      className={`${inkButtonClass} mt-space-sm shrink-0`}
    >
      Comment
    </button>
  );

  return (
    <>
      <div className="mt-space-lg">
        <div className="flex items-baseline justify-between border-b-2 border-primary pb-space-xs">
          <h2 className="font-masthead text-headline-md text-primary">Comments</h2>
          <span className="font-mono text-caption tabular-nums text-muted">{(comments || []).length}</span>
        </div>
        {error ? <p role="alert" className="mt-space-sm font-sans text-body-md text-error">{error}</p> : null}
        {(comments || []).map((comment) => {
          const mine = Number(comment.user?.user_id) === Number(viewerId);
          const liked = Boolean(comment.liked);
          const likeCount = Number(comment.like_count) || 0;
          const likeLabel = `${liked ? 'Liked' : 'Like'} ${likeCount}`;
          const profile = comment.user?.handle ? `/profile/${comment.user.handle}` : '';
          return (
            <div key={comment.comment_id} className="flex gap-space-sm border-b border-border py-space-sm">
              <Portrait user={comment.user} className="h-8 w-8 shrink-0" />
              <div className="min-w-0 flex-1">
                {profile ? (
                  <Link to={profile} className="font-sans text-caption text-muted hover:text-primary">{nameOf(comment.user)}</Link>
                ) : (
                  <p className="font-sans text-caption text-muted">{nameOf(comment.user)}</p>
                )}
                {comment.body ? <CommentBody body={comment.body} /> : null}
                {comment.image_url ? (
                  <button type="button" aria-label="Open picture" onClick={() => setViewer(comment.image_url)} className="mt-space-sm block max-w-full cursor-pointer text-left">
                    <img src={comment.image_url} alt="Picture" className="max-h-64 max-w-full border border-border object-contain object-left" />
                  </button>
                ) : null}
                <div className="mt-space-sm flex items-center gap-space-lg">
                  <button
                    type="button"
                    aria-label={likeLabel}
                    aria-pressed={liked}
                    data-track="Like comment"
                    onClick={() => toggleLike(comment)}
                    className={`inline-flex items-center gap-space-xs font-mono text-caption ${liked ? 'text-secondary' : 'text-muted hover:text-primary'}`}
                  >
                    <LikeMark filled={liked} />
                    {likeCount}
                  </button>
                  {mine ? (
                    <button type="button" onClick={() => remove(comment.comment_id)} className="font-sans text-caption text-muted hover:text-primary">
                      Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-track="Flag comment"
                      onClick={() => (viewerId ? setFlagId(comment.comment_id) : notifyLoginRequired('comment'))}
                      className="font-sans text-caption text-muted hover:text-primary"
                    >
                      Flag
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {pinned ? null : composer}
        <div ref={endRef} />
      </div>
      {pinned && composerHost ? createPortal(composer, composerHost) : null}
      {viewer ? <PhotoViewer src={viewer} onClose={() => setViewer('')} /> : null}
      {flagId ? (
        <FlagComment
          sending={flagSending}
          onClose={() => !flagSending && setFlagId(null)}
          onSubmit={submitFlag}
        />
      ) : null}
      {gifOpen ? (
        <GifPicker
          onClose={() => setGifOpen(false)}
          onPick={(url) => {
            setPicture(null);
            setPreviewUrl('');
            setGifUrl(url);
          }}
        />
      ) : null}
    </>
  );
};

const scoreOf = (result) => {
  if (!result) return '—';
  const text = formatResult(result);
  return text || '—';
};

const LEFT_SNIPPET_SLUGS = new Set(['songless', 'time-guesser', 'closest-to-the-pin']);

const GAME_TOP_RULE = {
  'map-tap': 'border-t-game-map-tap',
  krillion: 'border-t-game-krillion',
  'size-it-up': 'border-t-game-size-it-up',
  wordle: 'border-t-game-wordle',
  redactle: 'border-t-game-redactle',
  'time-guesser': 'border-t-game-time-guesser',
  semantle: 'border-t-game-semantle',
  farflung: 'border-t-game-farflung',
  eraly: 'border-t-game-eraly',
  fermi: 'border-t-game-fermi',
  noillirk: 'border-t-game-noillirk',
  'world-warp': 'border-t-game-world-warp',
  travle: 'border-t-game-travle',
  medrare: 'border-t-game-medrare',
  blird: 'border-t-game-blird',
  'krillion-nyc': 'border-t-game-krillion-nyc',
  songless: 'border-t-game-songless',
  'closest-to-the-pin': 'border-t-game-closest-to-the-pin',
  scorillion: 'border-t-game-scorillion',
  'deep-sleeper': 'border-t-game-deep-sleeper',
  glyph: 'border-t-game-glyph',
  globle: 'border-t-game-globle',
  flagle: 'border-t-game-flagle',
  'paint-swirl': 'border-t-game-paint-swirl',
  cinenerdle: 'border-t-game-cinenerdle',
};

const gameTopRule = (slug) => GAME_TOP_RULE[slug] || 'border-t-primary';

const FeedSnippet = ({ text, href, className, slug }) => {
  const boxRef = useRef(null);
  const textRef = useRef(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const node = textRef.current;
    if (!box || !node) return undefined;

    let cancelled = false;
    const fit = () => {
      if (cancelled) return;
      node.style.setProperty('--feed-snippet-scale', '1');
      const style = window.getComputedStyle(box);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const scale = snippetFitScale(
        box.clientWidth - padX,
        box.clientHeight - padY,
        node.offsetWidth,
        node.offsetHeight
      );
      node.style.setProperty('--feed-snippet-scale', String(scale));
    };

    fit();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    observer?.observe(box);
    document.fonts?.ready?.then(fit);
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [text]);

  const paste = (
    <pre ref={textRef} className={`feed-snippet max-w-full whitespace-pre-wrap ${LEFT_SNIPPET_SLUGS.has(slug) ? 'text-left' : 'text-center'} font-mono text-body-md text-primary`}>
      {text}
    </pre>
  );

  return (
    <div ref={boxRef} className={className}>
      {href ? (
        <Link to={href} className="max-w-full text-primary">
          {paste}
        </Link>
      ) : paste}
    </div>
  );
};

const SealStrip = ({ trophies = [] }) => {
  const seals = Array.isArray(trophies) ? trophies.slice(0, 3) : [];
  if (!seals.length) return null;
  return (
    <div className="mt-space-sm flex flex-wrap items-center justify-end gap-space-sm">
      {seals.map((row) => (
        <TrophyTip
          key={`${row.trophy_id}:${row.game_id || 0}:${row.source_score_id || 0}`}
          trophyId={row.trophy_id}
          title={row.title}
          description={row.description}
          gameSlug={row.game_slug}
          className="h-8 w-8"
        />
      ))}
    </div>
  );
};

const ScoreCaption = ({ post, mine, played, onChange, editing = false, onEditingChange }) => {
  const [revealed, setRevealed] = useState(false);
  const [draft, setDraft] = useState(post.caption || '');
  const [pending, setPending] = useState(false);
  const caption = typeof post.caption === 'string' ? post.caption.trim() : '';
  const fieldId = `score-caption-${post.score_id}`;

  useEffect(() => {
    if (editing) setDraft(typeof post.caption === 'string' ? post.caption : '');
  }, [editing, post.caption]);

  const save = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    const next = draft.trim();
    if (pending || !next) return;
    setPending(true);
    const adding = !caption;
    try {
      if (post.local) {
        const saved = updateGuestCaption(post.score_id, next);
        onChange?.({ ...post, caption: saved });
      } else {
        const saved = await setScoreCaption(post.score_id, next);
        onChange?.({ ...post, caption: saved?.caption || next });
      }
      const scoreId = Number(post.score_id);
      sendBeacon({
        event: 'element_click',
        element: adding ? 'Caption Added' : 'Caption Edited',
        score_id: Number.isInteger(scoreId) && scoreId > 0 ? scoreId : undefined,
        game_slug: post.game?.slug || undefined,
      });
      onEditingChange?.(false);
    } catch (err) {
      toast.error(err.message || 'Could not save the caption');
    } finally {
      setPending(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={save} className="mt-space-md" onClick={(event) => event.stopPropagation()}>
        <label htmlFor={fieldId} className={labelClass}>Caption</label>
        <CaptionField id={fieldId} value={draft} onChange={setDraft} />
        <div className="mt-space-sm flex gap-space-sm">
          <button type="submit" disabled={pending || !draft.trim()} className={inkButtonClass}>Save</button>
          <button type="button" onClick={() => onEditingChange?.(false)} className={ruleButtonClass}>Cancel</button>
        </div>
      </form>
    );
  }

  if (!caption) return null;

  if (!mine && !played && !revealed) {
    return (
      <button
        type="button"
        aria-label="Show caption"
        onClick={(event) => {
          event.stopPropagation();
          setRevealed(true);
          const scoreId = Number(post.score_id);
          sendBeacon({
            event: 'element_click',
            element: 'Caption Unblurred',
            score_id: Number.isInteger(scoreId) && scoreId > 0 ? scoreId : undefined,
            game_slug: post.game?.slug || undefined,
          });
        }}
        className="mt-space-md block max-w-full text-left"
      >
        <span aria-hidden="true" className="block select-none font-sans text-body-md text-primary blur-lg">{caption}</span>
      </button>
    );
  }

  return (
    <MentionText text={caption} className="mt-space-md font-sans text-body-md text-primary whitespace-pre-wrap" />
  );
};

const CompareTable = ({ post, viewer, viewerScore, dayAverage, caption = null }) => {
  const rows = [
    { key: 'author', user: post.user, result: post },
  ];
  if (viewerScore) rows.push({ key: 'you', user: viewer, result: viewerScore });
  rows.push({ key: 'average', result: dayAverage });
  const who = (row) => {
    if (row.key === 'average') {
      return (
        <span className="inline-flex min-w-0 items-center gap-space-sm">
          <span className="wordmark-plate px-space-sm py-space-xs">
            <img src={wordmark} alt="The Daily Score" className="h-12 w-auto object-contain" />
          </span>
          <span className="font-mono text-caption text-muted">(AVG)</span>
        </span>
      );
    }
    const label = row.key === 'you' ? 'You' : nameOf(row.user);
    const face = <Portrait user={row.user} />;
    if (row.user?.handle) {
      return (
        <Link
          to={row.key === 'you' ? '/profile' : `/profile/${row.user.handle}`}
          className="inline-flex min-w-0 items-center gap-space-sm text-primary"
        >
          {face}
          <span className={`min-w-0 truncate ${linkClass}`}>{label}</span>
        </Link>
      );
    }
    return (
      <span className="inline-flex min-w-0 items-center gap-space-sm">
        {face}
        <span className="min-w-0 truncate font-sans text-body-md text-primary">{label}</span>
      </span>
    );
  };
  return (
    <ul className="mt-space-md space-y-space-md">
      {rows.map((row) => (
        <li key={row.key} className="border-b border-border pb-space-md">
          <div className="flex items-center justify-between gap-space-md">
            {who(row)}
            <p className="shrink-0 text-right font-mono text-headline-md text-primary">{scoreOf(row.result)}</p>
          </div>
          {row.key === 'author' ? caption : null}
          {row.result?.snippet ? (
            <pre className="mt-space-sm whitespace-pre-wrap font-mono text-caption text-primary">{row.result.snippet}</pre>
          ) : null}
          {row.key === 'average' ? null : <SealStrip trophies={row.result?.featured_trophies} />}
        </li>
      ))}
    </ul>
  );
};

export const ScoreCard = ({
  post,
  viewerId,
  viewer = null,
  detail = false,
  viewerScore = null,
  dayAverage = null,
  onChange,
  editingCaption = false,
  onEditingCaption,
}) => {
  const navigate = useNavigate();
  const likeLock = useRef(false);
  const shareLock = useRef(false);
  const scrollRef = useRef(null);
  const [composerHost, setComposerHost] = useState(null);
  const when = relativeTime(post.created_at);

  const toggleLike = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!viewerId || post.local) {
      notifyLoginRequired('like');
      return;
    }
    if (likeLock.current) return;
    likeLock.current = true;
    const previous = post;
    const liked = !post.liked;
    onChange({
      ...post,
      liked,
      like_count: Math.max(0, post.like_count + (liked ? 1 : -1)),
    });
    try {
      const next = liked ? await likeScore(post.score_id) : await unlikeScore(post.score_id);
      onChange({ ...previous, liked: next.liked, like_count: next.like_count });
    } catch (err) {
      onChange(previous);
      toast.error(err.message || 'Could not like');
    } finally {
      likeLock.current = false;
    }
  };

  const shareScore = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (post.local || shareLock.current) return;
    shareLock.current = true;
    try {
      let target = post;
      let rank = post.global_rank;
      if (rank == null) {
        const data = await fetchPost(post.score_id);
        target = data.post || post;
        rank = data.post?.global_rank ?? null;
      }
      await copyText(formatScoreShare(target, rank));
      toast.success('Copied');
    } catch (err) {
      toast.error(err.message || 'Could not share');
    } finally {
      shareLock.current = false;
    }
  };

  const openPost = (event) => {
    if (detail || post.local) return;
    const interactive = event.target.closest('a, button, input, textarea, label');
    if (interactive) return;
    navigate(`/post/${post.score_id}`);
  };

  const featured = Array.isArray(post.featured_trophies) ? post.featured_trophies.slice(0, 3) : [];
  const slug = post.game?.slug || '';
  const mine = Boolean(post.local) || (viewerId != null && Number(post.user?.user_id) === Number(viewerId));
  const played = Boolean(post.viewer_played) || (!viewerId && guestFiledPuzzle(slug, post.puzzle_number));
  const caption = (
    <ScoreCaption
      post={post}
      mine={mine}
      played={played || mine}
      onChange={onChange}
      editing={detail && editingCaption}
      onEditingChange={onEditingCaption}
    />
  );
  const person = post.local ? (
    <span className="block truncate text-center font-sans text-caption text-primary">{nameOf(post.user)}</span>
  ) : (
    <Link
      to={`/post/${post.score_id}`}
      className="block truncate text-center font-sans text-caption text-primary underline decoration-primary underline-offset-2 hover:text-secondary hover:decoration-secondary"
      onClick={(event) => event.stopPropagation()}
    >
      {nameOf(post.user)}
    </Link>
  );

  const face = post.local ? (
    <Portrait user={post.user} className={`${detail ? 'h-8 w-8' : 'h-12 w-12'} shrink-0`} />
  ) : (
    <Link
      to={`/post/${post.score_id}`}
      aria-label={nameOf(post.user)}
      className="inline-flex shrink-0"
      onClick={(event) => event.stopPropagation()}
    >
      <Portrait user={post.user} className={`${detail ? 'h-8 w-8' : 'h-12 w-12'} shrink-0`} />
    </Link>
  );
  const feedName = slug === 'closest-to-the-pin' ? 'CTTP' : post.game?.name;
  const boardHref = `/board?game=${encodeURIComponent(post.game?.slug || '')}&period=today${
    post.game?.slug === 'redactle' || post.game?.slug === 'semantle' ? '&hints=none' : ''
  }${post.game?.slug === 'songless' ? '&category=all' : ''}`;

  const likeLabel = `${post.liked ? 'Liked' : 'Like'} ${post.like_count}`;
  const commentLabel = `Comment ${post.comment_count}`;
  const thread = detail ? (
    <CommentList
      post={post}
      viewerId={viewerId}
      scrollRef={scrollRef}
      composerHost={composerHost}
      onCount={(delta) => onChange({ ...post, comment_count: Math.max(0, post.comment_count + delta) })}
    />
  ) : null;

  const likeButton = (
    <button
      type="button"
      aria-label={likeLabel}
      data-track="Like"
      data-track-score={post.score_id}
      aria-pressed={post.liked}
      onClick={toggleLike}
      className={`inline-flex items-center justify-center gap-space-xs ${
        detail ? 'font-mono text-caption' : 'flex-1 py-space-sm font-mono text-body-md'
      } ${post.liked ? 'text-secondary' : 'text-muted hover:text-primary'}`}
    >
      <LikeMark filled={post.liked} className={detail ? undefined : 'h-6 w-6'} />
      {post.like_count}
    </button>
  );
  const commentControl = detail || post.local ? (
    <span className={`inline-flex items-center justify-center gap-space-xs text-muted ${
      detail ? 'font-mono text-caption' : 'flex-1 py-space-sm font-mono text-body-md'
    }`}
    >
      <CommentMark className={detail ? undefined : 'h-6 w-6'} />
      {post.comment_count}
    </span>
  ) : (
    <Link
      to={`/post/${post.score_id}`}
      aria-label={commentLabel}
      data-track="Comment"
      data-track-score={post.score_id}
      className={`inline-flex items-center justify-center gap-space-xs text-muted hover:text-primary ${
        detail ? 'font-mono text-caption' : 'flex-1 py-space-sm font-mono text-body-md'
      }`}
    >
      <CommentMark className={detail ? undefined : 'h-6 w-6'} />
      {post.comment_count}
    </Link>
  );
  const copyButton = post.local ? null : (
    <button
      type="button"
      aria-label="Copy score"
      data-track="Copy score"
      data-track-game={post.game?.slug || post.slug || undefined}
      data-track-score={post.score_id}
      onClick={shareScore}
      className={`inline-flex items-center justify-center gap-space-xs text-muted hover:text-primary ${
        detail ? 'font-mono text-caption' : 'flex-1 py-space-sm font-mono text-body-md'
      }`}
    >
      <CopyMark className={detail ? undefined : 'h-6 w-6'} />
    </button>
  );
  const trophyMarks = featured.length ? (
    <div className="flex flex-col items-end gap-space-sm">
      <p className="font-sans text-kicker uppercase tracking-kicker text-muted">Achievements</p>
      <div className="flex flex-wrap items-center justify-end gap-space-sm">
        {featured.map((row) => (
          <TrophyTip
            key={`${row.trophy_id}:${row.game_id || 0}:${row.source_score_id || 0}`}
            trophyId={row.trophy_id}
            title={row.title}
            description={row.description}
            className="h-8 w-8"
          />
        ))}
      </div>
    </div>
  ) : null;

  const feedScore = (
    <p className="font-mono text-headline-xl text-primary">{formatResult(post)}</p>
  );
  const snippetClass = 'feed-snippet-box flex min-h-32 min-w-0 items-center justify-center border border-border bg-inset p-space-xs';
  const feedResult = (
    <div className="mt-space-md">
      {post.snippet ? (
        <FeedSnippet
          text={post.snippet}
          href={post.local ? null : `/post/${post.score_id}`}
          className={snippetClass}
          slug={slug}
        />
      ) : null}
      {trophyMarks ? (
        <div className="mt-space-sm mb-space-md flex justify-end">
          {trophyMarks}
        </div>
      ) : null}
    </div>
  );

  const body = detail ? (
    <>
      <div className="flex items-start justify-between gap-space-md">
        <div className="flex items-center gap-space-md whitespace-nowrap">
          {when ? (
            <time dateTime={post.created_at} className="font-mono text-caption text-muted">
              {when}
            </time>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-space-sm">
          <Link
            to={boardHref}
            onClick={(event) => event.stopPropagation()}
            className="inline-flex items-center gap-space-sm text-secondary underline decoration-secondary underline-offset-2 hover:text-primary"
          >
            <span className="text-right">
              <span className="block font-sans text-kicker uppercase tracking-kicker">{feedName}</span>
              <span className="block font-mono text-caption text-muted no-underline">#{post.puzzle_number}</span>
            </span>
            <GameLogo slug={post.game?.slug} className="h-8 w-8" />
          </Link>
        </div>
      </div>
      <div className="mt-space-md">
        <CompareTable
          post={post}
          viewer={viewer}
          viewerScore={viewerScore}
          dayAverage={dayAverage}
          caption={caption}
        />
      </div>
      <div className="mt-space-md flex items-center gap-space-lg">
        {likeButton}
        {commentControl}
        {copyButton}
      </div>
      {thread}
    </>
  ) : (
    <>
      <div className="grid grid-cols-3 items-start gap-space-sm">
        <div className="flex min-w-0 flex-col items-center gap-space-xs">
          <div className="flex h-12 w-full items-center justify-center">
            {face}
          </div>
          <div className="min-w-0 w-full">
            {person}
          </div>
        </div>
        <Link
          to={boardHref}
          onClick={(event) => event.stopPropagation()}
          className="flex min-w-0 flex-col items-center gap-space-xs text-primary"
        >
          <span className="flex h-12 w-full items-center justify-center">
            <GameLogo slug={post.game?.slug} className="h-12 w-12" />
          </span>
          <span className="w-full truncate text-center font-sans text-caption text-primary">{feedName}</span>
        </Link>
        <div className="flex min-w-0 flex-col items-center gap-space-xs">
          <div className="flex h-12 w-full items-center justify-center">
            {post.local ? (
              feedScore
            ) : (
              <Link to={`/post/${post.score_id}`} className="text-primary">
                {feedScore}
              </Link>
            )}
          </div>
          {when ? (
            <time dateTime={post.created_at} className="block w-full text-center font-mono text-caption text-muted">
              {when}
            </time>
          ) : null}
        </div>
      </div>
      {caption}
      {feedResult}
      <div className="flex w-full items-stretch">
        {likeButton}
        {commentControl}
        {copyButton}
      </div>
    </>
  );

  if (detail) {
    return (
      <article className={`flex min-h-0 flex-1 flex-col border-t-2 ${gameTopRule(slug)}`} onClick={openPost}>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto py-space-md">
          {body}
        </div>
        <div ref={setComposerHost} className="shrink-0 border-t-2 border-primary pt-space-sm" />
      </article>
    );
  }

  return (
    <article className={`border-b border-border border-t-2 py-space-lg ${gameTopRule(slug)}`} onClick={openPost}>
      {body}
    </article>
  );
};

const mergePosts = (serverPosts, includeLocal) => {
  const local = includeLocal ? guestFeedPosts() : [];
  return [...local, ...(serverPosts || [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
};

const ScoreFeed = ({ feedScope = 'everyone' }) => {
  const user = useSelector(selectUser);
  const activeScope = feedScope === 'friends' ? 'friends' : 'everyone';
  const [posts, setPosts] = useState(() => {
    const cached = visitRead(user?.user_id, 'feed');
    if (!cached) return null;
    const cachedScope = cached.scope === 'friends' ? 'friends' : 'everyone';
    const wanted = feedScope === 'friends' ? 'friends' : 'everyone';
    if (cachedScope !== wanted) return null;
    return mergePosts(Array.isArray(cached.posts) ? cached.posts : [], !user?.user_id);
  });
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const includeLocal = !user?.user_id;
    const cached = visitRead(user?.user_id, 'feed');
    const cachedScope = cached?.scope === 'friends' ? 'friends' : 'everyone';
    if (cached && cachedScope === activeScope) {
      setPosts(mergePosts(Array.isArray(cached.posts) ? cached.posts : [], includeLocal));
    } else if (cached) {
      setPosts(null);
    }
    const load = () => {
      fetchFeed({ scope: activeScope === 'friends' ? 'friends' : 'global' })
        .then((data) => {
          visitWrite(user?.user_id, 'feed', '', data);
          if (!cancelled) {
            setPosts(mergePosts(Array.isArray(data?.posts) ? data.posts : [], includeLocal));
            setError('');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setPosts((current) => current || (includeLocal ? guestFeedPosts() : []));
            setError(err.message || 'Could not load the feed');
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
      const cached = visitRead(user?.user_id, 'feed');
      if (cached) {
        visitWrite(user?.user_id, 'feed', '', {
          ...cached,
          posts: (cached.posts || []).map((post) => (post.score_id === next.score_id ? next : post)),
        });
      }
      return updated;
    });
  };

  return (
    <section aria-label="Feed" className="w-full">
      {error ? (
        <p role="alert" className="mt-space-lg font-sans text-body-md text-error">{error}</p>
      ) : null}
      {!posts && !error ? <Loading /> : null}
      {posts && posts.length === 0 && !error ? (
        <p className="mt-space-xl font-masthead text-headline-md text-primary">No scores yet.</p>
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

export default ScoreFeed;

import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import BackBar from '../components/Nav/BackBar';
import { MastheadSlot } from '../components/Layout/MastheadSlot';
import { LikeMark, PencilMark } from '../components/Brand/Marks';
import { Portrait } from '../components/Home/ScoreFeed';
import { inkButtonClass, ruleButtonClass } from '../components/Auth/AuthPageLayout';
import { KeyboardClearance } from '../components/Keyboard/KeyboardClearance';
import { ReleaseNotesEditor, ReleaseNotesView } from '../components/Home/ReleaseNotes';
import { newsStoryKicker, newsStoryKickerClass, newsStoryPanel, parseReleaseNotes, releaseNotesHaveText, saveNewsReleaseNotes, serializeReleaseNotes } from '../helpers/newsHelpers';
import {
  deleteNewsComment,
  fetchNewsStory,
  likeNewsComment,
  likeNewsStory,
  postNewsComment,
  unlikeNewsComment,
  unlikeNewsStory,
} from '../helpers/newsHelpers';
import { notifyLoginRequired } from '../helpers/loginRequired';
import { selectUser } from '../store/auth.reducer';
import { visitRead, visitWrite } from '../utils/visitCache';
import { formatPuzzleDay } from '../utils/relativeTime';
import Loading from '../components/Loading/Loading';

const nameOf = (user) => user?.display_name || user?.handle || 'Reader';

const NewsStory = () => {
  const { storyKey } = useParams();
  const user = useSelector(selectUser);
  const cached = visitRead(user?.user_id, 'news-story', String(storyKey));
  const [story, setStory] = useState(() => cached?.story || null);
  const [comments, setComments] = useState(() => cached?.comments || []);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesValue, setNotesValue] = useState([]);
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const stored = visitRead(user?.user_id, 'news-story', String(storyKey));
    setStory(stored?.story || null);
    setComments(stored?.comments || []);
    setEditingNotes(false);
    setError('');
    fetchNewsStory(storyKey)
      .then((data) => {
        visitWrite(user?.user_id, 'news-story', String(storyKey), data);
        if (!cancelled) {
          setStory(data.story || null);
          setComments(data.comments || []);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Story not found');
      });
    return () => {
      cancelled = true;
    };
  }, [storyKey, user?.user_id]);

  const toggleLike = async () => {
    if (!user?.user_id) {
      notifyLoginRequired('like');
      return;
    }
    if (!story) return;
    const previous = story;
    const liked = !story.liked;
    setStory({
      ...story,
      liked,
      like_count: Math.max(0, (Number(story.like_count) || 0) + (liked ? 1 : -1)),
    });
    try {
      const next = liked ? await likeNewsStory(story.id) : await unlikeNewsStory(story.id);
      setStory((current) => ({ ...current, liked: next.liked, like_count: next.like_count }));
    } catch (err) {
      setStory(previous);
      toast.error(err.message || 'Could not like');
    }
  };

  const send = async (event) => {
    event.preventDefault();
    if (!user?.user_id) {
      notifyLoginRequired('comment');
      return;
    }
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    try {
      const saved = await postNewsComment(storyKey, body);
      setComments((current) => [...current, saved.comment]);
      setStory((current) => current ? { ...current, comment_count: (Number(current.comment_count) || 0) + 1 } : current);
    } catch (err) {
      setDraft(body);
      toast.error(err.message || 'Could not comment');
    }
  };

  const toggleCommentLike = async (comment) => {
    if (!user?.user_id) {
      notifyLoginRequired('like');
      return;
    }
    const liked = !comment.liked;
    setComments((current) => current.map((row) => (
      row.comment_id === comment.comment_id
        ? { ...row, liked, like_count: Math.max(0, (Number(row.like_count) || 0) + (liked ? 1 : -1)) }
        : row
    )));
    try {
      const next = liked ? await likeNewsComment(comment.comment_id) : await unlikeNewsComment(comment.comment_id);
      setComments((current) => current.map((row) => (
        row.comment_id === comment.comment_id ? { ...row, liked: next.liked, like_count: next.like_count } : row
      )));
    } catch (err) {
      toast.error(err.message || 'Could not like');
    }
  };

  const startNotesEdit = () => {
    setNotesValue(parseReleaseNotes(story.body));
    setEditingNotes(true);
  };

  const saveNotes = async (event) => {
    event.preventDefault();
    const body = serializeReleaseNotes(notesValue);
    if (!releaseNotesHaveText(notesValue) || savingNotes) return;
    setSavingNotes(true);
    try {
      const saved = await saveNewsReleaseNotes(storyKey, body);
      const nextStory = saved.story || { ...story, body };
      setStory(nextStory);
      visitWrite(user?.user_id, 'news-story', String(storyKey), {
        story: nextStory,
        comments: saved.comments || comments,
      });
      setEditingNotes(false);
    } catch (err) {
      toast.error(err.message || 'Could not save release notes');
    } finally {
      setSavingNotes(false);
    }
  };

  const remove = async (commentId) => {
    const previous = comments;
    setComments(previous.filter((comment) => comment.comment_id !== commentId));
    try {
      await deleteNewsComment(commentId);
      setStory((current) => current ? { ...current, comment_count: Math.max(0, (Number(current.comment_count) || 0) - 1) } : current);
    } catch (err) {
      setComments(previous);
      toast.error(err.message || 'Could not delete comment');
    }
  };

  return (
    <div className="mx-auto flex h-full min-h-0 w-full flex-col lg:max-w-measure">
      <BackBar fallback="/" sheet action={<MastheadSlot />}>
        {error ? <p role="alert" className="mt-space-lg shrink-0 font-sans text-body-md text-error">{error}</p> : null}
        {!story && !error ? <Loading /> : null}
        {story ? (
          <div className="mt-space-md flex min-h-0 flex-1 flex-col">
            <article className={`px-space-md py-space-md ${newsStoryPanel(story)}`}>
              <p className={newsStoryKickerClass(story)}>
                {newsStoryKicker(story)}
              </p>
              <h1 className="mt-space-sm font-masthead text-headline-md text-balance">{story.headline}</h1>
              {story.kind === 'tiktok' && story.created_at ? (
                <p className="mt-space-xs font-mono text-caption text-muted">
                  {formatPuzzleDay(String(story.created_at).slice(0, 10))}
                </p>
              ) : null}
            </article>
            {story.kind === 'product_update' ? (
              <div className="mt-space-lg">
                <div className="flex items-center justify-between gap-space-md border-b-2 border-primary pb-space-xs">
                  <h2 className="font-masthead text-headline-md text-primary">Release Notes</h2>
                  {user?.is_admin && !editingNotes ? (
                    <button
                      type="button"
                      aria-label="Edit release notes"
                      onClick={startNotesEdit}
                      className="inline-flex shrink-0 items-center gap-space-xs py-space-sm font-sans text-body-md text-primary hover:text-secondary"
                    >
                      <PencilMark />
                      Edit
                    </button>
                  ) : null}
                </div>
                {editingNotes ? (
                  <KeyboardClearance className="mt-space-md">
                    <form onSubmit={saveNotes}>
                      <ReleaseNotesEditor
                        key={story.id}
                        initialValue={notesValue}
                        onChange={setNotesValue}
                      />
                      <div className="mt-space-sm flex gap-space-sm">
                        <button type="submit" disabled={savingNotes || !releaseNotesHaveText(notesValue)} className={inkButtonClass}>Save</button>
                        <button type="button" onClick={() => setEditingNotes(false)} className={ruleButtonClass}>Cancel</button>
                      </div>
                    </form>
                  </KeyboardClearance>
                ) : (
                  <ReleaseNotesView body={story.body} />
                )}
              </div>
            ) : null}
            <div className="mt-space-sm flex items-center gap-space-md">
              <button
                type="button"
                aria-label={`${story.liked ? 'Liked' : 'Like'} ${story.like_count || 0}`}
                aria-pressed={Boolean(story.liked)}
                onClick={toggleLike}
                className={`inline-flex items-center gap-space-xs font-mono text-caption ${story.liked ? 'text-secondary' : 'text-muted hover:text-primary'}`}
              >
                <LikeMark filled={Boolean(story.liked)} />
                {story.like_count || 0}
              </button>
            </div>
            <div className="mt-space-lg">
              <div className="flex items-baseline justify-between border-b-2 border-primary pb-space-xs">
                <h2 className="font-masthead text-headline-md text-primary">Comments</h2>
                <span className="font-mono text-caption tabular-nums text-muted">{comments.length}</span>
              </div>
              {comments.map((comment) => {
                const mine = Number(comment.user?.user_id) === Number(user?.user_id);
                const liked = Boolean(comment.liked);
                const likeCount = Number(comment.like_count) || 0;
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
                      {comment.body ? <p className="mt-space-xs font-sans text-body-md text-primary">{comment.body}</p> : null}
                      <div className="mt-space-sm flex items-center gap-space-lg">
                        <button
                          type="button"
                          aria-label={`${liked ? 'Liked' : 'Like'} ${likeCount}`}
                          aria-pressed={liked}
                          onClick={() => toggleCommentLike(comment)}
                          className={`inline-flex items-center gap-space-xs font-mono text-caption ${liked ? 'text-secondary' : 'text-muted hover:text-primary'}`}
                        >
                          <LikeMark filled={liked} />
                          {likeCount}
                        </button>
                        {mine ? (
                          <button type="button" onClick={() => remove(comment.comment_id)} className="font-sans text-caption text-muted hover:text-primary">
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
              {user?.user_id ? (
                <form onSubmit={send} className="mt-space-md border border-border-strong">
                  <textarea
                    aria-label="Comment"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    rows={2}
                    placeholder="Comment"
                    className="w-full resize-none bg-background px-space-sm pt-space-sm text-base text-primary outline-none"
                  />
                  <div className="flex justify-end px-space-sm py-space-sm">
                    <button type="submit" className={inkButtonClass}>Post</button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => notifyLoginRequired('comment')}
                  className={`${inkButtonClass} mt-space-sm`}
                >
                  Comment
                </button>
              )}
            </div>
          </div>
        ) : null}
      </BackBar>
    </div>
  );
};

export default NewsStory;

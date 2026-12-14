import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import BackBar from '../components/Nav/BackBar';
import { MastheadSlot } from '../components/Layout/MastheadSlot';
import { PencilMark } from '../components/Brand/Marks';
import { ScoreCard } from '../components/Home/ScoreFeed';
import { selectUser } from '../store/auth.reducer';
import { fetchPost } from '../helpers/feedHelpers';

const Post = () => {
  const { scoreId } = useParams();
  const user = useSelector(selectUser);
  const [post, setPost] = useState(null);
  const [viewerScore, setViewerScore] = useState(null);
  const [dayAverage, setDayAverage] = useState(null);
  const [playedSlugs, setPlayedSlugs] = useState([]);
  const [editingCaption, setEditingCaption] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setPost(null);
    setViewerScore(null);
    setDayAverage(null);
    setEditingCaption(false);
    setError('');
    fetchPost(scoreId)
      .then((data) => {
        if (!cancelled) {
          setPost(data.post || null);
          setViewerScore(data.viewer_score || null);
          setDayAverage(data.day_average || null);
          setPlayedSlugs(Array.isArray(data.played) ? data.played : []);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Score not found');
      });
    return () => {
      cancelled = true;
    };
  }, [scoreId]);

  const mine = Boolean(user?.user_id) && Number(post?.user?.user_id) === Number(user.user_id);

  return (
    <div className="mx-auto flex h-full min-h-0 w-full flex-col lg:max-w-measure">
      <BackBar
        fallback="/"
        sheet
        action={(
          <div className="flex shrink-0 items-center gap-space-sm">
            <MastheadSlot />
            {mine ? (
              <button
                type="button"
                aria-label="Edit caption"
                onClick={() => setEditingCaption((open) => !open)}
                className="inline-flex shrink-0 items-center gap-space-xs py-space-sm font-sans text-body-md text-primary hover:text-secondary"
              >
                <PencilMark />
                Edit
              </button>
            ) : null}
          </div>
        )}
      >
        {error ? <p role="alert" className="mt-space-lg shrink-0 font-sans text-body-md text-error">{error}</p> : null}
        {post ? (
          <div className="mt-space-md flex min-h-0 flex-1 flex-col">
            <ScoreCard
              post={post}
              viewerId={user?.user_id}
              detail
              viewer={user}
              viewerScore={viewerScore}
              dayAverage={dayAverage}
              playedSlugs={playedSlugs}
              editingCaption={editingCaption}
              onEditingCaption={setEditingCaption}
              onChange={setPost}
            />
          </div>
        ) : null}
      </BackBar>
    </div>
  );
};

export default Post;

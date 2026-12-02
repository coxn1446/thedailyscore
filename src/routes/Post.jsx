import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import BackBar from '../components/Nav/BackBar';
import { ScoreCard } from '../components/Home/ScoreFeed';
import { selectUser } from '../store/auth.reducer';
import { fetchPost } from '../helpers/feedHelpers';

const Post = () => {
  const { scoreId } = useParams();
  const user = useSelector(selectUser);
  const [post, setPost] = useState(null);
  const [viewerScore, setViewerScore] = useState(null);
  const [dayAverage, setDayAverage] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setPost(null);
    setViewerScore(null);
    setDayAverage(null);
    setError('');
    fetchPost(scoreId)
      .then((data) => {
        if (!cancelled) {
          setPost(data.post || null);
          setViewerScore(data.viewer_score || null);
          setDayAverage(data.day_average || null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Score not found');
      });
    return () => {
      cancelled = true;
    };
  }, [scoreId]);

  return (
    <div className="mx-auto flex h-full min-h-0 w-full flex-col lg:max-w-measure">
      <BackBar fallback="/" sheet>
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
              onChange={setPost}
            />
          </div>
        ) : null}
      </BackBar>
    </div>
  );
};

export default Post;

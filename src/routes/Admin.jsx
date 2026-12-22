import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ruleButtonClass } from '../components/Auth/AuthPageLayout';
import {
  fetchBugReports,
  fetchCommentReports,
  fetchFeatureRequests,
  fetchGameRequests,
  markRequestsSeen,
  notifyAdminSeen,
  setBugHidden,
  setCommentReportHidden,
  setFeatureHidden,
  setGameRequestHidden,
} from '../helpers/adminHelpers';
import { selectUser } from '../store/auth.reducer';
import { visitRead, visitWrite } from '../utils/visitCache';

const formatWhen = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
};

const RequestRows = ({ rows, empty, pendingId, onHide, hiddenLabel, textOf, fromOf, idOf }) => {
  if (rows && !rows.length) {
    return <p className="mt-space-lg font-masthead text-headline-md text-primary">{empty}</p>;
  }
  if (!rows?.length) return null;
  return (
    <ul className="mt-space-lg min-w-0">
      {rows.map((row) => {
        const id = idOf(row);
        return (
          <li key={id} className="min-w-0 border-b border-border py-space-sm">
            <p className="min-w-0 break-words font-sans text-body-md text-primary">{textOf(row)}</p>
            <div className="mt-space-xs flex min-w-0 items-center justify-between gap-space-md">
              <p className="min-w-0 truncate font-sans text-body-md text-primary">{fromOf(row)}</p>
              <p className="shrink-0 font-mono text-caption text-muted">{formatWhen(row.created_at)}</p>
            </div>
            <button
              type="button"
              className={`${ruleButtonClass} mt-space-sm`}
              disabled={pendingId === id}
              onClick={() => onHide(row)}
            >
              {hiddenLabel}
            </button>
          </li>
        );
      })}
    </ul>
  );
};

const Admin = () => {
  const user = useSelector(selectUser);
  const cachedAdmin = visitRead(user?.user_id, 'admin', 'open');
  const [requests, setRequests] = useState(() => cachedAdmin?.requests || null);
  const [features, setFeatures] = useState(() => cachedAdmin?.features || null);
  const [reports, setReports] = useState(() => cachedAdmin?.reports || null);
  const [flags, setFlags] = useState(() => cachedAdmin?.flags || null);
  const [error, setError] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [pendingId, setPendingId] = useState(null);

  useEffect(() => {
    if (!user?.is_admin) return undefined;
    let cancelled = false;
    const cached = visitRead(user?.user_id, 'admin', showHidden ? 'hidden' : 'open');
    if (cached) {
      setRequests(cached.requests || []);
      setFeatures(cached.features || []);
      setReports(cached.reports || []);
      setFlags(cached.flags || []);
    }
    Promise.all([
      fetchGameRequests(showHidden),
      fetchFeatureRequests(showHidden),
      fetchBugReports(showHidden),
      fetchCommentReports(showHidden),
    ])
      .then(async ([games, ideas, bugs, flagged]) => {
        const filed = games.requests || [];
        const asked = ideas.features || [];
        const sent = bugs.reports || [];
        const comments = flagged.reports || [];
        visitWrite(user.user_id, 'admin', showHidden ? 'hidden' : 'open', {
          requests: filed,
          features: asked,
          reports: sent,
          flags: comments,
        });
        if (cancelled) return;
        setRequests(filed);
        setFeatures(asked);
        setReports(sent);
        setFlags(comments);
        if (!showHidden && (filed.some((row) => !row.seen) || asked.some((row) => !row.seen) || sent.some((row) => !row.seen) || comments.some((row) => !row.seen))) {
          await markRequestsSeen().catch(() => {});
          notifyAdminSeen();
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load requests.');
      });
    return () => {
      cancelled = true;
    };
  }, [user?.is_admin, showHidden]);

  const hide = async (kind, id) => {
    setPendingId(id);
    setError('');
    try {
      if (kind === 'game') await setGameRequestHidden(id, !showHidden);
      else if (kind === 'feature') await setFeatureHidden(id, !showHidden);
      else if (kind === 'comment') await setCommentReportHidden(id, !showHidden);
      else await setBugHidden(id, !showHidden);
      const drop = (rows) => (rows || []).filter((row) => {
        const rowId = row.request_id || row.feature_request_id || row.bug_report_id || row.report_id;
        return rowId !== id;
      });
      if (kind === 'game') setRequests(drop);
      else if (kind === 'feature') setFeatures(drop);
      else if (kind === 'comment') setFlags(drop);
      else setReports(drop);
    } catch (err) {
      setError(err.message || 'Could not update the request.');
    } finally {
      setPendingId(null);
    }
  };

  if (!user?.is_admin) return <Navigate to="/" replace />;

  const action = showHidden ? 'Unhide' : 'Hide';

  return (
    <section data-testid="desk-admin" className="w-full min-w-0 max-w-measure overflow-x-hidden border-t-2 border-primary pt-space-md">
      <div className="flex items-baseline justify-between gap-space-md">
        <h1 className="font-masthead text-headline-lg text-primary">Game requests</h1>
        <button
          type="button"
          aria-pressed={showHidden}
          onClick={() => setShowHidden((current) => !current)}
          className="font-sans text-kicker uppercase tracking-kicker text-primary underline decoration-primary underline-offset-2"
        >
          Hidden
        </button>
      </div>
      {error ? <p role="alert" className="mt-space-md font-sans text-body-md text-error">{error}</p> : null}
      <RequestRows
        rows={requests}
        empty="No requests."
        pendingId={pendingId}
        hiddenLabel={action}
        onHide={(row) => hide('game', row.request_id)}
        idOf={(row) => row.request_id}
        fromOf={(row) => row.display_name || row.handle}
        textOf={(row) => (
          <>
            {row.game_name}
            {row.note ? <span className="mt-space-xs block break-words font-mono text-caption text-muted">{row.note}</span> : null}
          </>
        )}
      />
      <h2 className="mt-space-xl font-masthead text-headline-md text-primary">Feature requests</h2>
      <RequestRows
        rows={features}
        empty="No requests."
        pendingId={pendingId}
        hiddenLabel={action}
        onHide={(row) => hide('feature', row.feature_request_id)}
        idOf={(row) => row.feature_request_id}
        fromOf={(row) => row.display_name || row.handle}
        textOf={(row) => <span className="block whitespace-pre-wrap break-words">{row.body}</span>}
      />
      <h2 className="mt-space-xl font-masthead text-headline-md text-primary">Flagged comments</h2>
      <RequestRows
        rows={flags}
        empty="No flags."
        pendingId={pendingId}
        hiddenLabel={action}
        onHide={(row) => hide('comment', row.report_id)}
        idOf={(row) => row.report_id}
        fromOf={(row) => row.display_name || row.handle}
        textOf={(row) => (
          <>
            {row.reason}
            {row.comment_body ? <span className="mt-space-xs block break-words font-mono text-caption text-muted">{row.comment_body}</span> : null}
            {row.details ? <span className="mt-space-xs block whitespace-pre-wrap break-words font-sans text-body-md text-primary">{row.details}</span> : null}
            {row.author_name ? <span className="mt-space-xs block font-sans text-caption text-muted">{row.author_name}</span> : null}
          </>
        )}
      />
      <h2 className="mt-space-xl font-masthead text-headline-md text-primary">Bug reports</h2>
      <RequestRows
        rows={reports}
        empty="No reports."
        pendingId={pendingId}
        hiddenLabel={action}
        onHide={(row) => hide('bug', row.bug_report_id)}
        idOf={(row) => row.bug_report_id}
        fromOf={(row) => row.display_name || row.handle}
        textOf={(row) => (
          <>
            {row.message}
            {row.detail ? <span className="mt-space-xs block whitespace-pre-wrap break-words font-mono text-caption text-muted">{row.detail}</span> : null}
          </>
        )}
      />
    </section>
  );
};

export default Admin;

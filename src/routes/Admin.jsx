import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { fieldClass, inkButtonClass, labelClass, ruleButtonClass } from '../components/Auth/AuthPageLayout';
import {
  fetchBugReports,
  approveOauthClient,
  rejectOauthClient,
  fetchCommentReports,
  fetchFeatureRequests,
  fetchGameRequests,
  fetchOauthClients,
  fetchSupportRequests,
  markRequestsSeen,
  notifyAdminSeen,
  replyBugReport,
  replyFeatureRequest,
  replyGameRequest,
  replySupportRequest,
  setBugHidden,
  setCommentReportHidden,
  setFeatureHidden,
  setGameRequestHidden,
  setSupportHidden,
} from '../helpers/adminHelpers';
import { portraitInitial } from '../helpers/portrait';
import { selectUser } from '../store/auth.reducer';
import { visitRead, visitWrite } from '../utils/visitCache';

const formatWhen = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
};

const SupportFace = ({ user, brand = false }) => {
  if (brand) {
    return (
      <img src="/favicon-32x32.png" alt="" className="h-8 w-8 shrink-0 border border-primary object-cover" />
    );
  }
  const name = user?.display_name || user?.handle || '';
  if (user?.portrait_url) {
    return <img src={user.portrait_url} alt="" className="h-8 w-8 shrink-0 border border-primary object-cover" />;
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center border border-primary bg-background font-masthead text-body-md text-primary"
    >
      {portraitInitial(name)}
    </span>
  );
};

const SupportThreads = ({ rows, empty, pendingId, hiddenLabel, onHide, onReply }) => {
  const [drafts, setDrafts] = useState({});
  if (rows && !rows.length) {
    return <p className="mt-space-lg font-masthead text-headline-md text-primary">{empty}</p>;
  }
  if (!rows?.length) return null;
  return (
    <ul className="mt-space-md min-w-0 border border-border divide-y divide-border">
      {rows.map((row) => {
        const id = row.support_request_id;
        const draft = drafts[id] ?? '';
        const messages = row.messages?.length
          ? row.messages
          : [
            { message_id: `${id}-open`, body: row.body, from_admin: false, author: row },
            ...(row.reply ? [{ message_id: `${id}-reply`, body: row.reply, from_admin: true }] : []),
          ];
        return (
          <li key={id} className="min-w-0 bg-background p-space-sm lg:p-space-md">
            <p className="font-sans text-kicker uppercase tracking-kicker text-secondary">Developer support</p>
            <p className="mt-space-xs font-sans text-caption text-muted">{row.display_name || row.handle}</p>
            {row.subject ? (
              <h3 className="mt-space-xs font-masthead text-headline-md text-primary text-balance">{row.subject}</h3>
            ) : null}
            <ol className="mt-space-sm space-y-space-sm">
              {messages.map((message) => (
                <li
                  key={message.message_id}
                  className={`flex min-w-0 items-start gap-space-sm ${message.from_admin ? 'flex-row-reverse' : ''}`}
                >
                  <SupportFace user={message.author || row} brand={message.from_admin} />
                  <p className="min-w-0 whitespace-pre-wrap break-words font-sans text-body-md text-primary">
                    {message.body}
                  </p>
                </li>
              ))}
            </ol>
            <div className="mt-space-sm min-w-0">
              <label htmlFor={`reply-${id}`} className={labelClass}>Reply</label>
              <textarea
                id={`reply-${id}`}
                value={draft}
                onChange={(event) => setDrafts((current) => ({ ...current, [id]: event.target.value }))}
                rows={3}
                maxLength={500}
                className={`${fieldClass} resize-none`}
              />
              <button
                type="button"
                className={`${inkButtonClass} mt-space-sm`}
                disabled={pendingId === id || !draft.trim()}
                onClick={async () => {
                  const saved = await onReply(row, draft);
                  if (saved !== false) setDrafts((current) => ({ ...current, [id]: '' }));
                }}
              >
                Send
              </button>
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

const RequestRows = ({ rows, empty, pendingId, onHide, onReply, hiddenLabel, textOf, fromOf, idOf, kicker, inset = false }) => {
  const [drafts, setDrafts] = useState({});
  const send = async (row, draft) => {
    const id = idOf(row);
    const saved = await onReply(row, draft);
    if (saved !== false) setDrafts((current) => ({ ...current, [id]: '' }));
  };
  if (rows && !rows.length) {
    return <p className="mt-space-lg font-masthead text-headline-md text-primary">{empty}</p>;
  }
  if (!rows?.length) return null;
  return (
    <ul className="mt-space-md min-w-0 border border-border divide-y divide-border">
      {rows.map((row) => {
        const id = idOf(row);
        const draft = drafts[id] ?? '';
        return (
          <li key={id} className={`min-w-0 p-space-sm lg:p-space-md ${inset ? 'bg-inset' : 'bg-background'}`}>
            {kicker ? (
              <p className={`font-sans text-kicker uppercase tracking-kicker ${inset ? 'text-error' : 'text-secondary'}`}>{kicker}</p>
            ) : null}
            <p className="mt-space-xs min-w-0 break-words font-sans text-body-md text-primary">{textOf(row)}</p>
            <div className="mt-space-xs flex min-w-0 items-center justify-between gap-space-md">
              <p className="min-w-0 truncate font-sans text-body-md text-primary">{fromOf(row)}</p>
              <p className="shrink-0 font-mono text-caption text-muted">{formatWhen(row.created_at)}</p>
            </div>
            {row.reply ? (
              <p className="mt-space-xs min-w-0 whitespace-pre-wrap break-words font-sans text-body-md text-primary">{row.reply}</p>
            ) : null}
            {onReply ? (
              <div className="mt-space-sm min-w-0">
                <label htmlFor={`reply-${id}`} className={labelClass}>Reply</label>
                <textarea
                  id={`reply-${id}`}
                  value={draft}
                  onChange={(event) => setDrafts((current) => ({ ...current, [id]: event.target.value }))}
                  rows={3}
                  maxLength={500}
                  className={`${fieldClass} resize-none`}
                />
                <button
                  type="button"
                  className={`${inkButtonClass} mt-space-sm`}
                  disabled={pendingId === id || !draft.trim()}
                  onClick={() => send(row, draft)}
                >
                  Send
                </button>
              </div>
            ) : null}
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
  const [support, setSupport] = useState(() => cachedAdmin?.support || null);
  const [clients, setClients] = useState(() => cachedAdmin?.clients || null);
  const [games, setGames] = useState(() => cachedAdmin?.games || []);
  const [slugs, setSlugs] = useState({});
  const [notes, setNotes] = useState({});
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
      setSupport(cached.support || []);
      setClients(cached.clients || []);
      setGames(cached.games || []);
    }
    Promise.all([
      fetchGameRequests(showHidden),
      fetchFeatureRequests(showHidden),
      fetchBugReports(showHidden),
      fetchCommentReports(showHidden),
      fetchSupportRequests(showHidden),
      fetchOauthClients(),
    ])
      .then(async ([gamesPayload, ideas, bugs, flagged, help, partners]) => {
        const filed = gamesPayload.requests || [];
        const asked = ideas.features || [];
        const sent = bugs.reports || [];
        const comments = flagged.reports || [];
        const notes = help.requests || [];
        const apps = partners.clients || [];
        const catalog = partners.games || [];
        visitWrite(user.user_id, 'admin', showHidden ? 'hidden' : 'open', {
          requests: filed,
          features: asked,
          reports: sent,
          flags: comments,
          support: notes,
          clients: apps,
          games: catalog,
        });
        if (cancelled) return;
        setRequests(filed);
        setFeatures(asked);
        setReports(sent);
        setFlags(comments);
        setSupport(notes);
        setClients(apps);
        setGames(catalog);
        if (!showHidden && (filed.some((row) => !row.seen) || asked.some((row) => !row.seen) || sent.some((row) => !row.seen) || comments.some((row) => !row.seen) || notes.some((row) => !row.seen))) {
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
      else if (kind === 'support') await setSupportHidden(id, !showHidden);
      else await setBugHidden(id, !showHidden);
      const drop = (rows) => (rows || []).filter((row) => {
        const rowId = row.request_id || row.feature_request_id || row.bug_report_id || row.report_id || row.support_request_id;
        return rowId !== id;
      });
      if (kind === 'game') setRequests(drop);
      else if (kind === 'feature') setFeatures(drop);
      else if (kind === 'comment') setFlags(drop);
      else if (kind === 'support') setSupport(drop);
      else setReports(drop);
    } catch (err) {
      setError(err.message || 'Could not update the request.');
    } finally {
      setPendingId(null);
    }
  };

  const reply = async (kind, id, body) => {
    setPendingId(id);
    setError('');
    try {
      const saved = kind === 'game'
        ? await replyGameRequest(id, body)
        : kind === 'feature'
          ? await replyFeatureRequest(id, body)
          : kind === 'support'
            ? await replySupportRequest(id, body)
            : await replyBugReport(id, body);
      if (kind === 'support') {
        setSupport((rows) => (rows || []).map((row) => (
          row.support_request_id === id
            ? {
              ...row,
              reply: saved.message?.body || body,
              messages: [...(row.messages || []), saved.message].filter(Boolean),
            }
            : row
        )));
        return saved;
      }
      const patch = (rows) => (rows || []).map((row) => {
        const rowId = row.request_id || row.feature_request_id || row.bug_report_id;
        return rowId === id ? { ...row, reply: saved.reply, replied_at: saved.replied_at } : row;
      });
      if (kind === 'game') setRequests(patch);
      else if (kind === 'feature') setFeatures(patch);
      else setReports(patch);
      return saved;
    } catch (err) {
      setError(err.message || 'Could not send the reply.');
      return false;
    } finally {
      setPendingId(null);
    }
  };

  if (!user?.is_admin) return <Navigate to="/" replace />;

  const action = showHidden ? 'Unhide' : 'Hide';

  return (
    <section data-testid="desk-admin" className="mx-auto w-full min-w-0 max-w-measure overflow-x-hidden pt-space-md">
      <div className="flex items-baseline justify-between gap-space-md border-b-2 border-primary pb-space-sm">
        <h1 className="font-masthead text-headline-lg-mobile text-primary text-balance md:text-headline-lg">Game requests</h1>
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
        kicker="Game request"
        onHide={(row) => hide('game', row.request_id)}
        onReply={(row, body) => reply('game', row.request_id, body)}
        idOf={(row) => row.request_id}
        fromOf={(row) => row.display_name || row.handle}
        textOf={(row) => (
          <>
            {row.game_name}
            {row.note ? <span className="mt-space-xs block break-words font-mono text-caption text-muted">{row.note}</span> : null}
          </>
        )}
      />
      <h2 className="mt-space-xl border-b-2 border-primary pb-space-xs font-masthead text-headline-md text-primary">Feature requests</h2>
      <RequestRows
        rows={features}
        empty="No requests."
        pendingId={pendingId}
        hiddenLabel={action}
        kicker="Feature request"
        onHide={(row) => hide('feature', row.feature_request_id)}
        onReply={(row, body) => reply('feature', row.feature_request_id, body)}
        idOf={(row) => row.feature_request_id}
        fromOf={(row) => row.display_name || row.handle}
        textOf={(row) => <span className="block whitespace-pre-wrap break-words">{row.body}</span>}
      />
      <h2 className="mt-space-xl border-b-2 border-primary pb-space-xs font-masthead text-headline-md text-primary">Flagged comments</h2>
      <RequestRows
        rows={flags}
        empty="No flags."
        pendingId={pendingId}
        hiddenLabel={action}
        kicker="Flagged comment"
        inset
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
      <h2 className="mt-space-xl border-b-2 border-primary pb-space-xs font-masthead text-headline-md text-primary">Developer support</h2>
      <SupportThreads
        rows={support}
        empty="No requests."
        pendingId={pendingId}
        hiddenLabel={action}
        onHide={(row) => hide('support', row.support_request_id)}
        onReply={(row, body) => reply('support', row.support_request_id, body)}
      />
      <h2 className="mt-space-xl border-b-2 border-primary pb-space-xs font-masthead text-headline-md text-primary">Partner apps</h2>
      {clients && !clients.filter((row) => row.review_status === 'pending').length ? (
        <p className="mt-space-lg font-masthead text-headline-md text-primary">No apps.</p>
      ) : null}
      {clients?.some((row) => row.review_status === 'pending') ? (
        <ul className="mt-space-md min-w-0 border border-border divide-y divide-border">
          {clients.filter((row) => row.review_status === 'pending').map((row) => (
            <li key={row.client_id} className="min-w-0 bg-background p-space-sm lg:p-space-md">
              <p className="font-sans text-kicker uppercase tracking-kicker text-secondary">Partner app review</p>
              <p className="mt-space-xs font-sans text-body-md text-primary">{row.name}</p>
              <p className="mt-space-xs font-mono text-caption text-muted">{row.client_id}</p>
              <p className="mt-space-xs font-sans text-caption text-muted">{row.requested_game_name}</p>
              <p className="mt-space-xs font-sans text-caption text-muted">{row.display_name || row.handle}</p>
              <label htmlFor={`slug-${row.client_id}`} className={`mt-space-sm block ${labelClass}`}>Game slug</label>
              <select
                id={`slug-${row.client_id}`}
                className={fieldClass}
                value={slugs[row.client_id] || ''}
                onChange={(event) => setSlugs((current) => ({ ...current, [row.client_id]: event.target.value }))}
              >
                <option value="">Select a game</option>
                {games.map((game) => (
                  <option key={game.slug} value={game.slug}>{game.name}</option>
                ))}
              </select>
              <button
                type="button"
                className={`${inkButtonClass} mt-space-sm`}
                disabled={pendingId === row.client_id || !slugs[row.client_id]}
                onClick={async () => {
                  setPendingId(row.client_id);
                  setError('');
                  try {
                    await approveOauthClient(row.client_id, slugs[row.client_id]);
                    setClients((current) => (current || []).map((item) => (
                      item.client_id === row.client_id
                        ? { ...item, review_status: 'approved', game_slug: slugs[row.client_id] }
                        : item
                    )));
                  } catch (err) {
                    setError(err.message || 'Could not approve the app.');
                  } finally {
                    setPendingId(null);
                  }
                }}
              >
                Approve
              </button>
              <label htmlFor={`note-${row.client_id}`} className={`mt-space-sm block ${labelClass}`}>Message</label>
              <textarea
                id={`note-${row.client_id}`}
                value={notes[row.client_id] || ''}
                onChange={(event) => setNotes((current) => ({ ...current, [row.client_id]: event.target.value }))}
                rows={3}
                maxLength={500}
                className={`${fieldClass} resize-none`}
              />
              <button
                type="button"
                className={`${ruleButtonClass} mt-space-sm`}
                disabled={pendingId === row.client_id || !(notes[row.client_id] || '').trim()}
                onClick={async () => {
                  setPendingId(row.client_id);
                  setError('');
                  try {
                    await rejectOauthClient(row.client_id, notes[row.client_id]);
                    setClients((current) => (current || []).map((item) => (
                      item.client_id === row.client_id
                        ? { ...item, review_status: 'rejected', review_note: notes[row.client_id] }
                        : item
                    )));
                  } catch (err) {
                    setError(err.message || 'Could not reject the app.');
                  } finally {
                    setPendingId(null);
                  }
                }}
              >
                Not Approved
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <h2 className="mt-space-xl border-b-2 border-primary pb-space-xs font-masthead text-headline-md text-primary">Bug reports</h2>
      <RequestRows
        rows={reports}
        empty="No reports."
        pendingId={pendingId}
        hiddenLabel={action}
        kicker="Bug report"
        onHide={(row) => hide('bug', row.bug_report_id)}
        onReply={(row, body) => reply('bug', row.bug_report_id, body)}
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

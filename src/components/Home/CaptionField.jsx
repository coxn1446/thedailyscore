import React, { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { fieldClass } from '../Auth/AuthPageLayout';
import { fetchFriends } from '../../helpers/friendHelpers';
import {
  filterFriends,
  insertMention,
  mentionQueryAt,
} from '../../helpers/commentMentions';
import { selectUser } from '../../store/auth.reducer';
import { keepKeyboardForPointerSelect } from '../../utils/keyboardInputClearance';

const CAPTION_LIMIT = 280;

const CaptionField = React.forwardRef(({ id, value, onChange, rows = 2 }, ref) => {
  const user = useSelector(selectUser);
  const fieldRef = useRef(null);
  const [friends, setFriends] = useState([]);
  const [mention, setMention] = useState(null);
  const suggestions = mention ? filterFriends(friends, mention.query) : [];

  useEffect(() => {
    if (!user?.user_id) return undefined;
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
  }, [user?.user_id]);

  const readMention = (node) => {
    if (!node) return;
    setMention(mentionQueryAt(node.value, node.selectionStart));
  };

  return (
    <div>
      <textarea
        ref={(node) => {
          fieldRef.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          readMention(event.target);
        }}
        onSelect={(event) => readMention(event.target)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && mention) {
            event.preventDefault();
            setMention(null);
          }
        }}
        maxLength={CAPTION_LIMIT}
        rows={rows}
        className={`${fieldClass} mt-space-xs resize-none bg-background font-sans`}
      />
      <p className="mt-space-xs text-right font-mono text-caption text-muted">{value.length}/{CAPTION_LIMIT}</p>
      {suggestions.length ? (
        <ul className="mt-space-sm border border-border bg-inset">
          {suggestions.map((friend) => (
            <li key={friend.user_id}>
              <button
                type="button"
                className="flex w-full items-center gap-space-sm px-space-sm py-space-sm text-left font-sans text-body-md text-primary hover:bg-surface"
                onMouseDown={keepKeyboardForPointerSelect}
                onClick={() => {
                  const node = fieldRef.current;
                  const caret = node?.selectionStart ?? value.length;
                  const active = mentionQueryAt(value, caret) || mention;
                  if (!active) return;
                  const next = insertMention(value, caret, active.start, friend.handle);
                  onChange(next.text);
                  setMention(null);
                  window.requestAnimationFrame(() => {
                    if (!node) return;
                    node.focus();
                    node.setSelectionRange(next.caret, next.caret);
                  });
                }}
              >
                <span>{friend.display_name || friend.handle}</span>
                <span className="font-mono text-caption text-muted">@{friend.handle}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
});

CaptionField.displayName = 'CaptionField';

export default CaptionField;

-- Friend-accept in-app notification for the requester (desktop has no push token).

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE notifications
  ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN ('like', 'comment', 'friend_request', 'mention', 'friend_accept'));

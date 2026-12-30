-- Each support conversation has a required subject for the card list.

ALTER TABLE developer_support_requests
  ADD COLUMN IF NOT EXISTS subject TEXT;

UPDATE developer_support_requests
SET subject = LEFT(BTRIM(body), 80)
WHERE subject IS NULL OR BTRIM(subject) = '';

UPDATE developer_support_requests
SET subject = 'Support'
WHERE subject IS NULL OR BTRIM(subject) = '';

ALTER TABLE developer_support_requests
  ALTER COLUMN subject SET NOT NULL;

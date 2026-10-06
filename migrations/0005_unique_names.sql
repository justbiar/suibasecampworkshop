-- One pass per display name. name_key is the normalized form computed by
-- nameKey() in lib/participants.js (case, accents and spacing are ignored).
ALTER TABLE participants ADD COLUMN name_key TEXT;
-- Backfill plain ASCII names in SQL; the earliest pass keeps a shared name.
-- Later duplicates and non-ASCII names get their key on their next save,
-- where the unique index makes a later duplicate choose another name.
UPDATE participants SET name_key=lower(trim(name))
WHERE name NOT GLOB '*[^ -~]*' AND name NOT LIKE '%  %'
AND NOT EXISTS (SELECT 1 FROM participants o WHERE lower(trim(o.name))=lower(trim(participants.name))
 AND (o.joined_at<participants.joined_at OR (o.joined_at=participants.joined_at AND o.id<participants.id)));
CREATE UNIQUE INDEX participants_name_key ON participants(name_key);

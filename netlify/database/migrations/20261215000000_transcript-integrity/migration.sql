-- One stored transcript page per campus (concurrent first calls must not mint two ids),
-- and a small metadata column so a stored page can notice the data under it has changed.
alter table pages add column meta jsonb;
create unique index pages_one_transcript_per_campus on pages (campus_id) where kind = 'transcript';

-- Rabbit Hole U schema (design doc, "Tables"), plus receipts, requests, prose and friends.

create table items (
  id          text primary key,        -- "source:sourceId"
  campus_id   text not null,           -- 'owner' or a visitor id
  source      text not null,
  building    text not null,
  title       text not null,
  summary     text,
  url         text not null,
  happened_at timestamptz not null,
  meta        jsonb default '{}'
);

create table passages (
  id        bigserial primary key,
  item_id   text references items(id) on delete cascade,
  campus_id text not null,
  position  int not null,
  body      text not null,
  topics    text[],
  tsv       tsvector generated always as (to_tsvector('english', body)) stored
);

create table courses (
  id text primary key, campus_id text, code text, title text,
  blurb text, item_ids text[], credits int
);

create table reading_lists (
  project_item_id text, source_item_id text, campus_id text,
  score real, primary key (project_item_id, source_item_id)
);

create table pages (
  id text primary key, campus_id text, kind text,
  question text, normalized text, openui text not null, cited_item_ids text[],
  created_at timestamptz default now()
);

create table receipts (
  id         bigserial primary key,
  campus_id  text,
  purpose    text,
  provider   text,
  model      text,
  tokens_in  int,
  tokens_out int,
  ms         int,
  cost_usd   numeric,
  page_id    text,
  created_at timestamptz default now()
);

create table requests (
  id                bigserial primary key,
  campus_id         text,
  question          text,
  normalized        text,
  page_id           text,
  served_from_stacks boolean default false,
  created_at        timestamptz default now()
);

create table pa_lines (
  id text primary key, campus_id text, building text, text text, cites jsonb, score int
);

-- countdown script, program log, blurbs, transcript text
create table prose (
  id text primary key, campus_id text, kind text, ref text, text text, score int
);

create table committee (
  campus_id text, seat text, provider text, model text, report text, vote text, receipt_id bigint
);

create table airplays (
  show_id text, show_date date, show_title text, theme text,
  is_special boolean default false, hour int, position int, track_item_id text
);

create table campuses (
  id text primary key, username text, status text, step text, error text,
  created_at timestamptz default now(), expires_at timestamptz
);

create table enroll_log (
  username text, created_at timestamptz default now()
);

create table voice_sessions (
  id bigserial primary key, created_at timestamptz default now()
);

create table campus_migrations (
  name text primary key, campus_id text, items_added int,
  applied_at timestamptz default now()
);

create index passages_tsv_idx on passages using gin (tsv);
create index passages_topics_idx on passages using gin (topics);
create index passages_campus_idx on passages (campus_id);
create index items_campus_idx on items (campus_id);
create index items_happened_at_idx on items (happened_at);
create index courses_campus_idx on courses (campus_id);
create index reading_lists_campus_idx on reading_lists (campus_id);
create index pages_campus_normalized_idx on pages (campus_id, normalized);
create index requests_campus_idx on requests (campus_id);
create index requests_normalized_idx on requests (normalized);
create index pa_lines_campus_idx on pa_lines (campus_id);
create index prose_campus_idx on prose (campus_id);
create index committee_campus_idx on committee (campus_id);
create index airplays_show_date_idx on airplays (show_date);
create index receipts_campus_idx on receipts (campus_id);
create index enroll_log_username_idx on enroll_log (username, created_at);

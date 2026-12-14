-- SPIKE for pre-build test 4. Draft deploy only. Delete before any production deploy.
create extension if not exists vector;
create table spike_passages (
  id serial primary key,
  body text not null,
  tsv tsvector generated always as (to_tsvector('english', body)) stored,
  emb vector(3)
);
create index spike_passages_emb on spike_passages using hnsw (emb vector_cosine_ops);
create index spike_passages_tsv on spike_passages using gin (tsv);
insert into spike_passages (body, emb) values
  ('Read a book about rabbit holes and radio', '[1,0,0]'),
  ('Shipped a podcast episode on jazz', '[0,1,0]');

-- Beauty Shelf — short-lived keys for running the catalogue import (DECISIONS.md D43).
-- Only the import function (service role) reads this; nobody signed in can see or write it.
-- A key is stored as its SHA-256, expires, and is deleted after the import.

create table if not exists public.import_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);
alter table public.import_tokens enable row level security;
revoke all on public.import_tokens from public, anon, authenticated;

create table if not exists app_kv (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists users (
  id text primary key,
  email text not null unique,
  name text not null default '',
  password_hash text,
  google_id text unique,
  credits integer not null default 30,
  plan text not null default 'free',
  plan_renews_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_id_idx on sessions(user_id);

create table if not exists usage_events (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  tool text not null,
  credits integer not null,
  status text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists usage_events_user_id_idx on usage_events(user_id, created_at desc);

create table if not exists payments (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  package_id text not null,
  provider text not null,
  currency text not null,
  amount integer not null,
  credits integer not null,
  status text not null,
  provider_ref text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists payments_user_id_idx on payments(user_id, created_at desc);

create table if not exists jobs (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  kind text not null,
  status text not null,
  progress integer not null default 0,
  result_json text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jobs_user_id_idx on jobs(user_id, created_at desc);

create table if not exists rate_limits (
  key text primary key,
  count integer not null,
  window_start timestamptz not null
);

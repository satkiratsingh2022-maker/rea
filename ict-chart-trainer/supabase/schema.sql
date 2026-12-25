-- ICT Chart Trainer — Production PostgreSQL / Supabase Schema
-- Run this SQL in your Supabase SQL Editor when enabling cloud persistence.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  difficulty_level int not null default 1 check (difficulty_level between 1 and 5),
  xp_points int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  exercise_id text not null,
  mode text not null check (mode in ('concept','complete','trade_setup','mtf','blind')),
  symbol text not null,
  exchange text not null,
  timeframe text not null,
  session text,
  cutoff_ts bigint not null,
  target_concepts text[] not null default '{}',
  strategy_id text,
  bias_selected text check (bias_selected in ('bullish','bearish','neutral')),
  bias_actual text check (bias_actual in ('bullish','bearish','neutral')),
  drawings jsonb not null default '[]'::jsonb,
  trade_setup jsonb,
  score int not null check (score between 0 and 100),
  evaluation jsonb not null,
  mentor_feedback text,
  created_at timestamptz not null default now()
);

create index if not exists idx_attempts_user_created on public.practice_attempts(user_id, created_at desc);
create index if not exists idx_attempts_symbol on public.practice_attempts(symbol, timeframe);

create table if not exists public.mistake_journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  attempt_id uuid references public.practice_attempts on delete cascade,
  symbol text not null,
  timeframe text not null,
  concept text not null,
  category text not null check (category in (
    'missed_concept','false_positive','zone_inaccuracy','wrong_bias',
    'poor_rr','premature_entry','counter_structure','valid_loss_good_process'
  )),
  severity text not null check (severity in ('low','medium','high')),
  summary text not null,
  lesson text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_mistakes_concept on public.mistake_journal(concept, created_at desc);

create table if not exists public.custom_csv_datasets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  symbol text not null,
  exchange text not null,
  timeframe text not null,
  timezone text not null,
  bar_count int not null,
  candles jsonb not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.practice_attempts enable row level security;
alter table public.mistake_journal enable row level security;
alter table public.custom_csv_datasets enable row level security;

create policy "Users manage own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users manage own attempts" on public.practice_attempts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own mistakes" on public.mistake_journal
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own csv datasets" on public.custom_csv_datasets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

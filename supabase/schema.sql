-- Ala-Too Asyl Tukum: tables for viewing requests and paid reservations.
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run again: it only creates what is missing.

-- Viewing requests from the "Записаться на просмотр" form.
create table if not exists public.inquiries (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  booking_code  text not null unique,
  name          text not null,
  phone         text not null,
  email         text,
  interest      text not null,          -- horse id, 'general' or 'youngstock'
  visit_format  text not null check (visit_format in ('onsite', 'video')),
  comment       text,
  language      text not null default 'ru'
);

-- Reservation deposits paid through Stripe Checkout (written by the Stripe webhook).
create table if not exists public.payments (
  id                 bigint generated always as identity primary key,
  created_at         timestamptz not null default now(),
  stripe_session_id  text not null unique,  -- one row per Checkout session, so webhook retries don't duplicate
  horse_id           text,
  amount_total       integer,               -- in cents
  currency           text,
  customer_name      text,
  customer_email     text,
  customer_phone     text,
  livemode           boolean not null default false
);

-- Row Level Security on, with no policies: the public (anon) key can neither read nor write.
-- The site's server uses the service_role key, which bypasses RLS.
alter table public.inquiries enable row level security;
alter table public.payments  enable row level security;

-- Seguimiento de ventas desde la web (Meta Conversions API)
-- Pegar en Supabase → SQL Editor → Run. Es seguro correrlo más de una vez.

-- 1) Origen de la cita y venta cobrada
alter table public.appointments add column if not exists attribution jsonb;
alter table public.appointments add column if not exists sale_value integer;
alter table public.appointments add column if not exists paid_at timestamptz;

-- 2) Visitas de la web que escribieron por WhatsApp o reservaron
create table if not exists public.web_leads (
  ref          text primary key,          -- código corto "Ref. web XXXXX"
  phone        text,                      -- se llena cuando la persona escribe por WhatsApp o reserva
  attribution  jsonb,                     -- utm, fbclid, gclid, referrer, canal
  fbc          text,
  fbp          text,
  client_ip    text,
  user_agent   text,
  last_event   text,
  first_seen   timestamptz not null default now(),
  last_seen    timestamptz not null default now(),
  matched_at   timestamptz
);
create index if not exists web_leads_phone_idx on public.web_leads (phone);
create index if not exists web_leads_last_seen_idx on public.web_leads (last_seen desc);

-- Solo el servidor (service role) puede leer o escribir web_leads. Sin políticas para anon.
alter table public.web_leads enable row level security;

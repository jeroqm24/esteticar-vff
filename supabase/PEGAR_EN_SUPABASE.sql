-- ═══ ESTETICAR · PEGAR COMPLETO EN SUPABASE → SQL EDITOR → RUN ═══
-- Antes de correrlo cambia CAMBIA_ESTO@correo.com (más abajo) por tu correo del admin.


-- ─── 20261216200000_agenda.sql ───
-- Agenda con tiempos de entrega y página "Mi carro"
alter table public.appointments add column if not exists delivery_at    text;  -- 'YYYY-MM-DD HH:MM' hora de Colombia
alter table public.appointments add column if not exists stage          text;  -- recibido | en_proceso | listo | entregado
alter table public.appointments add column if not exists bay            text;  -- "Puesto 1", "Puesto 2"…
alter table public.appointments add column if not exists tracking_token text;  -- enlace privado de "Mi carro"
alter table public.appointments add column if not exists duration_hours numeric;
alter table public.appointments add column if not exists placa          text;
create unique index if not exists appointments_tracking_token_idx on public.appointments (tracking_token) where tracking_token is not null;
create index if not exists appointments_date_idx on public.appointments (date);

-- ─── 20261216300000_pagos_web.sql ───
-- Pago del anticipo por la web con comprobante
alter table public.appointments add column if not exists service_value  integer; -- valor del servicio (sin recogida/entrega)
alter table public.appointments add column if not exists deposit_amount integer; -- anticipo a pagar (50 %)
alter table public.appointments add column if not exists payment_status text;    -- pendiente | por_revisar | aprobado | rechazado
alter table public.appointments add column if not exists receipt_path   text;    -- archivo en el bucket privado "comprobantes"
alter table public.appointments add column if not exists address        text;    -- dirección para recogida/entrega
create index if not exists appointments_payment_status_idx on public.appointments (payment_status);

-- Carpeta privada para los comprobantes (máx. 8 MB; fotos o PDF). Solo el servidor la lee.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 8388608,
        array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ─── 20261216000000_seguimiento_ventas.sql ───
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

-- ─── 20261216100000_seguridad_admin.sql ───
-- SEGURIDAD: solo los administradores de la lista ven y cambian datos.
-- Antes: cualquier usuario con sesión tenía acceso total, y cualquier visitante podía leer citas y clientes.
--
-- CÓMO CORRERLO
-- 1. Cambia CAMBIA_ESTO@correo.com por el correo con el que entras a /admin
--    (si son varios, agrega más líneas dentro del values, separadas por coma).
-- 2. Supabase → SQL Editor → pega todo → Run.
-- Si no cambias el correo, el script se detiene y no modifica nada.

-- 1) Lista de administradores
create table if not exists public.admin_emails (
  email      text primary key,
  created_at timestamptz not null default now()
);
alter table public.admin_emails enable row level security; -- sin políticas: solo el servidor la lee

insert into public.admin_emails (email) values
  ('CAMBIA_ESTO@correo.com')
on conflict do nothing;

delete from public.admin_emails where email = 'CAMBIA_ESTO@correo.com';

do $$
begin
  if not exists (select 1 from public.admin_emails) then
    raise exception 'Escribe tu correo de administrador en el insert antes de correr este SQL. No se cambió nada.';
  end if;
end $$;

-- 2) Función que dice si quien tiene la sesión es administrador
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_emails
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, anon;

-- 3) El acceso total del panel queda solo para administradores
do $$
declare t text;
begin
  foreach t in array array['conversations', 'appointments', 'clients', 'bot_config', 'page_views', 'api_costs', 'costs'] loop
    execute format('drop policy if exists admin_todo on public.%I', t);
    execute format('create policy admin_todo on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- 4) Los visitantes ya no pueden leer citas ni leer/modificar clientes
--    (la página web guarda reservas por el servidor, que valida los datos)
drop policy if exists publico_leer   on public.appointments;
drop policy if exists publico_leer   on public.clients;
drop policy if exists publico_crear  on public.clients;
drop policy if exists publico_editar on public.clients;

-- 5) Revisa los usuarios que pueden iniciar sesión. Borra en Authentication → Users los que no reconozcas.
select email, created_at, last_sign_in_at
from auth.users
order by created_at;

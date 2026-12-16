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

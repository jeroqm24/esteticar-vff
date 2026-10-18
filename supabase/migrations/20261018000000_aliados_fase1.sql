-- Programa de Aliados · Fase 1: mecánicos, referidos manuales y pagos del mes.
-- El cliente solo LEE estas tablas (RLS por membresía); toda escritura pasa por las funciones de abajo.

-- ─── Prefijo de códigos por negocio (EC-01, EC-02…) ──────────
alter table public.config_aliados
  add column if not exists prefijo_codigo text not null default 'AL'
  check (prefijo_codigo ~ '^[A-Z]{1,4}$');

update public.config_aliados c set prefijo_codigo = 'EC'
from public.negocios n
where n.id = c.negocio_id and n.slug = 'esteticar' and c.prefijo_codigo = 'AL';

-- ─── mecanicos ───────────────────────────────────────────────
create table if not exists public.mecanicos (
  id                     uuid primary key default gen_random_uuid(),
  created_at             timestamptz not null default now(),
  negocio_id             uuid not null references public.negocios(id) on delete cascade,
  codigo                 text not null,
  nombre                 text not null check (length(trim(nombre)) > 0),
  taller                 text,
  telefono               text check (telefono is null or telefono ~ '^[0-9]{10}$'),
  comision_pct           numeric(5,2) not null check (comision_pct between 0 and 100),
  token_portal           uuid not null unique default gen_random_uuid(),
  pin_hash               text not null,
  activo                 boolean not null default true,
  exclusividad_override  boolean,
  unique (negocio_id, codigo)
);
create index if not exists mecanicos_negocio_id_idx on public.mecanicos (negocio_id);

-- ─── referidos ───────────────────────────────────────────────
create table if not exists public.referidos (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  negocio_id    uuid not null references public.negocios(id) on delete cascade,
  mecanico_id   uuid not null references public.mecanicos(id) on delete restrict,
  cupon_id      uuid,
  reserva_id    text,
  fecha         date not null,
  placa         text not null,
  cliente       text not null,
  servicio      text not null,
  valor         bigint not null check (valor > 0),
  comision_pct  numeric(5,2) not null check (comision_pct between 0 and 100),
  comision      bigint not null check (comision >= 0)
);
create index if not exists referidos_negocio_fecha_idx on public.referidos (negocio_id, fecha);
create index if not exists referidos_mecanico_fecha_idx on public.referidos (mecanico_id, fecha);
create index if not exists referidos_cupon_id_idx on public.referidos (cupon_id);
create index if not exists referidos_reserva_id_idx on public.referidos (reserva_id);
create index if not exists referidos_placa_idx on public.referidos (negocio_id, placa);

-- ─── pagos_mecanicos ─────────────────────────────────────────
create table if not exists public.pagos_mecanicos (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  mecanico_id  uuid not null references public.mecanicos(id) on delete restrict,
  mes          text not null check (mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  monto        bigint not null check (monto >= 0),
  fecha_pago   timestamptz not null default now(),
  unique (mecanico_id, mes)
);
create index if not exists pagos_mecanicos_negocio_mes_idx on public.pagos_mecanicos (negocio_id, mes);

-- ─── RLS: lectura para miembros del negocio ──────────────────
alter table public.mecanicos       enable row level security;
alter table public.referidos       enable row level security;
alter table public.pagos_mecanicos enable row level security;

drop policy if exists mecanicos_select on public.mecanicos;
create policy mecanicos_select on public.mecanicos
  for select to authenticated using (public.es_miembro(negocio_id));
drop policy if exists referidos_select on public.referidos;
create policy referidos_select on public.referidos
  for select to authenticated using (public.es_miembro(negocio_id));
drop policy if exists pagos_mecanicos_select on public.pagos_mecanicos;
create policy pagos_mecanicos_select on public.pagos_mecanicos
  for select to authenticated using (public.es_miembro(negocio_id));

-- El hash del PIN nunca sale al cliente.
revoke all on public.mecanicos from anon, authenticated;
grant select (id, created_at, negocio_id, codigo, nombre, taller, telefono, comision_pct, token_portal, activo, exclusividad_override)
  on public.mecanicos to authenticated;
revoke all on public.referidos, public.pagos_mecanicos from anon;
revoke insert, update, delete on public.referidos, public.pagos_mecanicos from authenticated;

-- ─── Helpers internos ────────────────────────────────────────
create or replace function public._aliados_pin_nuevo() returns text
language sql volatile set search_path = public, extensions
as $$
  select lpad(((get_byte(b, 0) * 256 + get_byte(b, 1)) % 10000)::text, 4, '0')
  from (select extensions.gen_random_bytes(2) as b) x;
$$;
revoke all on function public._aliados_pin_nuevo() from public, anon, authenticated;

create or replace function public._aliados_validar_mes(p_mes text) returns void
language plpgsql immutable
as $$
begin
  if p_mes is null or p_mes !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Mes inválido: %', coalesce(p_mes, '(vacío)');
  end if;
end $$;

create or replace function public._aliados_normalizar_placa(p text) returns text
language sql immutable
as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

-- ─── Mecánicos ───────────────────────────────────────────────
create or replace function public.aliados_crear_mecanico(
  p_negocio_id uuid, p_nombre text, p_taller text, p_telefono text, p_comision_pct numeric default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_cfg public.config_aliados;
  v_num int;
  v_pin text := public._aliados_pin_nuevo();
  v_mec public.mecanicos;
begin
  if not public.es_miembro(p_negocio_id, array['owner', 'admin']) then
    raise exception 'No tienes permiso para crear mecánicos en este negocio';
  end if;
  select * into v_cfg from public.config_aliados where negocio_id = p_negocio_id;
  if not found then raise exception 'El negocio no tiene configuración de aliados'; end if;

  perform pg_advisory_xact_lock(hashtext('aliados_codigo:' || p_negocio_id::text));
  select coalesce(max(nullif(regexp_replace(codigo, '^.*-', ''), '')::int), 0) + 1 into v_num
  from public.mecanicos where negocio_id = p_negocio_id and codigo ~ '-[0-9]+$';

  insert into public.mecanicos (negocio_id, codigo, nombre, taller, telefono, comision_pct, pin_hash)
  values (
    p_negocio_id,
    v_cfg.prefijo_codigo || '-' || lpad(v_num::text, 2, '0'),
    trim(p_nombre),
    nullif(trim(coalesce(p_taller, '')), ''),
    nullif(regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g'), ''),
    coalesce(p_comision_pct, v_cfg.comision_pct_default),
    extensions.crypt(v_pin, extensions.gen_salt('bf'))
  )
  returning * into v_mec;

  return (to_jsonb(v_mec) - 'pin_hash') || jsonb_build_object('pin', v_pin);
end $$;

create or replace function public.aliados_editar_mecanico(
  p_id uuid, p_nombre text, p_taller text, p_telefono text, p_comision_pct numeric, p_activo boolean
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare v_mec public.mecanicos;
begin
  select * into v_mec from public.mecanicos where id = p_id;
  if not found or not public.es_miembro(v_mec.negocio_id, array['owner', 'admin']) then
    raise exception 'Mecánico no encontrado';
  end if;
  update public.mecanicos set
    nombre       = trim(p_nombre),
    taller       = nullif(trim(coalesce(p_taller, '')), ''),
    telefono     = nullif(regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g'), ''),
    comision_pct = p_comision_pct,
    activo       = p_activo
  where id = p_id
  returning * into v_mec;
  return to_jsonb(v_mec) - 'pin_hash';
end $$;

create or replace function public.aliados_regenerar_pin(p_id uuid) returns text
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_negocio uuid;
  v_pin text := public._aliados_pin_nuevo();
begin
  select negocio_id into v_negocio from public.mecanicos where id = p_id;
  if v_negocio is null or not public.es_miembro(v_negocio, array['owner', 'admin']) then
    raise exception 'Mecánico no encontrado';
  end if;
  update public.mecanicos set pin_hash = extensions.crypt(v_pin, extensions.gen_salt('bf')) where id = p_id;
  return v_pin;
end $$;

-- ─── Referidos ───────────────────────────────────────────────
-- La comisión usa el % del mecánico en este momento y queda fija en el referido.
create or replace function public.aliados_registrar_referido(
  p_mecanico_id uuid, p_fecha date, p_placa text, p_cliente text, p_servicio text, p_valor bigint
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_mec public.mecanicos;
  v_placa text := public._aliados_normalizar_placa(p_placa);
  v_ref public.referidos;
begin
  select * into v_mec from public.mecanicos where id = p_mecanico_id;
  if not found or not public.es_miembro(v_mec.negocio_id) then
    raise exception 'Mecánico no encontrado';
  end if;
  if not v_mec.activo then raise exception 'El mecánico % está desactivado', v_mec.nombre; end if;
  if v_placa !~ '^[A-Z]{3}[0-9]{2}[0-9A-Z]$' then raise exception 'Placa inválida: usa el formato ABC123 o ABC12D'; end if;
  if length(trim(coalesce(p_cliente, ''))) = 0 then raise exception 'Falta el nombre del cliente'; end if;
  if length(trim(coalesce(p_servicio, ''))) = 0 then raise exception 'Falta el servicio'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'El valor debe ser mayor que cero'; end if;
  if p_fecha is null or p_fecha > (now() at time zone 'America/Bogota')::date then
    raise exception 'La fecha no puede ser futura';
  end if;

  insert into public.referidos (negocio_id, mecanico_id, fecha, placa, cliente, servicio, valor, comision_pct, comision)
  values (
    v_mec.negocio_id, v_mec.id, p_fecha, v_placa, trim(p_cliente), trim(p_servicio), p_valor,
    v_mec.comision_pct, round(p_valor * v_mec.comision_pct / 100)::bigint
  )
  returning * into v_ref;
  return to_jsonb(v_ref);
end $$;

create or replace function public.aliados_eliminar_referido(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions
as $$
declare v_ref public.referidos;
begin
  select * into v_ref from public.referidos where id = p_id;
  if not found or not public.es_miembro(v_ref.negocio_id, array['owner', 'admin']) then
    raise exception 'Referido no encontrado';
  end if;
  if exists (
    select 1 from public.pagos_mecanicos
    where mecanico_id = v_ref.mecanico_id and mes = to_char(v_ref.fecha, 'YYYY-MM')
  ) then
    raise exception 'Ese mes ya está marcado como pagado. Deshaz el pago antes de borrar el referido';
  end if;
  delete from public.referidos where id = p_id;
end $$;

-- ─── Pagos ───────────────────────────────────────────────────
create or replace function public.aliados_marcar_pago(p_mecanico_id uuid, p_mes text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_mec public.mecanicos;
  v_monto bigint;
  v_pago public.pagos_mecanicos;
begin
  perform public._aliados_validar_mes(p_mes);
  select * into v_mec from public.mecanicos where id = p_mecanico_id;
  if not found or not public.es_miembro(v_mec.negocio_id, array['owner', 'admin']) then
    raise exception 'Mecánico no encontrado';
  end if;
  select coalesce(sum(comision), 0) into v_monto
  from public.referidos where mecanico_id = p_mecanico_id and to_char(fecha, 'YYYY-MM') = p_mes;
  if v_monto = 0 then raise exception 'No hay comisiones para pagar en ese mes'; end if;

  insert into public.pagos_mecanicos (negocio_id, mecanico_id, mes, monto)
  values (v_mec.negocio_id, p_mecanico_id, p_mes, v_monto)
  on conflict (mecanico_id, mes) do update set monto = excluded.monto, fecha_pago = now()
  returning * into v_pago;
  return to_jsonb(v_pago);
end $$;

create or replace function public.aliados_deshacer_pago(p_mecanico_id uuid, p_mes text) returns void
language plpgsql security definer set search_path = public, extensions
as $$
declare v_negocio uuid;
begin
  perform public._aliados_validar_mes(p_mes);
  select negocio_id into v_negocio from public.mecanicos where id = p_mecanico_id;
  if v_negocio is null or not public.es_miembro(v_negocio, array['owner', 'admin']) then
    raise exception 'Mecánico no encontrado';
  end if;
  delete from public.pagos_mecanicos where mecanico_id = p_mecanico_id and mes = p_mes;
end $$;

-- ─── Cuentas del mes ─────────────────────────────────────────
-- Una fila por mecánico activo o con movimiento en el mes.
create or replace function public.aliados_cuentas_mes(p_negocio_id uuid, p_mes text)
returns table (
  mecanico_id uuid, codigo text, nombre text, taller text, telefono text, activo boolean,
  carros int, ventas bigint, comision bigint, pagado bigint, fecha_pago timestamptz
)
language plpgsql stable security definer set search_path = public, extensions
as $$
#variable_conflict use_column
begin
  perform public._aliados_validar_mes(p_mes);
  if not public.es_miembro(p_negocio_id) then raise exception 'No tienes acceso a este negocio'; end if;
  return query
  with mov as (
    select r.mecanico_id, count(*)::int as carros, sum(r.valor)::bigint as ventas, sum(r.comision)::bigint as comision
    from public.referidos r
    where r.negocio_id = p_negocio_id and to_char(r.fecha, 'YYYY-MM') = p_mes
    group by r.mecanico_id
  )
  select m.id, m.codigo, m.nombre, m.taller, m.telefono, m.activo,
         coalesce(mov.carros, 0), coalesce(mov.ventas, 0), coalesce(mov.comision, 0),
         p.monto, p.fecha_pago
  from public.mecanicos m
  left join mov on mov.mecanico_id = m.id
  left join public.pagos_mecanicos p on p.mecanico_id = m.id and p.mes = p_mes
  where m.negocio_id = p_negocio_id and (m.activo or mov.carros > 0 or p.id is not null)
  order by coalesce(mov.comision, 0) desc, m.codigo;
end $$;

-- ─── Permisos de ejecución ───────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'aliados_crear_mecanico(uuid, text, text, text, numeric)',
    'aliados_editar_mecanico(uuid, text, text, text, numeric, boolean)',
    'aliados_regenerar_pin(uuid)',
    'aliados_registrar_referido(uuid, date, text, text, text, bigint)',
    'aliados_eliminar_referido(uuid)',
    'aliados_marcar_pago(uuid, text)',
    'aliados_deshacer_pago(uuid, text)',
    'aliados_cuentas_mes(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

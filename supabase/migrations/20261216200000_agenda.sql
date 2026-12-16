-- Agenda con tiempos de entrega y página "Mi carro"
alter table public.appointments add column if not exists delivery_at    text;  -- 'YYYY-MM-DD HH:MM' hora de Colombia
alter table public.appointments add column if not exists stage          text;  -- recibido | en_proceso | listo | entregado
alter table public.appointments add column if not exists bay            text;  -- "Puesto 1", "Puesto 2"…
alter table public.appointments add column if not exists tracking_token text;  -- enlace privado de "Mi carro"
alter table public.appointments add column if not exists duration_hours numeric;
alter table public.appointments add column if not exists placa          text;
create unique index if not exists appointments_tracking_token_idx on public.appointments (tracking_token) where tracking_token is not null;
create index if not exists appointments_date_idx on public.appointments (date);

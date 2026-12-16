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

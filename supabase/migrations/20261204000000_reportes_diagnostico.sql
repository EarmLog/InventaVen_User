create table if not exists "InventaVen".reportes_diagnostico (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users (id) on delete cascade,
  categoria text not null default 'otro'
    check (categoria in ('escaner', 'inventario', 'ventas', 'sincronizacion', 'rendimiento', 'otro')),
  descripcion text not null
    check (char_length(descripcion) between 1 and 2000),
  eventos jsonb not null default '[]'::jsonb
    check (jsonb_typeof(eventos) = 'array'),
  entorno jsonb not null default '{}'::jsonb
    check (jsonb_typeof(entorno) = 'object'),
  version_app text,
  creado_en timestamptz not null default now()
);

create index if not exists reportes_diagnostico_usuario_fecha_idx
on "InventaVen".reportes_diagnostico (usuario_id, creado_en desc);

alter table "InventaVen".reportes_diagnostico enable row level security;

drop policy if exists "reportes_diagnostico_select_propio" on "InventaVen".reportes_diagnostico;
create policy "reportes_diagnostico_select_propio"
on "InventaVen".reportes_diagnostico
for select to authenticated
using (auth.uid() = usuario_id);

drop policy if exists "reportes_diagnostico_insert_propio" on "InventaVen".reportes_diagnostico;
create policy "reportes_diagnostico_insert_propio"
on "InventaVen".reportes_diagnostico
for insert to authenticated
with check (auth.uid() = usuario_id);

grant select, insert on "InventaVen".reportes_diagnostico to authenticated;
grant all on "InventaVen".reportes_diagnostico to service_role;

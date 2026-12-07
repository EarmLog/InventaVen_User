alter table "InventaVen".perfiles
  add column if not exists iva_activo boolean not null default false;

comment on column "InventaVen".perfiles.iva_activo is
  'Indica si el negocio aplica IVA (16%) en las ventas.';

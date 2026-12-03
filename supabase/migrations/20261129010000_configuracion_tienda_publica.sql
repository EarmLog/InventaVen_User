alter table "InventaVen".tiendas_publicas add column if not exists hora_apertura text;
alter table "InventaVen".tiendas_publicas add column if not exists hora_cierre text;
alter table "InventaVen".tiendas_publicas add column if not exists mostrar_stock boolean not null default false;

update "InventaVen".configuraciones_usuario
set datos = (datos - 'onboardingVisto') || jsonb_build_object('inicioConfigurado', true),
    actualizado_en = now()
where jsonb_exists(datos, 'onboardingVisto')
  and not jsonb_exists(datos, 'inicioConfigurado');

update "InventaVen".configuraciones_usuario
set datos = datos - 'onboardingVisto',
    actualizado_en = now()
where jsonb_exists(datos, 'onboardingVisto');

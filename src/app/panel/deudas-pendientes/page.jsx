import DeudasPendientes from "@/components/modules/deudasPendientes/DeudasPendientes";

export default function PaginaDeudasPendientes({ searchParams }) {
  const pestanaInicial = ["deudas", "pendientes", "clientes"].includes(
    searchParams?.pestana
  )
    ? searchParams.pestana
    : "deudas";

  return <DeudasPendientes pestanaInicial={pestanaInicial} />;
}

import { notFound } from "next/navigation";
import { getClient } from "@/lib/store";
import { ClientDetail } from "@/components/ClientDetail";

export const dynamic = "force-dynamic";

export default async function ClientPage({ params }: { params: { id: string } }) {
  const client = await getClient(params.id);
  if (!client) notFound();
  return <ClientDetail client={client} />;
}

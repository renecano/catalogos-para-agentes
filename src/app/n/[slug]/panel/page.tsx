import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { negocio } from "@/servidor/negocios";
import { Panel } from "@/ui/Panel";

export const metadata: Metadata = { title: "Apartados" };

export default async function PaginaPanel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const n = negocio(slug)?.negocio;
  if (!n) notFound();
  return (
    <section className="ancho">
      <h1>Apartados de {n.nombre}</h1>
      <Panel slug={slug} />
    </section>
  );
}

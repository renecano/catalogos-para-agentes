import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { almacen } from "@/almacen";
import { dinero } from "@/nucleo/texto";
import { cargar } from "@/servidor/fuente";
import { vistaProducto } from "@/servidor/herramientas";
import { negocio } from "@/servidor/negocios";
import { Copiar } from "@/ui/Copiar";
import { Mostrador } from "@/ui/Mostrador";
import { PREGUNTAS } from "@/ui/preguntas";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: negocio((await params).slug)?.negocio.nombre ?? "No encontrado" };
}

const ESTADO = { disponible: "Disponible", agotado: "Agotado", sobre_pedido: "Sobre pedido", por_confirmar: "Por confirmar" };

export default async function PaginaNegocio({ params }: Props) {
  const { slug } = await params;
  const compilado = negocio(slug);
  if (!compilado) notFound();
  const { negocio: n, catalogo } = await cargar(compilado);
  const visibles = catalogo.productos.slice(0, 200);
  const apartadas = await almacen().apartadas(slug, visibles.map((p) => p.sku));
  const preguntas = PREGUNTAS[slug];
  return (
    <>
      <section className="ancho portada">
        <div>
          <h1>{n.nombre}</h1>
          {n.ficticio && <p className="sello">Negocio inventado</p>}
          <p className="entrada">{n.descripcion}</p>
          <dl className="datos">
            {n.direccion && <><dt>Dirección</dt><dd>{n.direccion}</dd></>}
            {n.horario && <><dt>Horario</dt><dd>{n.horario}</dd></>}
            {n.formasDePago.length > 0 && <><dt>Pago</dt><dd>{n.formasDePago.join(", ")}</dd></>}
          </dl>
          <h2 className="chico">Conéctalo a tu agente</h2>
          <p>En Claude, ve a los conectores, agrega uno personalizado y pega esta dirección:</p>
          <Copiar ruta={`/n/${slug}/mcp`} />
          <p>En Claude Code:</p>
          <Copiar antes={`claude mcp add --transport http ${slug} `} ruta={`/n/${slug}/mcp`} />
          <p><Link href={`/n/${slug}/panel`}>Ver los apartados que recibe el negocio</Link></p>
        </div>
        {preguntas && <Mostrador puestos={[{ slug, nombre: n.nombre, preguntas }]} />}
      </section>
      <section className="ancho">
        <h2>Lo que ve el agente</h2>
        <div className="tabla" tabIndex={0} role="region" aria-label="Catálogo">
          <table>
            <thead><tr><th>Código</th><th>Producto</th><th className="num">Precio</th><th className="num">Libres</th><th>Estado</th></tr></thead>
            <tbody>
              {visibles.map((p) => {
                const v = vistaProducto(p, apartadas.get(p.sku) ?? 0);
                const variante = [p.color, p.talla].filter(Boolean).join(", ");
                return (
                  <tr key={p.sku}>
                    <td><code>{p.sku}</code></td>
                    <td>{p.nombre}{variante && <span className="tenue"> {variante}</span>}</td>
                    <td className="num">
                      {v.precio === null ? "A consultar" : dinero(Math.round(v.precio * 100), v.moneda)}
                      {v.precioNormal && <> <s className="tenue">{dinero(Math.round(v.precioNormal * 100), v.moneda)}</s></>}
                    </td>
                    <td className="num">{v.unidadesDisponibles ?? "Sin dato"}</td>
                    <td>{ESTADO[v.disponibilidad]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {catalogo.productos.length > visibles.length && <p className="tenue">Se muestran {visibles.length} de {catalogo.productos.length} productos.</p>}
      </section>
    </>
  );
}

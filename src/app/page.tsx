import Link from "next/link";
import { dinero } from "@/nucleo/texto";
import { listarNegocios } from "@/servidor/negocios";
import { Mostrador } from "@/ui/Mostrador";
import { PREGUNTAS } from "@/ui/preguntas";

const FORMATO: Record<string, string> = {
  "panaderia-la-espiga": "Sale de un CSV",
  "ferreteria-el-tornillo": "Sale de un Excel",
  "ropa-hilo-imaginario": "Sale de un catálogo de WhatsApp",
};
const MUESTRA: Record<string, string> = {
  "panaderia-la-espiga": "PAN-01",
  "ferreteria-el-tornillo": "MAR-16",
  "ropa-hilo-imaginario": "CALCETIN-NEG-UNI",
};

export default function Inicio() {
  const negocios = listarNegocios();
  const puestos = negocios
    .filter((n) => PREGUNTAS[n.negocio.slug])
    .map((n) => ({ slug: n.negocio.slug, nombre: n.negocio.nombre, preguntas: PREGUNTAS[n.negocio.slug]! }));
  return (
    <>
      <section className="ancho portada">
        <div>
          <h1>Tu lista de precios, abierta a cualquier agente</h1>
          <p className="entrada">
            Pasas tu Excel, tu hoja de Google o tu catálogo de WhatsApp y obtienes un servidor MCP. Con esa dirección, Claude
            u otro agente consulta precios, revisa existencias y aparta productos.
          </p>
          <Link className="boton" href="/convertir">Revisar mi hoja</Link>
        </div>
        <Mostrador puestos={puestos} />
      </section>

      <section className="ancho">
        <h2>Tres negocios inventados para probar</h2>
        <div className="cartulinas">
          {negocios.map(({ negocio: n, catalogo }) => {
            const p = catalogo?.productos.find((x) => x.sku === MUESTRA[n.slug]) ?? catalogo?.productos[0];
            return (
              <Link key={n.slug} href={`/n/${n.slug}`} className="cartulina">
                <span className="cartel-negocio">{n.nombre}</span>
                {p && p.centavos !== null && (
                  <span className="cartel-precio">
                    <small>{p.nombre}</small>
                    {dinero(p.centavos, "").trim()}
                  </span>
                )}
                <span>{FORMATO[n.slug] ?? "Catálogo propio"}. {catalogo ? `${catalogo.productos.length} productos` : "Hoja en línea"}.</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="ancho dos">
        <div>
          <h2>Lo que un agente puede hacer</h2>
          <dl className="lista">
            <dt>Preguntar precios</dt>
            <dd>Busca por palabras, categoría o presupuesto, y respeta las ofertas con fecha.</dd>
            <dt>Revisar existencias</dt>
            <dd>Resta lo que ya está apartado. Si el negocio no publica cantidades, lo dice.</dd>
            <dt>Apartar</dt>
            <dd>Guarda las piezas unas horas a nombre de alguien y entrega un folio. No cobra.</dd>
          </dl>
        </div>
        <div>
          <h2>Lo que no sale de tu hoja</h2>
          <p>
            Solo se publican las columnas reconocidas, como nombre, precio o existencias. El costo, el proveedor y cualquier
            otra columna se quedan fuera, y el revisor te enseña cuáles son.
          </p>
        </div>
      </section>
    </>
  );
}

import Papa from "papaparse";

const CAMPOS = "retailer_id,name,description,availability,price,currency,sale_price,url,image_url,inventory,category,brand,color,size,retailer_product_group_id,visibility";

interface ProductoMeta {
  retailer_id?: string;
  name?: string;
  description?: string;
  availability?: string;
  price?: string;
  currency?: string;
  sale_price?: string;
  url?: string;
  image_url?: string;
  inventory?: number;
  category?: string;
  brand?: string;
  color?: string;
  size?: string;
  retailer_product_group_id?: string;
  visibility?: string;
}

/**
 * Meta usa centavos al escribir y texto con formato al leer ("MX$150.00"). Si
 * llegara un entero pelón no se sabría cuál de los dos es, y el error sería de
 * 100 veces: mejor dejarlo vacío, que se publica como "a consultar".
 */
const precioSeguro = (p?: string) => (p && !/^\d+$/.test(p.trim()) ? p : undefined);

/**
 * Baja un catálogo de WhatsApp Business por la Graph API de Meta y lo devuelve
 * como CSV con los mismos encabezados que usa Commerce Manager.
 */
export async function bajarCatalogoWhatsapp(
  catalogo: string,
  token: string,
  { version = "v27.0", pedir = fetch }: { version?: string; pedir?: typeof fetch } = {},
): Promise<{ csv: string; total: number }> {
  if (!/^\d+$/.test(catalogo)) throw new Error("El id del catálogo son solo números");
  const base = new URL(`https://graph.facebook.com/${version}/${catalogo}/products`);
  base.searchParams.set("fields", CAMPOS);
  base.searchParams.set("limit", "100");
  const filas: Record<string, unknown>[] = [];
  let despues: string | undefined;
  do {
    if (despues) base.searchParams.set("after", despues);
    const r = await pedir(base, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
    const c = (await r.json().catch(() => ({}))) as {
      data?: ProductoMeta[];
      error?: { message?: string };
      paging?: { next?: string; cursors?: { after?: string } };
    };
    if (!r.ok || c.error) throw new Error(`Meta respondió ${r.status}: ${c.error?.message ?? "sin detalle"}`);
    for (const p of c.data ?? []) {
      filas.push({
        id: p.retailer_id,
        title: p.name,
        description: p.description,
        availability: p.availability,
        price: precioSeguro(p.price),
        currency: p.currency,
        sale_price: precioSeguro(p.sale_price),
        link: p.url,
        image_link: p.image_url,
        // Meta manda 0 también cuando el negocio nunca llenó el inventario.
        quantity_to_sell_on_facebook: p.inventory || undefined,
        product_type: p.category,
        brand: p.brand,
        color: p.color,
        size: p.size,
        item_group_id: p.retailer_product_group_id,
        status: p.visibility,
      });
    }
    const siguiente = c.paging?.next ? c.paging.cursors?.after : undefined;
    despues = siguiente === despues ? undefined : siguiente;
  } while (despues);
  return { csv: Papa.unparse(filas), total: filas.length };
}

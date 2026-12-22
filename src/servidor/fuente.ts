import { construirCatalogo, decodificar, leerCsv } from "../nucleo/catalogo";
import type { Catalogo, Negocio } from "../nucleo/tipos";

const FRESCO_MS = 5 * 60_000;
const MAX_BYTES = 5_000_000;
const copias = new Map<string, { catalogo: Catalogo; leido: number }>();

async function descargar(url: string, moneda: string): Promise<Catalogo> {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!r.ok) throw new Error(`la hoja respondió ${r.status}`);
  if (r.headers.get("content-type")?.includes("text/html")) {
    throw new Error("la liga abre una página, no un CSV; en Google Sheets usa Archivo > Compartir > Publicar en la web > CSV");
  }
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new Error("la hoja pesa más de 5 MB");
  const catalogo = construirCatalogo(leerCsv(decodificar(bytes)), moneda);
  if (!catalogo.productos.length) throw new Error(catalogo.avisos.find((a) => a.nivel === "error")?.mensaje);
  return catalogo;
}

/**
 * Catálogo de una hoja publicada en la web. Se vuelve a leer cada 5 minutos y,
 * si la hoja falla, se sigue usando la última copia buena.
 */
export async function catalogoRemoto(url: string, moneda: string): Promise<{ catalogo: Catalogo; leido: number }> {
  const copia = copias.get(url);
  if (copia && Date.now() - copia.leido < FRESCO_MS) return copia;
  try {
    const nueva = { catalogo: await descargar(url, moneda), leido: Date.now() };
    copias.set(url, nueva);
    return nueva;
  } catch (e) {
    console.error(`No se pudo leer ${new URL(url).host}: ${(e as Error).message}`);
    if (copia) return copia;
    throw e;
  }
}

export interface NegocioCompilado {
  negocio: Negocio;
  /** null cuando el catálogo vive en una URL y se lee al momento. */
  catalogo: Catalogo | null;
  /** Fecha en que se leyó el archivo. */
  leido: number;
}

export async function cargar(n: NegocioCompilado): Promise<{ negocio: Negocio; catalogo: Catalogo; leido: number }> {
  if (n.catalogo) return { negocio: n.negocio, catalogo: n.catalogo, leido: n.leido };
  const origen = n.negocio.catalogo;
  if (!("url" in origen)) throw new Error("Negocio sin catálogo");
  return { negocio: n.negocio, ...(await catalogoRemoto(origen.url, n.negocio.moneda)) };
}

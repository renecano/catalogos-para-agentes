import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerArchivo } from "../src/nucleo/hoja";
import { esquemaNegocio, type Negocio } from "../src/nucleo/tipos";
import type { NegocioCompilado } from "../src/servidor/fuente";
import { z } from "zod";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CARPETA = path.join(RAIZ, "negocios");
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function leerNegocio(slug: string, carpeta = CARPETA): Promise<NegocioCompilado> {
  if (!SLUG.test(slug)) throw new Error(`"${slug}" no sirve como nombre de carpeta: usa minúsculas, números y guiones`);
  const dir = path.join(carpeta, slug);
  const r = esquemaNegocio.safeParse(JSON.parse(await readFile(path.join(dir, "negocio.json"), "utf8")));
  if (!r.success) throw new Error(`negocios/${slug}/negocio.json no es válido:\n${z.prettifyError(r.error)}`);
  const negocio: Negocio = { ...r.data, slug };
  const catalogo =
    "archivo" in negocio.catalogo ? await leerArchivo(path.join(dir, negocio.catalogo.archivo), negocio.moneda) : null;
  return { negocio, catalogo, leido: Date.now() };
}

export async function slugs(carpeta = CARPETA): Promise<string[]> {
  const entradas = await readdir(carpeta, { withFileTypes: true });
  return entradas.filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

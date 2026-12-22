import { readFile } from "node:fs/promises";
import { readSheet } from "read-excel-file/node";
import { construirCatalogo, decodificar, leerCsv } from "./catalogo";
import type { Catalogo } from "./tipos";

export async function leerArchivo(ruta: string, moneda?: string): Promise<Catalogo> {
  const bytes = await readFile(ruta);
  const filas = /\.xlsx$/i.test(ruta) ? ((await readSheet(bytes)) as unknown[][]) : leerCsv(decodificar(bytes));
  return construirCatalogo(filas, moneda);
}

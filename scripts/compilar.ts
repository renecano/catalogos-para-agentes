/**
 * Lee negocios/ y deja un JSON que la app importa. Así los errores del catálogo
 * detienen el despliegue en vez de aparecer frente a un cliente.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { leerNegocio, RAIZ, slugs } from "./negocios-disco";

let mal = false;
const listos = [];
for (const slug of await slugs()) {
  try {
    const n = await leerNegocio(slug);
    listos.push(n);
    const avisos = n.catalogo?.avisos ?? [];
    console.log(`${slug}: ${n.catalogo ? `${n.catalogo.productos.length} productos` : "hoja en línea"}, ${avisos.length} avisos`);
    for (const a of avisos) console.log(`  ${a.nivel}${a.fila ? ` fila ${a.fila}` : ""}: ${a.mensaje}`);
    if (n.catalogo && !n.catalogo.productos.length) mal = true;
  } catch (e) {
    mal = true;
    console.error(`${slug}: ${(e as Error).message}`);
  }
}
if (mal) {
  console.error("Corrige lo anterior antes de publicar.");
  process.exit(1);
}
const salida = path.join(RAIZ, "src/generado");
await mkdir(salida, { recursive: true });
await writeFile(path.join(salida, "negocios.json"), JSON.stringify(listos));

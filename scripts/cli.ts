import { copyFile, mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { crearAlmacen } from "../src/almacen";
import { leerArchivo } from "../src/nucleo/hoja";
import { aSlug } from "../src/nucleo/texto";
import { type Catalogo, esquemaNegocio } from "../src/nucleo/tipos";
import { bajarCatalogoWhatsapp } from "../src/nucleo/whatsapp";
import { cargar } from "../src/servidor/fuente";
import { instrucciones, registrarHerramientas } from "../src/servidor/herramientas";
import { CARPETA, leerNegocio, SLUG } from "./negocios-disco";

const AYUDA = `Uso: npm run catalogo -- <orden>

  revisar <archivo.csv|archivo.xlsx|negocio>     Muestra qué se entendió y qué hay que corregir
  crear <negocio> <archivo> --nombre "Mi tienda" Crea negocios/<negocio>/ con el catálogo
  whatsapp <negocio> --catalogo <id>             Baja el catálogo de WhatsApp (usa META_TOKEN)
  servir <archivo|negocio>                       Servidor MCP local por stdio
`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { nombre: { type: "string" }, catalogo: { type: "string" }, moneda: { type: "string", default: "MXN" } },
});
const [orden, objetivo, archivo] = positionals;
const esArchivo = (t: string) => /\.(csv|xlsx)$/i.test(t);

function informe(c: Catalogo) {
  console.log(`${c.productos.length} productos`);
  for (const [campo, col] of Object.entries(c.columnas)) console.log(`  ${campo} <- "${col}"`);
  if (c.ignoradas.length) console.log(`Columnas que NO se publican: ${c.ignoradas.join(", ")}`);
  for (const a of c.avisos) console.log(`${a.nivel}${a.fila ? ` fila ${a.fila}` : ""}: ${a.mensaje}`);
}

async function principal() {
  if (!orden || !objetivo) {
    console.log(AYUDA);
    process.exitCode = 1;
    return;
  }
  if (orden === "revisar") {
    const c = esArchivo(objetivo)
      ? await leerArchivo(objetivo, values.moneda)
      : (await cargar(await leerNegocio(objetivo))).catalogo;
    informe(c);
    if (c.avisos.some((a) => a.nivel === "error")) process.exitCode = 1;
  } else if (orden === "crear") {
    if (!archivo || !esArchivo(archivo) || !values.nombre) throw new Error('Falta el archivo .csv o .xlsx, o --nombre "..."');
    if (!SLUG.test(objetivo)) throw new Error(`"${objetivo}" no sirve; prueba con "${aSlug(objetivo)}"`);
    const dir = path.join(CARPETA, objetivo);
    if (await stat(dir).catch(() => null)) throw new Error(`Ya existe negocios/${objetivo}`);
    const c = await leerArchivo(archivo, values.moneda);
    if (!c.productos.length) {
      informe(c);
      throw new Error("No se creó nada.");
    }
    const destino = `catalogo${path.extname(archivo).toLowerCase()}`;
    const config = esquemaNegocio.parse({ nombre: values.nombre, moneda: values.moneda, catalogo: { archivo: destino } });
    await mkdir(dir, { recursive: true });
    await copyFile(archivo, path.join(dir, destino));
    await writeFile(path.join(dir, "negocio.json"), `${JSON.stringify(config, null, 2)}\n`);
    informe(c);
    console.log(`\nListo: negocios/${objetivo}/. Completa dirección, horario y whatsapp en negocio.json.`);
  } else if (orden === "whatsapp") {
    const token = process.env.META_TOKEN;
    if (!values.catalogo || !token) throw new Error("Falta --catalogo <id> o la variable META_TOKEN");
    const n = await leerNegocio(objetivo);
    const origen = n.negocio.catalogo;
    if (!("archivo" in origen) || !/\.csv$/i.test(origen.archivo)) throw new Error("negocio.json debe apuntar a un archivo .csv");
    const { csv, total } = await bajarCatalogoWhatsapp(values.catalogo, token, { version: process.env.META_VERSION });
    if (!total) throw new Error("El catálogo vino vacío; no se cambió nada.");
    await writeFile(path.join(CARPETA, objetivo, origen.archivo), csv);
    informe((await leerNegocio(objetivo)).catalogo!);
  } else if (orden === "servir") {
    const compilado = esArchivo(objetivo)
      ? {
          negocio: {
            ...esquemaNegocio.parse({ nombre: values.nombre ?? path.parse(objetivo).name, moneda: values.moneda, catalogo: { archivo: "local.csv" } }),
            slug: aSlug(path.parse(objetivo).name) || "local",
          },
          catalogo: await leerArchivo(objetivo, values.moneda),
          leido: Date.now(),
        }
      : await leerNegocio(objetivo);
    const almacen = crearAlmacen();
    // stdout es el canal del protocolo; los mensajes para personas van a stderr.
    console.error(`${compilado.negocio.nombre}: servidor MCP listo por stdio`);
    serveStdio(() => {
      const s = new McpServer(
        { name: compilado.negocio.slug, version: "0.1.0" },
        { instructions: instrucciones(compilado.negocio) },
      );
      registrarHerramientas(s, { negocio: compilado.negocio, almacen, catalogo: () => cargar(compilado) });
      return s;
    });
  } else {
    console.log(AYUDA);
    process.exitCode = 1;
  }
}

principal().catch((e: Error) => {
  console.error(e.message);
  process.exitCode = 1;
});

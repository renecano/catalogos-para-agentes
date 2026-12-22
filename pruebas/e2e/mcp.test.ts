import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { describe, expect, it } from "vitest";
import { llamar } from "../../src/ui/mcp";
import { PREGUNTAS } from "../../src/ui/preguntas";

const base = process.env.URL_BASE ?? process.env.URL_LOCAL!;
const local = !process.env.URL_BASE;
const mcp = (slug: string) => `${base}/n/${slug}/mcp`;

type R = { content: { text: string }[]; isError?: boolean; structuredContent: Record<string, any> };
async function conectar(slug: string, opciones = {}) {
  const c = new Client({ name: "e2e", version: "1" }, opciones);
  await c.connect(new StreamableHTTPClientTransport(new URL(mcp(slug))));
  return { c, usar: (name: string, args: Record<string, unknown> = {}) => c.callTool({ name, arguments: args }) as Promise<unknown> as Promise<R> };
}

describe.each([
  ["protocolo 2025", { versionNegotiation: { mode: "legacy" } }],
  ["protocolo 2026-07-28", { versionNegotiation: { mode: { pin: "2026-07-28" } } }],
])("cliente oficial, %s", (_n, opciones) => {
  it("busca, aparta, consulta y cancela", async () => {
    const { c, usar } = await conectar("panaderia-la-espiga", opciones);
    expect(c.getInstructions()).toMatch(/FICTICIO/);
    expect((await c.listTools()).tools).toHaveLength(6);
    const b = await usar("buscar_productos", { texto: "conchas" });
    expect(b.structuredContent.total).toBe(2);
    const a = await usar("apartar_producto", { sku: "PAN-11", cantidad: 2, nombre_cliente: "Prueba e2e" });
    expect(a.structuredContent).toMatchObject({ estado: "activo", total: 8 });
    if (local || a.structuredContent.persistente) {
      const folio = a.structuredContent.folio;
      expect((await usar("consultar_apartado", { folio })).structuredContent.estado).toBe("activo");
      expect((await usar("cancelar_apartado", { folio })).structuredContent.estado).toBe("cancelado");
    }
    await c.close();
  });
});

it("las preguntas de la demo dan una respuesta útil", async () => {
  for (const [slug, preguntas] of Object.entries(PREGUNTAS)) {
    for (const p of preguntas) {
      const r = await llamar(mcp(slug), p.herramienta, p.args);
      // La ferretería solo tiene 2 taladros: pedir 3 enseña el rechazo.
      expect(r.error, `${slug}: ${p.pregunta}\n${r.texto}`).toBe(p.args.sku === "TAL-12");
      expect(r.texto).not.toMatch(/No hay productos|Lo más parecido/);
    }
  }
});

it("el costo no sale por ningún lado", async () => {
  const { c, usar } = await conectar("panaderia-la-espiga");
  const r = await usar("buscar_productos", { limite: 50 });
  expect(JSON.stringify(r)).not.toMatch(/costo|5\.2\b/i);
  await c.close();
});

it("CORS, 404 y encabezados", async () => {
  const o = await fetch(mcp("panaderia-la-espiga"), { method: "OPTIONS" });
  expect(o.status).toBe(204);
  expect(o.headers.get("access-control-allow-origin")).toBe("*");
  expect((await fetch(mcp("no-existe"), { method: "POST", body: "{}" })).status).toBe(404);
  expect((await fetch(`${base}/n/no-existe`)).status).toBe(404);
  expect((await fetch(`${base}/convertir`)).status).toBe(200);
});

it("el panel de demo no enseña nombres ni folios completos", async () => {
  await llamar(mcp("ropa-hilo-imaginario"), "apartar_producto", { sku: "CALCETIN-NEG-UNI", cantidad: 1, nombre_cliente: "Nombre Privado" });
  const r = await fetch(`${base}/api/n/ropa-hilo-imaginario/apartados`);
  const t = await r.text();
  expect(r.status).toBe(200);
  expect(t).not.toMatch(/Nombre Privado|[2-9A-Z]{5}-[2-9A-Z]{5}/);
  const p = await fetch(`${base}/api/n/ropa-hilo-imaginario/apartados`, { method: "PATCH", body: "{}" });
  expect(p.status).toBe(403);
});

it.runIf(local)("el panel del dueño pide clave y entrega", async () => {
  const api = `${base}/api/n/ferreteria-el-tornillo/apartados`;
  expect((await fetch(api)).status).toBe(401);
  const { datos } = await llamar(mcp("ferreteria-el-tornillo"), "apartar_producto", { sku: "MAR-16", cantidad: 1, nombre_cliente: "Carla" });
  const headers = { authorization: "Bearer clave-de-prueba" };
  const lista = await (await fetch(api, { headers })).json();
  expect(lista.apartados[0]).toMatchObject({ folio: datos!.folio, cliente: "Carla", estado: "activo" });
  const entregar = () => fetch(api, { method: "PATCH", headers, body: JSON.stringify({ folio: datos!.folio, estado: "entregado" }) });
  expect((await entregar()).status).toBe(200);
  expect((await entregar()).status).toBe(409);
});

it.runIf(local)("la línea de comandos sirve un Excel por stdio", async () => {
  const c = new Client({ name: "e2e", version: "1" });
  await c.connect(
    new StdioClientTransport({
      command: "node_modules/.bin/tsx",
      args: ["scripts/cli.ts", "servir", "negocios/ferreteria-el-tornillo/catalogo.xlsx", "--nombre", "Mi ferretería"],
      stderr: "ignore",
    }),
  );
  const r = (await c.callTool({ name: "buscar_productos", arguments: { texto: "martillo" } })) as unknown as R;
  expect(r.structuredContent.productos[0]).toMatchObject({ sku: "MAR-16", precio: 189 });
  await c.close();
});

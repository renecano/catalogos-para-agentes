import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlmacenMemoria } from "../src/almacen/memoria";
import { construirCatalogo, leerCsv } from "../src/nucleo/catalogo";
import { esquemaNegocio } from "../src/nucleo/tipos";
import { instrucciones, registrarHerramientas } from "../src/servidor/herramientas";

const HOJA = `codigo,nombre,precio,oferta,existencias,color,talla,grupo
P-1,Playera,200,150,3,Negro,M,P
P-2,Playera,200,,0,Negro,G,P
T-1,Taza,,,,,,
Q-1,Pastel,400,,sobre pedido,,,
`;

let cliente: Client;
const almacen = () => new AlmacenMemoria();
async function conectar(extra: Record<string, unknown> = {}, al = almacen()) {
  const negocio = {
    ...esquemaNegocio.parse({ nombre: "Tienda", whatsapp: "520000000000", catalogo: { archivo: "a.csv" }, ...extra }),
    slug: "tienda",
  };
  const catalogo = construirCatalogo(leerCsv(HOJA));
  const s = new McpServer({ name: "t", version: "1" }, { instructions: instrucciones(negocio) });
  registrarHerramientas(s, { negocio, almacen: al, catalogo: async () => ({ catalogo, leido: Date.now() }) });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const c = new Client({ name: "prueba", version: "1" });
  await Promise.all([s.connect(b), c.connect(a as never)]);
  return c;
}
async function usar(name: string, args: Record<string, unknown> = {}, c = cliente) {
  const r = (await c.callTool({ name, arguments: args })) as {
    content: { text: string }[];
    isError?: boolean;
    structuredContent?: Record<string, any>;
  };
  return { texto: r.content[0]!.text, error: r.isError ?? false, datos: r.structuredContent! };
}
beforeEach(async () => void (cliente = await conectar()));

describe("herramientas MCP", () => {
  it("publica seis, y solo las de lectura si no hay apartados", async () => {
    expect((await cliente.listTools()).tools.map((t) => t.name).sort()).toEqual([
      "apartar_producto", "buscar_productos", "cancelar_apartado", "consultar_apartado", "info_negocio", "ver_productos",
    ]);
    const c = await conectar({ apartados: { activo: false } });
    expect((await c.listTools()).tools.map((t) => t.name)).toEqual(["info_negocio", "buscar_productos", "ver_productos"]);
  });

  it("avisa siempre que un negocio es ficticio", async () => {
    const c = await conectar({ ficticio: true });
    expect(c.getInstructions()).toMatch(/FICTICIO/);
    expect((await usar("buscar_productos", {}, c)).texto).toMatch(/ficticio/);
  });

  it("dice precio de oferta y no inventa lo que falta", async () => {
    const r = await usar("ver_productos", { skus: ["p-1", "T-1", "NADA"] });
    expect(r.datos.productos[0]).toMatchObject({ precio: 150, precioNormal: 200, unidadesDisponibles: 3 });
    expect(r.texto).toMatch(/Taza: precio a consultar; disponibilidad por confirmar/);
    expect(r.datos.noEncontrados).toEqual(["NADA"]);
    expect(r.datos.variantes.map((v: { sku: string }) => v.sku)).toEqual(["P-2"]);
  });

  it("aparta, descuenta, consulta y cancela", async () => {
    const a = await usar("apartar_producto", { sku: "P-1", cantidad: 2, nombre_cliente: "Ana", contacto: "ana@ejemplo.mx" });
    expect(a.error).toBe(false);
    expect(a.datos).toMatchObject({ estado: "activo", total: 300, cantidad: 2 });
    expect(a.datos.folio).toMatch(/^[2-9A-Z]{5}-[2-9A-Z]{5}$/);
    expect(a.datos.whatsapp).toContain("wa.me/520000000000");
    expect((await usar("ver_productos", { skus: ["P-1"] })).datos.productos[0].unidadesDisponibles).toBe(1);

    const de_mas = await usar("apartar_producto", { sku: "P-1", cantidad: 2, nombre_cliente: "Beto" });
    expect(de_mas).toMatchObject({ error: true, texto: expect.stringContaining("Solo quedan 1") });

    const q = await usar("consultar_apartado", { folio: String(a.datos.folio).toLowerCase() });
    expect(q.datos.estado).toBe("activo");
    expect(JSON.stringify(q)).not.toMatch(/Ana|ana@/);

    expect((await usar("cancelar_apartado", { folio: a.datos.folio })).error).toBe(false);
    expect((await usar("cancelar_apartado", { folio: a.datos.folio })).error).toBe(false);
    expect((await usar("ver_productos", { skus: ["P-1"] })).datos.productos[0].unidadesDisponibles).toBe(3);
  });

  it("marca por confirmar lo que no tiene existencias publicadas", async () => {
    const r = await usar("apartar_producto", { sku: "Q-1", cantidad: 1, nombre_cliente: "Ana" });
    expect(r.datos.porConfirmar).toBe(true);
    expect(r.texto).toMatch(/falta que el negocio confirme/);
  });

  it("un apartado vencido se reporta como vencido y no se cancela", async () => {
    const r = await usar("apartar_producto", { sku: "P-1", cantidad: 1, nombre_cliente: "Ana" });
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3 * 3600_000 });
    try {
      expect((await usar("consultar_apartado", { folio: r.datos.folio })).datos.estado).toBe("vencido");
      expect(await usar("cancelar_apartado", { folio: r.datos.folio })).toMatchObject({ error: true, texto: expect.stringContaining("vencido") });
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [{ sku: "P-2", cantidad: 1, nombre_cliente: "Ana" }, /agotado/],
    [{ sku: "ZZZ", cantidad: 1, nombre_cliente: "Ana" }, /No existe/],
    [{ sku: "P-1", cantidad: 0, nombre_cliente: "Ana" }, /./],
    [{ sku: "P-1", cantidad: 11, nombre_cliente: "Ana" }, /./],
    [{ sku: "P-1", cantidad: 1 }, /./],
  ])("rechaza %j", async (args, mensaje) => {
    const r = await usar("apartar_producto", args).catch((e: Error) => ({ error: true, texto: e.message }));
    expect(r.error).toBe(true);
    expect(r.texto).toMatch(mensaje);
  });
});

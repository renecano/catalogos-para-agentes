import { afterEach, describe, expect, it, vi } from "vitest";
import { esquemaNegocio, type Negocio } from "../src/nucleo/tipos";
import { bajarCatalogoWhatsapp } from "../src/nucleo/whatsapp";
import { construirCatalogo, leerCsv } from "../src/nucleo/catalogo";
import { catalogoRemoto } from "../src/servidor/fuente";
import { acceso, variableClave } from "../src/servidor/panel";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("hoja en línea", () => {
  it("se relee a los 5 minutos y usa la última copia buena si falla", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const url = "https://hojas.ejemplo/a.csv";
    const f = vi.fn(async () => new Response("nombre,precio\nPan,5\n", { headers: { "content-type": "text/csv" } }));
    vi.stubGlobal("fetch", f);
    expect((await catalogoRemoto(url, "MXN")).catalogo.productos[0]!.centavos).toBe(500);
    await catalogoRemoto(url, "MXN");
    expect(f).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 6 * 60_000);
    f.mockImplementation(async () => new Response("nombre,precio\nPan,7\n"));
    expect((await catalogoRemoto(url, "MXN")).catalogo.productos[0]!.centavos).toBe(700);

    vi.setSystemTime(Date.now() + 6 * 60_000);
    f.mockImplementation(async () => new Response("no", { status: 500 }));
    expect((await catalogoRemoto(url, "MXN")).catalogo.productos[0]!.centavos).toBe(700);
  });
  it("explica cuando la liga no es un CSV", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("<html>", { headers: { "content-type": "text/html; charset=utf-8" } }));
    await expect(catalogoRemoto("https://hojas.ejemplo/b", "MXN")).rejects.toThrow(/Publicar en la web/);
  });
});

describe("WhatsApp", () => {
  it("recorre las páginas y produce un CSV que se puede leer", async () => {
    const pedir = vi.fn(async (u: URL | RequestInfo) => {
      const despues = new URL(String(u)).searchParams.get("after");
      return Response.json(
        despues
          ? { data: [{ retailer_id: "2", name: "Dos", price: "2500", availability: "out of stock" }] }
          : {
              data: [{ retailer_id: "1", name: "Uno, con coma", price: "MX$150.00", currency: "MXN", availability: "in stock", inventory: 0, visibility: "published" }],
              paging: { next: "https://x", cursors: { after: "c1" } },
            },
      );
    });
    const r = await bajarCatalogoWhatsapp("123", "ficha", { pedir: pedir as typeof fetch });
    expect(r.total).toBe(2);
    const { productos } = construirCatalogo(leerCsv(r.csv));
    expect(productos[0]).toMatchObject({ sku: "1", nombre: "Uno, con coma", centavos: 15000, disponibilidad: "disponible", existencias: null });
    // "2500" podría ser 25.00 o 2,500.00: no se adivina.
    expect(productos[1]).toMatchObject({ centavos: null, disponibilidad: "agotado" });
  });
  it("muestra el error de Meta y no acepta ids raros", async () => {
    const pedir = (async () => Response.json({ error: { message: "Token vencido" } }, { status: 400 })) as typeof fetch;
    await expect(bajarCatalogoWhatsapp("1", "x", { pedir })).rejects.toThrow(/Token vencido/);
    await expect(bajarCatalogoWhatsapp("../me", "x", { pedir })).rejects.toThrow(/solo números/);
  });
});

describe("panel", () => {
  const n = (ficticio: boolean) =>
    ({ ...esquemaNegocio.parse({ nombre: "X", ficticio, catalogo: { archivo: "a.csv" } }), slug: "mi-tienda" }) as Negocio;
  it("un negocio real sin clave queda cerrado, no abierto", () => {
    expect(variableClave("mi-tienda")).toBe("CLAVE_PANEL_MI_TIENDA");
    expect(acceso(n(false), null, {})).toBe("sin_configurar");
    expect(acceso(n(true), null, {})).toBe("demo");
  });
  it("compara la clave", () => {
    const env = { CLAVE_PANEL_MI_TIENDA: "abc" };
    expect(acceso(n(false), "Bearer abc", env)).toBe("dueno");
    expect(acceso(n(false), "Bearer abd", env)).toBe("negado");
    expect(acceso(n(true), null, env)).toBe("negado");
  });
});

it("negocio.json rechaza campos mal escritos y ligas sin https", () => {
  expect(esquemaNegocio.safeParse({ nombre: "X", horarios: "", catalogo: { archivo: "a.csv" } }).success).toBe(false);
  expect(esquemaNegocio.safeParse({ nombre: "X", catalogo: { url: "http://x.mx/a.csv" } }).success).toBe(false);
  expect(esquemaNegocio.safeParse({ nombre: "X", catalogo: { archivo: "../a.csv" } }).success).toBe(false);
});

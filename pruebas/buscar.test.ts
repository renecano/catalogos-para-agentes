import { describe, expect, it } from "vitest";
import { leerNegocio } from "../scripts/negocios-disco";
import { buscar, type Filtros } from "../src/nucleo/buscar";

const pan = (await leerNegocio("panaderia-la-espiga")).catalogo!.productos;
const fer = (await leerNegocio("ferreteria-el-tornillo")).catalogo!.productos;
const ropa = (await leerNegocio("ropa-hilo-imaginario")).catalogo!.productos;
const skus = (ps: typeof pan, f: Filtros) => buscar(ps, f, (p) => p.disponibilidad !== "agotado").productos.map((p) => p.sku);

describe("buscar", () => {
  it("ignora plurales, acentos y palabras de relleno", () => {
    expect(skus(pan, { texto: "¿Tienen CONCHAS?" })).toEqual(["PAN-02", "PAN-01"]);
    expect(skus(pan, { texto: "cafe" })).toEqual(["BEB-01"]);
  });
  it("combina producto, color y talla, sin importar el género", () => {
    expect(skus(ropa, { texto: "playera negra M" })).toEqual(["PLAYERA-NEG-M"]);
  });
  it("filtra por precio y disponibilidad", () => {
    expect(skus(pan, { categoria: "pan dulce", precioMaximo: 16 }).sort()).toEqual(["PAN-01", "PAN-02", "PAN-04", "PAN-05"]);
    expect(skus(pan, { categoria: "pan dulce", precioMaximo: 16, soloDisponibles: true })).not.toContain("PAN-04");
  });
  it("usa el precio de oferta al filtrar", () => {
    expect(skus(ropa, { texto: "playera", precioMaximo: 180 }).length).toBeGreaterThan(0);
  });
  it("tolera una letra mal, pero avisa que no es exacta", () => {
    const s = buscar(fer, { texto: "matillo" }, () => true);
    expect(s.productos[0]!.sku).toBe("MAR-16");
    expect(s.exacta).toBe(false);
  });
  it("encuentra por código", () => expect(skus(fer, { texto: "tor 316 2" })).toEqual(["TOR-316-2"]));
  it("sin filtros devuelve todo y sin coincidencias, nada", () => {
    expect(skus(pan, {})).toHaveLength(pan.length);
    expect(skus(pan, { texto: "bicicleta" })).toEqual([]);
  });
});

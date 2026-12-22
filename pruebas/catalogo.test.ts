import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import writeExcelFile from "write-excel-file/node";
import { construirCatalogo, decodificar, leerCsv, precioVigente } from "../src/nucleo/catalogo";
import { leerArchivo } from "../src/nucleo/hoja";
import { leerNegocio, slugs } from "../scripts/negocios-disco";

const csv = (t: string) => construirCatalogo(leerCsv(t));

describe("construirCatalogo", () => {
  it("lee una hoja sencilla y nunca publica el costo ni el proveedor", () => {
    const c = csv("Código,Producto,Precio,Existencias,Costo,Proveedor\nA1,Concha,$14.00,5,secreto-5.20,Don Pepe\n");
    expect(c.productos).toHaveLength(1);
    expect(c.productos[0]).toMatchObject({ sku: "A1", nombre: "Concha", centavos: 1400, moneda: "MXN", existencias: 5 });
    expect(c.ignoradas).toEqual(["Costo", "Proveedor"]);
    expect(JSON.stringify(c.productos)).not.toMatch(/secreto|Pepe/);
  });

  it("acepta punto y coma, BOM y notas antes del encabezado, y conserva el número de fila", () => {
    const c = csv("\uFEFFLista de precios;;\n;;\nNombre;Precio;Stock\nBolillo;3,50;10\n;5;1\n");
    expect(c.productos[0]).toMatchObject({ sku: "bolillo", centavos: 350 });
    expect(c.avisos).toContainEqual({ nivel: "error", fila: 5, mensaje: expect.stringContaining("sin nombre") });
  });

  it("lee el formato de Meta con variantes, ofertas y productos archivados", () => {
    const c = csv(
      [
        "id,title,description,availability,condition,price,sale_price,sale_price_effective_date,item_group_id,color,size,quantity_to_sell_on_facebook,status",
        "P-N-M,Playera,x,in stock,new,219.00 MXN,179.00 MXN,2026-01-01T00:00-06:00/2026-02-01T00:00-06:00,P,Negro,M,3,active",
        "P-N-G,Playera,x,in stock,new,219.00 MXN,,,P,Negro,G,0,active",
        "P-V,Vieja,x,in stock,new,10.00 MXN,,,,,,1,archived",
      ].join("\n"),
    );
    expect(c.productos.map((p) => p.sku)).toEqual(["P-N-M", "P-N-G"]);
    const [a, b] = c.productos;
    expect(precioVigente(a!, Date.parse("2026-01-15"))).toEqual({ centavos: 17900, enOferta: true });
    expect(precioVigente(a!, Date.parse("2026-03-01"))).toEqual({ centavos: 21900, enOferta: false });
    // "in stock" con 0 piezas: gana lo que promete menos.
    expect(b!.disponibilidad).toBe("agotado");
  });

  it("avisa de códigos repetidos, precios ilegibles y ofertas que no rebajan", () => {
    const c = csv("sku,nombre,precio,oferta\nA,Uno,10,\na,Otro,20,\nB,Dos,consultar,\nC,Tres,10,15\n");
    expect(c.productos.map((p) => p.sku)).toEqual(["A", "B", "C"]);
    expect(c.productos[1]!.centavos).toBeNull();
    expect(c.productos[2]!.oferta).toBeUndefined();
    expect(c.avisos.filter((a) => a.fila).map((a) => a.fila)).toEqual([3, 4, 5]);
  });

  it("genera códigos distintos cuando faltan", () => {
    const c = csv("nombre,precio\nPan,1\nPan,2\n");
    expect(c.productos.map((p) => p.sku)).toEqual(["pan", "pan-2"]);
  });

  it("explica cuando no hay encabezados", () => {
    expect(csv("a,b\n1,2\n").avisos[0]).toMatchObject({ nivel: "error", mensaje: expect.stringContaining("encabezados") });
    expect(csv("").productos).toEqual([]);
  });

  it("quita caracteres de control de los textos", () => {
    expect(csv("nombre,precio\n\"Pan\u0000\u202e dulce\n\n rico\",5\n").productos[0]!.nombre).toBe("Pan dulce rico");
  });
});

it("decodifica CSV guardado por Excel en Windows", () => {
  expect(decodificar(new Uint8Array([0x50, 0x69, 0xf1, 0x61]))).toBe("Piña");
  expect(decodificar(new TextEncoder().encode("Piña"))).toBe("Piña");
});

describe("archivos", () => {
  let dir: string;
  beforeAll(async () => void (dir = await mkdtemp(path.join(tmpdir(), "cat-"))));
  afterAll(() => rm(dir, { recursive: true }));

  it("un Excel y su CSV dan el mismo catálogo", async () => {
    const filas = [["Clave", "Artículo", "Precio", "Stock"], ["M-1", "Martillo", 189.9, 4], ["M-2", "Clavo", 0.5, 0]];
    await writeExcelFile(filas).toFile(path.join(dir, "a.xlsx"));
    await writeFile(path.join(dir, "a.csv"), filas.map((f) => f.join(",")).join("\n"));
    const [x, c] = await Promise.all([leerArchivo(path.join(dir, "a.xlsx")), leerArchivo(path.join(dir, "a.csv"))]);
    expect(x.productos).toHaveLength(2);
    expect(x).toEqual(c);
  });

  it("los negocios incluidos cargan sin avisos y están marcados como ficticios", async () => {
    const todos = await Promise.all((await slugs()).map((s) => leerNegocio(s)));
    expect(todos).toHaveLength(3);
    for (const n of todos) {
      expect(n.negocio.ficticio).toBe(true);
      expect(n.catalogo!.avisos).toEqual([]);
    }
  });
});

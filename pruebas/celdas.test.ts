import { describe, expect, it } from "vitest";
import { leerEnlace, leerExistencias, leerNumero, leerPrecio } from "../src/nucleo/celdas";

describe("leerNumero", () => {
  it.each([
    ["1250", 1250],
    ["1,250", 1250],
    ["1,250.50", 1250.5],
    ["1.250,50", 1250.5],
    ["12,50", 12.5],
    ["1,250,000", 1250000],
    ["1.250.000", 1250000],
    ["14.5", 14.5],
    ["-3", -3],
  ])("%s", (t, n) => expect(leerNumero(t)).toBe(n));
  it.each(["", "abc", "10-20", "1.2.3", "12a", "1,25,3"])("rechaza %j", (t) => expect(leerNumero(t)).toBeNull());
});

describe("leerPrecio", () => {
  it.each([
    ["$14.00", 1400, undefined],
    ["$1,249", 124900, undefined],
    ["219.00 MXN", 21900, "MXN"],
    ["MX$150.00", 15000, "MXN"],
    ["$ 85 M.N.", 8500, "MXN"],
    ["9.99 USD", 999, "USD"],
    ["25 pesos", 2500, undefined],
    [1.1, 110, undefined],
    [19.99, 1999, undefined],
  ])("%s", (celda, centavos, moneda) => expect(leerPrecio(celda)).toEqual({ centavos, moneda }));
  it("vacío no es un problema", () => expect(leerPrecio("  ")).toBeNull());
  it.each([0, "$0.00", -5, "consultar", "100 - 200", Number.NaN])("no inventa un precio para %s", (c) =>
    expect(leerPrecio(c)).toHaveProperty("problema"));
});

describe("leerExistencias", () => {
  it.each([
    [12, 12, "disponible"],
    ["12 pzas", 12, "disponible"],
    [0, 0, "agotado"],
    ["in stock", null, "disponible"],
    ["Sí", null, "disponible"],
    ["AGOTADO", null, "agotado"],
    ["Sobre pedido", null, "sobre_pedido"],
    [true, null, "disponible"],
  ])("%s", (celda, existencias, disponibilidad) =>
    expect(leerExistencias(celda)).toMatchObject({ existencias, disponibilidad }));
  it("lo que no entiende queda por confirmar y avisa", () => {
    expect(leerExistencias("quizá")).toMatchObject({ disponibilidad: "por_confirmar", problema: expect.any(String) });
  });
  it("negativos y decimales no prometen de más", () => {
    expect(leerExistencias(-2)).toMatchObject({ existencias: 0, disponibilidad: "agotado", problema: expect.any(String) });
    expect(leerExistencias(2.7)).toMatchObject({ existencias: 2, problema: expect.any(String) });
  });
});

it("solo acepta ligas http", () => {
  expect(leerEnlace("javascript:alert(1)")).toBeUndefined();
  expect(leerEnlace("no es liga")).toBeUndefined();
  expect(leerEnlace("https://ejemplo.mx/a")).toBe("https://ejemplo.mx/a");
});

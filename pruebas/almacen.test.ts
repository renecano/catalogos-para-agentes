import { spawn, type ChildProcess, spawnSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { connect, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AlmacenMemoria } from "../src/almacen/memoria";
import { AlmacenRedis, comandoUpstash } from "../src/almacen/redis";
import type { Almacen, Apartado } from "../src/almacen/tipos";

let n = 0;
const apartado = (x: Partial<Apartado> = {}): Apartado => ({
  folio: `FOLIO-${String(++n).padStart(5, "0")}`,
  negocio: "tienda",
  sku: "A",
  producto: "Cosa",
  cantidad: 1,
  centavos: 1000,
  moneda: "MXN",
  cliente: "Ana",
  estado: "activo",
  porConfirmar: false,
  creado: Date.now(),
  expira: Date.now() + 60_000,
  ...x,
});
const pedir = (al: Almacen, a: Apartado, existencias: number | null = 5, extra: { clave?: string; maxActivos?: number } = {}) =>
  al.apartar({ apartado: a, existencias, maxActivos: 100, ...extra });

function contrato(crear: () => Promise<Almacen>) {
  let al: Almacen;
  beforeEach(async () => void (al = await crear()));

  it("no aparta más de lo que hay, aunque lleguen todos a la vez", async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => pedir(al, apartado(), 5)));
    expect(r.filter((x) => x.ok)).toHaveLength(5);
    expect(r.filter((x) => !x.ok && x.motivo === "sin_existencias")).toHaveLength(15);
    expect((await al.apartadas("tienda", ["A", "B"])).get("A")).toBe(5);
  });
  it("dice cuántas quedan", async () => {
    await pedir(al, apartado({ cantidad: 3 }), 5);
    expect(await pedir(al, apartado({ cantidad: 3 }), 5)).toEqual({ ok: false, motivo: "sin_existencias", disponibles: 2 });
  });
  it("sin dato de existencias no limita", async () => {
    expect((await pedir(al, apartado({ cantidad: 99 }), null)).ok).toBe(true);
  });
  it("un apartado vencido libera sus piezas", async () => {
    await pedir(al, apartado({ cantidad: 5, expira: Date.now() + 40 }), 5);
    expect((await pedir(al, apartado(), 5)).ok).toBe(false);
    await new Promise((r) => setTimeout(r, 60));
    expect((await al.apartadas("tienda", ["A"])).get("A")).toBe(0);
    expect((await pedir(al, apartado({ cantidad: 5 }), 5)).ok).toBe(true);
  });
  it("cancelar libera, y solo se puede una vez", async () => {
    const a = apartado({ cantidad: 5 });
    await pedir(al, a, 5);
    const cierres = await Promise.all([al.cerrar("tienda", a.folio, "cancelado"), al.cerrar("tienda", a.folio, "entregado")]);
    expect(cierres.filter(Boolean)).toHaveLength(1);
    expect((await pedir(al, apartado({ cantidad: 5 }), 5)).ok).toBe(true);
  });
  it("repetir la clave no aparta dos veces, ni enseña el apartado de otra persona", async () => {
    const a = apartado();
    await pedir(al, a, 5, { clave: "k" });
    const otra = await pedir(al, apartado(), 5, { clave: "k" });
    expect(otra).toMatchObject({ ok: true, repetido: true, apartado: { folio: a.folio } });
    expect(await pedir(al, apartado({ cliente: "Beto" }), 5, { clave: "k" })).toEqual({ ok: false, motivo: "clave_en_uso" });
    expect((await al.apartadas("tienda", ["A"])).get("A")).toBe(1);
  });
  it("respeta el tope de apartados activos y separa los negocios", async () => {
    await pedir(al, apartado(), 5, { maxActivos: 1 });
    expect(await pedir(al, apartado({ sku: "B" }), 5, { maxActivos: 1 })).toEqual({ ok: false, motivo: "limite" });
    const otro = apartado({ negocio: "otra" });
    expect((await pedir(al, otro, 5, { maxActivos: 1 })).ok).toBe(true);
    expect(await al.obtener("tienda", otro.folio)).toBeNull();
    expect(await al.listar("otra", 10)).toHaveLength(1);
  });
}

describe("en memoria", () => contrato(async () => new AlmacenMemoria()));

const hayRedis = spawnSync("redis-server", ["--version"]).status === 0;
if (!hayRedis && process.env.CI) throw new Error("En CI hace falta redis-server para probar el almacén de producción");

/** Redis de verdad detrás de un servidor que imita la API REST de Upstash. */
describe.skipIf(!hayRedis)("en Redis", () => {
  let redis: ChildProcess;
  let puente: Server;
  let url = "";
  const puerto = 20_000 + Math.floor(Math.random() * 20_000);

  beforeAll(async () => {
    redis = spawn("redis-server", ["--port", String(puerto), "--save", "", "--bind", "127.0.0.1"], { stdio: "ignore" });
    await vi.waitFor(async () => expect(await resp(puerto, ["PING"])).toBe("PONG"), 5000);
    puente = createServer(async (req, res) => {
      let c = "";
      for await (const t of req) c += t;
      const ok = req.headers.authorization === "Bearer ficha";
      try {
        const cuerpo = ok ? { result: await resp(puerto, JSON.parse(c)) } : { error: "WRONGPASS" };
        res.writeHead(ok ? 200 : 401).end(JSON.stringify(cuerpo));
      } catch (e) {
        res.writeHead(400).end(JSON.stringify({ error: (e as Error).message }));
      }
    });
    await new Promise<void>((r) => puente.listen(0, "127.0.0.1", r));
    url = `http://127.0.0.1:${(puente.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    puente?.close();
    redis?.kill();
  });

  contrato(async () => {
    await resp(puerto, ["FLUSHALL"]);
    return new AlmacenRedis(comandoUpstash(url, "ficha"));
  });
  it("si Redis falla lanza un error, no finge que apartó", async () => {
    await expect(pedir(new AlmacenRedis(comandoUpstash(url, "mala")), apartado())).rejects.toThrow(/401.*WRONGPASS/);
  });
});

/** Cliente RESP mínimo: un comando por conexión. */
function resp(puerto: number, args: (string | number)[]): Promise<unknown> {
  return new Promise((ok, mal) => {
    const s: Socket = connect(puerto, "127.0.0.1");
    let b = Buffer.alloc(0);
    s.on("error", mal);
    s.on("connect", () => {
      const p = args.map(String);
      s.write(`*${p.length}\r\n${p.map((x) => `$${Buffer.byteLength(x)}\r\n${x}\r\n`).join("")}`);
    });
    s.on("data", (d) => {
      b = Buffer.concat([b, d as Buffer]);
      const r = leer(b, 0);
      if (!r) return;
      s.end();
      if (r.v instanceof Error) mal(r.v);
      else ok(r.v);
    });
  });
}
function leer(b: Buffer, i: number): { v: unknown; i: number } | null {
  const fin = b.indexOf("\r\n", i);
  if (fin < 0) return null;
  const linea = b.toString("utf8", i + 1, fin);
  const sig = fin + 2;
  switch (String.fromCharCode(b[i]!)) {
    case "+": return { v: linea, i: sig };
    case "-": return { v: new Error(linea), i: sig };
    case ":": return { v: Number(linea), i: sig };
    case "$": {
      const n = Number(linea);
      if (n < 0) return { v: null, i: sig };
      return b.length < sig + n + 2 ? null : { v: b.toString("utf8", sig, sig + n), i: sig + n + 2 };
    }
    default: {
      const v: unknown[] = [];
      let j = sig;
      for (let k = 0; k < Number(linea); k++) {
        const r = leer(b, j);
        if (!r) return null;
        v.push(r.v);
        j = r.i;
      }
      return { v, i: j };
    }
  }
}

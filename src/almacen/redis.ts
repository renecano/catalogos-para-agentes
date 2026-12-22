import { type Almacen, type Apartado, type ResultadoApartar, type Solicitud, mismoPedido } from "./tipos";

export type Comando = (args: (string | number)[]) => Promise<unknown>;

/** Cliente mínimo de la API REST de Upstash: un comando por POST. */
export function comandoUpstash(url: string, token: string): Comando {
  return async (args) => {
    const r = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const cuerpo = (await r.json().catch(() => ({}))) as { result?: unknown; error?: string };
    if (!r.ok || cuerpo.error) throw new Error(`Redis respondió ${r.status}: ${cuerpo.error ?? "sin detalle"}`);
    return cuerpo.result;
  };
}

const RETENCION_S = 30 * 24 * 3600;

/*
 * Revisar existencias y apartar tiene que ser un solo paso: si dos agentes
 * piden la última pieza al mismo tiempo, solo uno debe quedarse con ella.
 *
 * KEYS: hash de apartadas por SKU, zset de activos, apartado, zset historial, clave
 * ARGV: ahora, folio, cantidad, expira, existencias (-1 = sin dato), maxActivos, json, retención, usaClave
 */
const APARTAR = `
local ahora = tonumber(ARGV[1])
if ARGV[9] == '1' then
  local previo = redis.call('GET', KEYS[5])
  if previo then return {'repetido', previo} end
end
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ahora)
if redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[6]) then return {'limite'} end
local ocupadas = 0
local filas = redis.call('HGETALL', KEYS[1])
for i = 1, #filas, 2 do
  local cantidad, expira = string.match(filas[i + 1], '^(%d+)|(%d+)$')
  if tonumber(expira) <= ahora then redis.call('HDEL', KEYS[1], filas[i])
  else ocupadas = ocupadas + tonumber(cantidad) end
end
local existencias = tonumber(ARGV[5])
if existencias >= 0 and ocupadas + tonumber(ARGV[3]) > existencias then
  return {'sin_existencias', tostring(math.max(0, existencias - ocupadas))}
end
redis.call('HSET', KEYS[1], ARGV[2], ARGV[3] .. '|' .. ARGV[4])
redis.call('ZADD', KEYS[2], ARGV[4], ARGV[2])
redis.call('SET', KEYS[3], ARGV[7], 'EX', ARGV[8])
redis.call('ZADD', KEYS[4], ahora, ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[4], '-inf', ahora - tonumber(ARGV[8]) * 1000)
if ARGV[9] == '1' then redis.call('SET', KEYS[5], ARGV[2], 'EX', ARGV[8]) end
return {'ok'}
`;

/*
 * Cambia el apartado solo si nadie lo cambió desde que se leyó.
 * KEYS: apartado, hash de apartadas, zset de activos. ARGV: json leído, json nuevo, folio
 */
const CERRAR = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
redis.call('HDEL', KEYS[2], ARGV[3])
redis.call('ZREM', KEYS[3], ARGV[3])
return 1
`;

export class AlmacenRedis implements Almacen {
  readonly persistente = true;
  constructor(private cmd: Comando) {}

  // Las llaves entre {} caen en el mismo nodo si Redis está en clúster.
  private k = (negocio: string, ...resto: string[]) => [`cat:{${negocio}}`, ...resto].join(":");

  async apartar({ apartado: a, existencias, maxActivos, clave }: Solicitud): Promise<ResultadoApartar> {
    const r = (await this.cmd([
      "EVAL",
      APARTAR,
      5,
      this.k(a.negocio, "sku", a.sku),
      this.k(a.negocio, "activos"),
      this.k(a.negocio, "apartado", a.folio),
      this.k(a.negocio, "historial"),
      this.k(a.negocio, "clave", clave ?? "-"),
      Date.now(),
      a.folio,
      a.cantidad,
      a.expira,
      existencias ?? -1,
      maxActivos,
      JSON.stringify(a),
      RETENCION_S,
      clave ? "1" : "0",
    ])) as string[];
    switch (r[0]) {
      case "ok":
        return { ok: true, apartado: a, repetido: false };
      case "sin_existencias":
        return { ok: false, motivo: "sin_existencias", disponibles: Number(r[1]) };
      case "limite":
        return { ok: false, motivo: "limite" };
      case "repetido": {
        const previo = await this.obtener(a.negocio, r[1]!);
        return previo && mismoPedido(previo, a)
          ? { ok: true, apartado: previo, repetido: true }
          : { ok: false, motivo: "clave_en_uso" };
      }
      default:
        throw new Error("Respuesta inesperada de Redis al apartar");
    }
  }

  async obtener(negocio: string, folio: string) {
    const json = (await this.cmd(["GET", this.k(negocio, "apartado", folio)])) as string | null;
    return json ? (JSON.parse(json) as Apartado) : null;
  }

  async cerrar(negocio: string, folio: string, estado: "entregado" | "cancelado") {
    const llave = this.k(negocio, "apartado", folio);
    const json = (await this.cmd(["GET", llave])) as string | null;
    if (!json) return null;
    const a = JSON.parse(json) as Apartado;
    if (a.estado !== "activo" || a.expira <= Date.now()) return null;
    const nuevo: Apartado = { ...a, estado };
    const cambio = await this.cmd([
      "EVAL",
      CERRAR,
      3,
      llave,
      this.k(negocio, "sku", a.sku),
      this.k(negocio, "activos"),
      json,
      JSON.stringify(nuevo),
      folio,
    ]);
    return Number(cambio) === 1 ? nuevo : null;
  }

  async apartadas(negocio: string, skus: string[]) {
    const total = new Map(skus.map((s) => [s, 0]));
    if (!skus.length) return total;
    // Dos llamadas sin importar cuántos SKU se pidan; los activos están acotados por maxActivos.
    const folios = (await this.cmd(["ZRANGEBYSCORE", this.k(negocio, "activos"), `(${Date.now()}`, "+inf"])) as string[];
    for (const a of await this.varios(negocio, folios)) {
      const n = total.get(a.sku);
      if (n !== undefined) total.set(a.sku, n + a.cantidad);
    }
    return total;
  }

  async listar(negocio: string, limite: number) {
    const folios = (await this.cmd(["ZREVRANGE", this.k(negocio, "historial"), 0, limite - 1])) as string[];
    return this.varios(negocio, folios);
  }

  private async varios(negocio: string, folios: string[]): Promise<Apartado[]> {
    if (!folios.length) return [];
    const jsons = (await this.cmd(["MGET", ...folios.map((f) => this.k(negocio, "apartado", f))])) as (string | null)[];
    return jsons.filter((j): j is string => j !== null).map((j) => JSON.parse(j) as Apartado);
  }
}

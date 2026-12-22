import { AlmacenMemoria } from "./memoria";
import { AlmacenRedis, comandoUpstash } from "./redis";
import type { Almacen } from "./tipos";

export function crearAlmacen(env: Record<string, string | undefined> = process.env): Almacen {
  // Vercel crea unas u otras según cómo se conecte Upstash.
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new AlmacenRedis(comandoUpstash(url, token)) : new AlmacenMemoria();
}

// En desarrollo Next recarga los módulos; globalThis evita perder los apartados.
const g = globalThis as typeof globalThis & { __almacen?: Almacen };
export const almacen = (): Almacen => (g.__almacen ??= crearAlmacen());

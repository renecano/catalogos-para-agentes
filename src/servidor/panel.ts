import { createHash, timingSafeEqual } from "node:crypto";
import type { Negocio } from "../nucleo/tipos";

export const variableClave = (slug: string) => `CLAVE_PANEL_${slug.toUpperCase().replace(/-/g, "_")}`;

const huella = (t: string) => createHash("sha256").update(t).digest();

export type Acceso = "dueno" | "demo" | "sin_configurar" | "negado";

export function acceso(n: Negocio, autorizacion: string | null, env: Record<string, string | undefined> = process.env): Acceso {
  const clave = env[variableClave(n.slug)];
  if (clave) {
    const dada = autorizacion?.replace(/^Bearer\s+/i, "") ?? "";
    return timingSafeEqual(huella(dada), huella(clave)) ? "dueno" : "negado";
  }
  // Un negocio inventado no tiene dueño: su panel es parte de la demo, sin datos personales.
  return n.ficticio ? "demo" : "sin_configurar";
}

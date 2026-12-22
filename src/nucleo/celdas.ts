import type { Disponibilidad } from "./tipos";
import { normalizar } from "./texto";

/**
 * Lee un número escrito a mano. En México la coma separa miles, pero también
 * aparecen decimales con coma: "12,50" es 12.5 y "1,250" es 1250.
 */
export function leerNumero(texto: string): number | null {
  const t = texto.replace(/\s/g, "");
  if (!/^-?\d[\d.,]*$/.test(t)) return null;
  const punto = t.lastIndexOf(".");
  const coma = t.lastIndexOf(",");
  let limpio: string;
  if (punto >= 0 && coma >= 0) {
    // El último separador es el decimal; el otro separa miles.
    limpio = punto > coma ? t.replace(/,/g, "") : t.replace(/\./g, "").replace(",", ".");
  } else if (coma >= 0) {
    limpio = /^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
  } else {
    limpio = /^-?\d{1,3}(\.\d{3}){2,}$/.test(t) ? t.replace(/\./g, "") : t;
  }
  return /^-?\d+(\.\d*)?$/.test(limpio) ? Number(limpio) : null;
}

export type Precio = { centavos: number; moneda?: string } | { problema: string } | null;

export function leerPrecio(celda: unknown): Precio {
  if (celda === null || celda === undefined || celda === "") return null;
  let numero: number | null;
  let moneda: string | undefined;
  if (typeof celda === "number") {
    numero = celda;
  } else {
    let texto = String(celda).trim();
    if (!texto) return null;
    const codigo = texto.match(/(?<![A-Za-z])(MXN|USD|EUR|COP|ARS|CLP|PEN|GTQ|M\.N\.)(?![A-Za-z])/i);
    if (codigo) moneda = codigo[1]!.toUpperCase() === "M.N." ? "MXN" : codigo[1]!.toUpperCase();
    else if (/MX\$/i.test(texto)) moneda = "MXN";
    if (codigo) texto = texto.replace(codigo[0], " ");
    texto = texto.replace(/MX\$|US\$|\$|€|pesos/gi, " ").trim();
    numero = leerNumero(texto);
    if (numero === null) return { problema: `no se pudo leer el precio "${String(celda).slice(0, 40)}"` };
  }
  if (!Number.isFinite(numero)) return { problema: "el precio no es un número" };
  if (numero < 0) return { problema: "el precio es negativo" };
  // Un cero casi siempre es una celda sin llenar; anunciarlo como gratis sería peor.
  if (numero === 0) return { problema: "el precio está en cero" };
  return { centavos: Math.round(numero * 100), moneda };
}

const TEXTOS: Record<string, Disponibilidad> = {};
for (const [estado, textos] of Object.entries({
  disponible: "in stock|available|disponible|disponibles|si|hay|si hay|en existencia|en stock|con existencias|x|true|verdadero|yes",
  agotado: "out of stock|discontinued|agotado|agotada|agotados|no|no hay|sin existencias|sin stock|no disponible|descontinuado|false|falso",
  sobre_pedido: "preorder|available for order|sobre pedido|bajo pedido|por encargo|preventa|a pedido|por pedido",
}) as [Disponibilidad, string][]) {
  for (const t of textos.split("|")) TEXTOS[t] = estado;
}

export type Existencias =
  | { existencias: number | null; disponibilidad: Disponibilidad; problema?: string }
  | null;

export function leerExistencias(celda: unknown): Existencias {
  if (celda === null || celda === undefined || celda === "") return null;
  if (typeof celda === "boolean") {
    return { existencias: null, disponibilidad: celda ? "disponible" : "agotado" };
  }
  const texto = String(celda).trim();
  if (!texto) return null;
  const numero =
    typeof celda === "number" ? celda : leerNumero(texto.replace(/\s*(pzas?|piezas?|pz|unidades|uds?)\.?$/i, ""));
  if (numero !== null) {
    const piezas = Math.max(0, Math.floor(numero));
    return {
      existencias: piezas,
      disponibilidad: piezas > 0 ? "disponible" : "agotado",
      problema:
        numero < 0
          ? "existencias negativas, se toman como 0"
          : piezas !== numero
            ? `existencias con decimales (${numero}), se redondean a ${piezas}`
            : undefined,
    };
  }
  const estado = TEXTOS[normalizar(texto)];
  if (estado) return { existencias: null, disponibilidad: estado };
  return {
    existencias: null,
    disponibilidad: "por_confirmar",
    problema: `no se entendió la disponibilidad "${texto.slice(0, 40)}"`,
  };
}

export function leerEnlace(celda: unknown): string | undefined {
  if (typeof celda !== "string" || !celda.trim()) return undefined;
  try {
    const url = new URL(celda.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

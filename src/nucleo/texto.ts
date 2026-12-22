/** minúsculas, sin acentos, y todo lo que no sea letra o número como un espacio */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function aSlug(texto: string): string {
  return normalizar(texto).replace(/ /g, "-");
}

/** Quita caracteres de control y espacios repetidos, y recorta. */
export function limpiar(valor: unknown, max: number): string | undefined {
  if (valor === null || valor === undefined) return undefined;
  const texto = String(valor)
    .replace(/[\p{Cc}\p{Cf}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!texto) return undefined;
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
}

export function dinero(centavos: number, moneda: string): string {
  const n = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `$${n.format(centavos / 100)} ${moneda}`;
}

import { precioVigente } from "./catalogo";
import { normalizar } from "./texto";
import type { Producto } from "./tipos";

const VACIAS = new Set("de la el los las un una unos unas para por con sin y o en del al que tienes tienen hay".split(" "));

/**
 * Quita plural y género de forma aproximada: alcanza para que "conchas"
 * encuentre "concha" y "playera negra", una playera de color "Negro".
 */
export function raiz(palabra: string): string {
  let r = palabra;
  if (r.length > 4 && /[lnrdjsz]es$/.test(r)) r = r.slice(0, -2);
  else if (r.length > 3 && /[a-z]s$/.test(r)) r = r.slice(0, -1);
  return r.length > 3 && /[ao]$/.test(r) ? r.slice(0, -1) : r;
}

const palabras = (t?: string) => (t ? normalizar(t).split(" ").filter(Boolean).map(raiz) : []);

/** ¿Difieren en una sola letra (de más, de menos o cambiada)? */
function casiIguales(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y;
}

export interface Filtros {
  texto?: string;
  categoria?: string;
  precioMaximo?: number;
  soloDisponibles?: boolean;
}

export interface Resultado {
  productos: Producto[];
  /** false cuando nada coincidió con todas las palabras y se muestran parecidos. */
  exacta: boolean;
}

export function buscar(
  productos: Producto[],
  f: Filtros,
  disponible: (p: Producto) => boolean,
  ahora = Date.now(),
): Resultado {
  const categoria = f.categoria ? normalizar(f.categoria) : undefined;
  const candidatos = productos.filter((p) => {
    if (categoria && !normalizar(p.categoria ?? "").includes(categoria)) return false;
    if (f.precioMaximo !== undefined) {
      const { centavos } = precioVigente(p, ahora);
      if (centavos === null || centavos > Math.round(f.precioMaximo * 100)) return false;
    }
    return !f.soloDisponibles || disponible(p);
  });

  const todas = f.texto ? normalizar(f.texto).split(" ").filter(Boolean) : [];
  const utiles = todas.filter((t) => !VACIAS.has(t));
  const terminos = (utiles.length ? utiles : todas).map(raiz);
  if (!terminos.length) return { productos: candidatos, exacta: true };

  const codigo = normalizar(f.texto!);
  const porCodigo = candidatos.filter((p) => normalizar(p.sku) === codigo);
  if (porCodigo.length) return { productos: porCodigo, exacta: true };

  const puntuados = candidatos.map((p) => {
    const campos: [number, string[]][] = [
      [4, palabras(p.sku)],
      [5, palabras(p.nombre)],
      [3, [...palabras(p.categoria), ...palabras(p.marca)]],
      [3, [...palabras(p.color), ...palabras(p.talla)]],
      [1, palabras(p.descripcion)],
    ];
    let puntos = 0;
    let completos = 0;
    let aproximados = 0;
    for (const t of terminos) {
      let mejor = 0;
      let parecido = 0;
      for (const [peso, lista] of campos) {
        for (const w of lista) {
          if (w === t) mejor = Math.max(mejor, peso);
          else if ((t.length >= 4 && w.startsWith(t)) || (w.length >= 4 && t.startsWith(w))) mejor = Math.max(mejor, peso * 0.6);
          else if (t.length >= 5 && casiIguales(t, w)) parecido = Math.max(parecido, peso * 0.3);
        }
      }
      if (mejor) completos++;
      else if (parecido) aproximados++;
      puntos += mejor || parecido;
    }
    return { p, puntos, completos, aciertos: completos + aproximados };
  });

  const exactos = puntuados.filter((x) => x.completos === terminos.length);
  const elegidos = exactos.length ? exactos : puntuados.filter((x) => x.aciertos > 0);
  elegidos.sort((a, b) => b.aciertos - a.aciertos || b.puntos - a.puntos || a.p.nombre.localeCompare(b.p.nombre, "es"));
  return { productos: elegidos.map((x) => x.p), exacta: exactos.length > 0 };
}

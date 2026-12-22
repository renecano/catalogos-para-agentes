import Papa from "papaparse";
import { leerEnlace, leerExistencias, leerPrecio } from "./celdas";
import { aSlug, limpiar, normalizar } from "./texto";
import type { Aviso, Catalogo, Oferta, Producto } from "./tipos";

/**
 * Encabezados que se reconocen, en orden de preferencia. Incluye los del
 * catálogo de Meta, que es el que usa WhatsApp Business.
 * "costo" se queda fuera a propósito: es lo que paga el negocio, no el cliente.
 */
const ALIAS = {
  sku: "sku|id|codigo|clave|codigo de producto|codigo producto|retailer id|content id|folio|codigo de barras",
  nombre: "title|nombre|producto|articulo|nombre del producto|nombre de producto|name|titulo",
  descripcion: "description|descripcion|detalle|detalles|descripcion del producto",
  precio: "price|precio|precio de venta|precio venta|precio publico|precio al publico|precio unitario|precio mxn|p venta",
  oferta: "sale price|precio de oferta|precio oferta|oferta|precio con descuento|promocion|precio promocion",
  vigencia: "sale price effective date|vigencia de oferta|vigencia oferta",
  existencias:
    "existencias|existencia|stock|inventario|quantity to sell on facebook|inventory|cantidad|piezas|disponibles|cantidad disponible",
  disponibilidad: "availability|disponibilidad|disponible|hay",
  categoria:
    "categoria|product type|category|departamento|linea|tipo|fb product category|google product category",
  marca: "brand|marca",
  color: "color",
  talla: "size|talla|tamano|medida|presentacion",
  unidad: "unidad|unidad de venta|se vende por|venta por",
  grupo: "item group id|grupo|modelo",
  enlace: "link|url|enlace|liga",
  imagen: "image link|imagen|foto|image url|url imagen",
  estado: "status|visibility|estado|visible|publicado|activo",
  moneda: "currency|moneda",
} as const;
type Campo = keyof typeof ALIAS;
const CAMPOS = Object.entries(ALIAS).map(([c, a]) => [c as Campo, a.split("|")] as const);

const OCULTOS = new Set(["archived", "hidden", "staging", "archivado", "oculto", "no", "false", "falso", "inactivo", "borrador"]);
const MAX_PRODUCTOS = 20_000;

function mapearEncabezado(fila: unknown[]): Map<Campo, number> {
  const titulos = fila.map((c) => (typeof c === "string" ? normalizar(c) : ""));
  const mapa = new Map<Campo, number>();
  for (const [campo, alias] of CAMPOS) {
    for (const a of alias) {
      const i = titulos.indexOf(a);
      if (i >= 0) {
        mapa.set(campo, i);
        break;
      }
    }
  }
  return mapa;
}

function leerVigencia(celda: unknown): Pick<Oferta, "desde" | "hasta"> | null {
  const texto = limpiar(celda, 100);
  if (!texto) return {};
  const partes = texto.split("/").map((p) => new Date(p.trim()));
  if (partes.length !== 2 || partes.some((d) => Number.isNaN(d.getTime()))) return null;
  return { desde: partes[0]!.toISOString(), hasta: partes[1]!.toISOString() };
}

export function leerCsv(texto: string): unknown[][] {
  // Papa detecta el separador: Excel en español suele guardar con punto y coma.
  return Papa.parse<string[]>(texto.replace(/^\uFEFF/, ""), { skipEmptyLines: false }).data;
}

/** Excel en Windows guarda CSV en Windows-1252; sin esto, "Piñata" sale rota. */
export function decodificar(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function construirCatalogo(filas: unknown[][], monedaBase = "MXN"): Catalogo {
  const avisos: Aviso[] = [];
  let inicio = -1;
  let mapa = new Map<Campo, number>();
  // La plantilla de Meta y muchas hojas traen títulos o notas antes del encabezado.
  for (let i = 0; i < Math.min(filas.length, 15); i++) {
    const m = mapearEncabezado(filas[i] ?? []);
    if (m.has("nombre") && m.size >= 2 && m.size > mapa.size) {
      inicio = i;
      mapa = m;
    }
  }
  if (inicio < 0) {
    return {
      productos: [],
      columnas: {},
      ignoradas: [],
      avisos: [
        {
          nivel: "error",
          mensaje:
            'No se encontró la fila de encabezados. Hace falta una columna "nombre" (o "title") y al menos otra, como "precio" o "existencias".',
        },
      ],
    };
  }

  const encabezado = filas[inicio]!;
  const usadas = new Set(mapa.values());
  const columnas = Object.fromEntries([...mapa].map(([c, i]) => [c, String(encabezado[i])]));
  const ignoradas = encabezado
    .map((c, i) => (usadas.has(i) ? undefined : limpiar(c, 60)))
    .filter((c): c is string => c !== undefined);
  if (!mapa.has("precio")) avisos.push({ nivel: "aviso", mensaje: "No hay columna de precio: los agentes dirán que hay que preguntarlo." });
  if (!mapa.has("existencias") && !mapa.has("disponibilidad")) {
    avisos.push({ nivel: "aviso", mensaje: "No hay columna de existencias ni de disponibilidad: todo queda como por confirmar." });
  }

  const productos: Producto[] = [];
  const vistos = new Set<string>();
  for (let i = inicio + 1; i < filas.length; i++) {
    const celdas = filas[i] ?? [];
    if (celdas.every((c) => c === null || c === undefined || String(c).trim() === "")) continue;
    const fila = i + 1;
    const dato = (campo: Campo) => {
      const col = mapa.get(campo);
      return col === undefined ? undefined : celdas[col];
    };
    const avisar = (mensaje: string, nivel: Aviso["nivel"] = "aviso") => avisos.push({ nivel, fila, mensaje });

    if (productos.length >= MAX_PRODUCTOS) {
      avisos.push({ nivel: "error", fila, mensaje: `El catálogo pasa de ${MAX_PRODUCTOS} productos; el resto no se cargó.` });
      break;
    }
    const nombre = limpiar(dato("nombre"), 200);
    if (!nombre) {
      avisar("fila sin nombre de producto, no se cargó", "error");
      continue;
    }
    const estado = limpiar(dato("estado"), 30);
    if (dato("estado") === false || (estado && OCULTOS.has(normalizar(estado)))) continue;

    const color = limpiar(dato("color"), 80);
    const talla = limpiar(dato("talla"), 80);
    let sku = limpiar(dato("sku"), 100);
    if (!sku) {
      const base = aSlug([nombre, color, talla].filter(Boolean).join(" ")).slice(0, 80) || `fila-${fila}`;
      sku = base;
      for (let n = 2; vistos.has(sku.toLowerCase()); n++) sku = `${base}-${n}`;
      if (mapa.has("sku")) avisar(`"${nombre}" no tiene código; se le puso "${sku}"`);
    } else if (vistos.has(sku.toLowerCase())) {
      avisar(`el código "${sku}" está repetido, solo se cargó el primero`, "error");
      continue;
    }
    vistos.add(sku.toLowerCase());

    const monedaCelda = limpiar(dato("moneda"), 3)?.toUpperCase();
    let moneda = monedaCelda && /^[A-Z]{3}$/.test(monedaCelda) ? monedaCelda : monedaBase;
    let centavos: number | null = null;
    const precio = leerPrecio(dato("precio"));
    if (precio && "problema" in precio) avisar(`"${nombre}": ${precio.problema}; queda como "a consultar"`);
    else if (precio) {
      centavos = precio.centavos;
      moneda = precio.moneda ?? moneda;
    } else if (mapa.has("precio")) avisar(`"${nombre}" no tiene precio; queda como "a consultar"`);

    let oferta: Oferta | undefined;
    const rebaja = leerPrecio(dato("oferta"));
    if (rebaja && "problema" in rebaja) avisar(`"${nombre}": en la oferta, ${rebaja.problema}; se ignora`);
    else if (rebaja) {
      const vigencia = leerVigencia(dato("vigencia"));
      if (centavos === null || rebaja.centavos >= centavos) avisar(`"${nombre}": la oferta no es menor que el precio; se ignora`);
      else if (!vigencia) avisar(`"${nombre}": no se entendió la vigencia de la oferta; se ignora la oferta`);
      else oferta = { centavos: rebaja.centavos, ...vigencia };
    }

    const cantidad = leerExistencias(dato("existencias"));
    const situacion = leerExistencias(dato("disponibilidad"));
    for (const x of [cantidad, situacion]) if (x?.problema) avisar(`"${nombre}": ${x.problema}`);
    let existencias = cantidad?.existencias ?? situacion?.existencias ?? null;
    let disponibilidad = situacion?.disponibilidad ?? cantidad?.disponibilidad ?? "por_confirmar";
    // Si las dos columnas se contradicen gana la que promete menos.
    if (disponibilidad === "agotado") existencias = 0;
    else if (existencias === 0 && disponibilidad !== "sobre_pedido") disponibilidad = "agotado";
    if (disponibilidad === "sobre_pedido") existencias = null;

    productos.push({
      sku,
      nombre,
      descripcion: limpiar(dato("descripcion"), 1000),
      centavos,
      moneda,
      oferta,
      disponibilidad,
      existencias,
      categoria: limpiar(dato("categoria"), 120),
      marca: limpiar(dato("marca"), 100),
      color,
      talla,
      unidad: limpiar(dato("unidad"), 40),
      grupo: limpiar(dato("grupo"), 100),
      enlace: leerEnlace(dato("enlace")),
      imagen: leerEnlace(dato("imagen")),
    });
  }
  if (productos.length === 0) avisos.push({ nivel: "error", mensaje: "No quedó ningún producto para publicar." });
  return { productos, avisos, columnas, ignoradas };
}

export function precioVigente(p: Producto, ahora = Date.now()): { centavos: number | null; enOferta: boolean } {
  const o = p.oferta;
  const vigente =
    o && (!o.desde || Date.parse(o.desde) <= ahora) && (!o.hasta || ahora <= Date.parse(o.hasta));
  return vigente ? { centavos: o.centavos, enOferta: true } : { centavos: p.centavos, enOferta: false };
}

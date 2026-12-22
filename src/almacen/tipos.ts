export type EstadoApartado = "activo" | "entregado" | "cancelado";

export interface Apartado {
  folio: string;
  negocio: string;
  sku: string;
  producto: string;
  cantidad: number;
  /** Precio por unidad al momento de apartar. null = a consultar. */
  centavos: number | null;
  moneda: string;
  cliente: string;
  contacto?: string;
  nota?: string;
  estado: EstadoApartado;
  /** true si el negocio no publica cuántas piezas tiene y debe confirmar. */
  porConfirmar: boolean;
  creado: number;
  expira: number;
}

export interface Solicitud {
  apartado: Apartado;
  /** null = el negocio no publica cuántas piezas tiene; no se puede limitar por existencias. */
  existencias: number | null;
  maxActivos: number;
  /** Repetir la misma clave devuelve el mismo apartado en vez de crear otro. */
  clave?: string;
}

export type ResultadoApartar =
  | { ok: true; apartado: Apartado; repetido: boolean }
  | { ok: false; motivo: "sin_existencias"; disponibles: number }
  | { ok: false; motivo: "limite" }
  | { ok: false; motivo: "clave_en_uso" };

export interface Almacen {
  /** false = se pierde al reiniciar y no se comparte entre instancias. */
  readonly persistente: boolean;
  apartar(s: Solicitud): Promise<ResultadoApartar>;
  obtener(negocio: string, folio: string): Promise<Apartado | null>;
  /** Solo cambia apartados activos y sin vencer; si no, devuelve null. */
  cerrar(negocio: string, folio: string, estado: "entregado" | "cancelado"): Promise<Apartado | null>;
  /** Piezas apartadas ahora mismo, por SKU. */
  apartadas(negocio: string, skus: string[]): Promise<Map<string, number>>;
  /** Los más recientes primero. */
  listar(negocio: string, limite: number): Promise<Apartado[]>;
}

export const vigente = (a: Apartado, ahora = Date.now()) => a.estado === "activo" && a.expira > ahora;

/** ¿Es el mismo pedido? Evita que dos agentes con la misma clave vean el apartado del otro. */
export const mismoPedido = (a: Apartado, b: Apartado) =>
  a.sku === b.sku && a.cantidad === b.cantidad && a.cliente === b.cliente && a.contacto === b.contacto;

import { z } from "zod";

export type Disponibilidad = "disponible" | "agotado" | "sobre_pedido" | "por_confirmar";

export interface Oferta {
  centavos: number;
  /** Fechas ISO. Sin fechas, la oferta siempre está vigente. */
  desde?: string;
  hasta?: string;
}

export interface Producto {
  sku: string;
  nombre: string;
  descripcion?: string;
  /** null = el negocio no publicó un precio que se pueda leer; hay que preguntarlo. */
  centavos: number | null;
  moneda: string;
  oferta?: Oferta;
  disponibilidad: Disponibilidad;
  /** null = hay o no hay, pero no se sabe cuántas piezas. */
  existencias: number | null;
  categoria?: string;
  marca?: string;
  color?: string;
  talla?: string;
  unidad?: string;
  /** Agrupa variantes del mismo producto (item_group_id de Meta). */
  grupo?: string;
  enlace?: string;
  imagen?: string;
}

export interface Aviso {
  nivel: "error" | "aviso";
  /** Fila como la ve quien abre la hoja: la primera es la 1. */
  fila?: number;
  mensaje: string;
}

export interface Catalogo {
  productos: Producto[];
  avisos: Aviso[];
  /** campo interno -> encabezado original */
  columnas: Record<string, string>;
  /** Encabezados que no se reconocieron y por eso nunca se publican. */
  ignoradas: string[];
}

export const esquemaNegocio = z.strictObject({
  nombre: z.string().min(1).max(120),
  descripcion: z.string().max(600).optional(),
  /** Marca los negocios inventados. Todas las respuestas lo dicen. */
  ficticio: z.boolean().default(false),
  direccion: z.string().max(300).optional(),
  horario: z.string().max(300).optional(),
  /** Con lada de país y solo dígitos, como lo pide wa.me. Ej. 52 + 10 dígitos. */
  whatsapp: z.string().regex(/^\d{10,15}$/, "solo dígitos, con lada de país").optional(),
  moneda: z.string().regex(/^[A-Z]{3}$/).default("MXN"),
  formasDePago: z.array(z.string().max(60)).default([]),
  entrega: z.string().max(300).optional(),
  apartados: z
    .strictObject({
      activo: z.boolean().default(true),
      minutos: z.number().int().min(5).max(7 * 24 * 60).default(120),
      maxUnidades: z.number().int().min(1).max(1000).default(10),
      maxActivos: z.number().int().min(1).max(5000).default(200),
      nota: z.string().max(300).optional(),
    })
    .default({ activo: true, minutos: 120, maxUnidades: 10, maxActivos: 200 }),
  catalogo: z.union([
    z.strictObject({ archivo: z.string().regex(/^[\w.-]+\.(csv|xlsx)$/i) }),
    z.strictObject({ url: z.url({ protocol: /^https$/ }) }),
  ]),
});

export type ConfigNegocio = z.infer<typeof esquemaNegocio>;
export type Negocio = ConfigNegocio & { slug: string };

export interface Pregunta {
  pregunta: string;
  herramienta: string;
  args: Record<string, unknown>;
}

const apartar = (pregunta: string, sku: string, cantidad: number): Pregunta => ({
  pregunta,
  herramienta: "apartar_producto",
  args: { sku, cantidad, nombre_cliente: "Visitante de la demo" },
});

/** Preguntas de muestra. El último paso siempre es un apartado de verdad en el servidor. */
export const PREGUNTAS: Record<string, Pregunta[]> = {
  "panaderia-la-espiga": [
    { pregunta: "¿Qué pan dulce tienen por menos de $16?", herramienta: "buscar_productos", args: { categoria: "pan dulce", precio_maximo: 16, solo_disponibles: true } },
    { pregunta: "¿A qué hora cierran el domingo?", herramienta: "info_negocio", args: {} },
    apartar("Apárteme 6 conchas de vainilla", "PAN-01", 6),
  ],
  "ferreteria-el-tornillo": [
    { pregunta: "¿Tienen taladros y cuántos quedan?", herramienta: "buscar_productos", args: { texto: "taladros" } },
    { pregunta: "¿Cuánto sale la cubeta de 19 litros de pintura blanca?", herramienta: "ver_productos", args: { skus: ["PIN-BL-19"] } },
    apartar("Aparta 3 taladros a mi nombre", "TAL-12", 3),
  ],
  "ropa-hilo-imaginario": [
    { pregunta: "¿Hay playera negra en M?", herramienta: "buscar_productos", args: { texto: "playera negra M", solo_disponibles: true } },
    { pregunta: "¿En qué otras tallas viene el pantalón 32?", herramienta: "ver_productos", args: { skus: ["PANTALON-AZU-32"] } },
    apartar("Apártame una sudadera gris M", "SUDADERA-GRI-M", 1),
  ],
};

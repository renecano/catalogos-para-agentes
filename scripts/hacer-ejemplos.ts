/** Genera los catálogos de ejemplo que no conviene escribir a mano. */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";
import writeExcelFile from "write-excel-file/node";
import { CARPETA } from "./negocios-disco";

const ferreteria: (string | number | null)[][] = [
  ["Lista de precios de mostrador (negocio ficticio)"],
  [],
  ["Clave", "Artículo", "Marca", "Medida", "Precio público", "Stock", "Departamento", "Se vende por", "Proveedor"],
  ["TOR-316-1", "Tornillo para madera cabeza plana", "Fijafirme", '3/16" x 1"', 1.5, 800, "Tornillería", "pieza", "Interno"],
  ["TOR-316-2", "Tornillo para madera cabeza plana", "Fijafirme", '3/16" x 2"', 2.25, 640, "Tornillería", "pieza", "Interno"],
  ["TAQ-14", "Taquete de plástico", "Fijafirme", '1/4"', 0.8, 1200, "Tornillería", "pieza", "Interno"],
  ["MAR-16", "Martillo de uña", "Golpex", "16 oz", 189, 9, "Herramienta", "pieza", "Interno"],
  ["DES-6", "Juego de desarmadores", "Golpex", "6 piezas", 245, 5, "Herramienta", "juego", "Interno"],
  ["TAL-12", "Taladro percutor", "Voltimax", '1/2", 650 W', 1249, 2, "Herramienta", "pieza", "Interno"],
  ["BRO-CON", "Juego de brocas para concreto", "Golpex", "5 piezas", 135, 11, "Herramienta", "juego", "Interno"],
  ["CIN-TEF", "Cinta teflón", "Aguaseal", '1/2" x 7 m', 12, 75, "Plomería", "rollo", "Interno"],
  ["LLA-LAV", "Llave para lavabo", "Aguaseal", "Sencilla", 318, 4, "Plomería", "pieza", "Interno"],
  ["TUB-PVC", "Tubo de PVC hidráulico", "Aguaseal", '1/2" x 6 m', 96, 22, "Plomería", "tramo", "Interno"],
  ["FOC-9", "Foco LED luz cálida", "Voltimax", "9 W", 39, 60, "Electricidad", "pieza", "Interno"],
  ["CAB-12", "Cable THW calibre 12", "Voltimax", "Por metro", 17.5, 300, "Electricidad", "metro", "Interno"],
  ["APA-SEN", "Apagador sencillo", "Voltimax", null, 28, 0, "Electricidad", "pieza", "Interno"],
  ["PIN-BL-4", "Pintura vinílica blanca", "Colorín", "4 L", 389, 7, "Pintura", "cubeta", "Interno"],
  ["PIN-BL-19", "Pintura vinílica blanca", "Colorín", "19 L", 1590, 3, "Pintura", "cubeta", "Interno"],
  ["BRO-3", "Brocha de cerda", "Colorín", '3"', 54, 18, "Pintura", "pieza", "Interno"],
];

const prendas = [
  { grupo: "PLAYERA", nombre: "Playera de algodón", desc: "Cuello redondo, corte recto", precio: 219, oferta: 179, cat: "Playeras", colores: ["Negro", "Blanco"], tallas: ["CH", "M", "G"] },
  { grupo: "SUDADERA", nombre: "Sudadera con capucha", desc: "Algodón afelpado con bolsa al frente", precio: 549, cat: "Sudaderas", colores: ["Gris", "Vino"], tallas: ["M", "G"] },
  { grupo: "PANTALON", nombre: "Pantalón de mezclilla", desc: "Corte recto, tiro medio", precio: 629, cat: "Pantalones", colores: ["Azul"], tallas: ["28", "30", "32", "34"] },
  { grupo: "CALCETIN", nombre: "Calcetines lisos, 3 pares", desc: "Algodón con elastano", precio: 99, cat: "Accesorios", colores: ["Negro"], tallas: ["Unitalla"] },
];
const cantidades = [6, 9, 3, 0, 4, 7, 5, 2, 1, 8, 3, 0, 6, 4, 25];
let n = 0;
const ropa = prendas.flatMap((p) =>
  p.colores.flatMap((color) =>
    p.tallas.map((size) => {
      const piezas = cantidades[n++ % cantidades.length]!;
      return {
        id: `${p.grupo}-${color.slice(0, 3).toUpperCase()}-${size.toUpperCase().slice(0, 3)}`,
        title: p.nombre,
        description: p.desc,
        availability: piezas ? "in stock" : "out of stock",
        condition: "new",
        price: `${p.precio.toFixed(2)} MXN`,
        sale_price: p.oferta ? `${p.oferta.toFixed(2)} MXN` : "",
        brand: "Hilo Imaginario",
        item_group_id: p.grupo,
        color,
        size,
        product_type: p.cat,
        quantity_to_sell_on_facebook: piezas,
        status: "active",
      };
    }),
  ),
);

await writeExcelFile(ferreteria).toFile(path.join(CARPETA, "ferreteria-el-tornillo/catalogo.xlsx"));
await writeFile(path.join(CARPETA, "ropa-hilo-imaginario/catalogo.csv"), `${Papa.unparse(ropa)}\n`);

"use client";
import { useMemo, useState } from "react";
import { buscar } from "@/nucleo/buscar";
import { construirCatalogo, decodificar, leerCsv, precioVigente } from "@/nucleo/catalogo";
import { aSlug, dinero } from "@/nucleo/texto";
import type { Catalogo } from "@/nucleo/tipos";

const CAMPO: Record<string, string> = {
  sku: "Código", nombre: "Nombre", descripcion: "Descripción", precio: "Precio", oferta: "Oferta", vigencia: "Vigencia de la oferta",
  existencias: "Existencias", disponibilidad: "Disponibilidad", categoria: "Categoría", marca: "Marca", color: "Color", talla: "Talla o medida",
  unidad: "Unidad", grupo: "Grupo de variantes", enlace: "Liga", imagen: "Imagen", estado: "Visible", moneda: "Moneda",
};

function descargar(nombre: string, contenido: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Convertidor() {
  const [archivo, setArchivo] = useState("");
  const [c, setC] = useState<Catalogo | null>(null);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState("");
  const [nombre, setNombre] = useState("");

  async function leer(f: File | undefined) {
    if (!f) return;
    setError("");
    setC(null);
    setArchivo(f.name);
    try {
      if (f.size > 10_000_000) throw new Error("El archivo pesa más de 10 MB.");
      let filas: unknown[][];
      if (/\.xlsx$/i.test(f.name)) {
        const { readSheet } = await import("read-excel-file/browser");
        filas = (await readSheet(f)) as unknown[][];
      } else if (/\.csv$/i.test(f.name)) {
        filas = leerCsv(decodificar(new Uint8Array(await f.arrayBuffer())));
      } else {
        throw new Error("Usa un archivo .xlsx o .csv. Si tienes un .xls, ábrelo y guárdalo como .xlsx.");
      }
      setC(construirCatalogo(filas));
    } catch (e) {
      setError(`No se pudo leer ${f.name}. ${(e as Error).message}`);
    }
  }

  const r = useMemo(() => (c ? buscar(c.productos, { texto }, (p) => p.disponibilidad !== "agotado") : null), [c, texto]);
  const slug = aSlug(nombre).slice(0, 50).replace(/-$/, "") || "mi-negocio";
  const extension = archivo.split(".").pop()?.toLowerCase();

  return (
    <>
      <label className="soltar" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void leer(e.dataTransfer.files[0]); }}>
        <span>{archivo || "Elige tu archivo o arrástralo aquí"}</span>
        <input type="file" accept=".csv,.xlsx" onChange={(e) => void leer(e.target.files?.[0])} />
      </label>
      <p role="alert" className="rechazo">{error}</p>
      {c && r && (
        <>
          <div className="dos">
            <div>
              <h2>{c.productos.length} productos listos</h2>
              <ul className="columnas">
                {Object.entries(c.columnas).map(([campo, col]) => <li key={campo}><strong>{CAMPO[campo] ?? campo}</strong> sale de “{col}”</li>)}
              </ul>
              <p>{c.ignoradas.length ? <>No se publican: {c.ignoradas.join(", ")}.</> : "Se reconocieron todas las columnas."}</p>
            </div>
            <div>
              <h2>{c.avisos.length ? "Qué conviene corregir" : "Nada que corregir"}</h2>
              <ul className="columnas">
                {c.avisos.slice(0, 50).map((a, i) => (
                  <li key={i} className={a.nivel === "error" ? "rechazo" : undefined}>{a.fila && <strong>Fila {a.fila}: </strong>}{a.mensaje}</li>
                ))}
              </ul>
              {c.avisos.length > 50 && <p>Y {c.avisos.length - 50} más.</p>}
            </div>
          </div>
          {c.productos.length > 0 && (
            <>
              <h2>Busca como lo haría un agente</h2>
              <label className="campo">Producto
                <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={c.productos[0]!.nombre} />
              </label>
              {!r.exacta && <p>{r.productos.length ? "Nada coincide con toda la búsqueda. Lo más parecido:" : "No hay productos que coincidan."}</p>}
              <div className="tabla" tabIndex={0} role="region" aria-label="Resultados">
                <table>
                  <thead><tr><th>Código</th><th>Producto</th><th className="num">Precio</th><th className="num">Existencias</th></tr></thead>
                  <tbody>
                    {r.productos.slice(0, 15).map((p) => {
                      const { centavos } = precioVigente(p);
                      return (
                        <tr key={p.sku}>
                          <td><code>{p.sku}</code></td>
                          <td>{p.nombre} <span className="tenue">{[p.color, p.talla].filter(Boolean).join(", ")}</span></td>
                          <td className="num">{centavos === null ? "A consultar" : dinero(centavos, p.moneda)}</td>
                          <td className="num">{p.existencias ?? p.disponibilidad.replace("_", " ")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <h2>Publícalo</h2>
              <p>Todavía no se publica con un clic: se agrega a tu copia del proyecto y se despliega en Vercel.</p>
              <label className="campo">Nombre del negocio
                <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Mi negocio" />
              </label>
              <ol className="pasos">
                <li>
                  <button
                    type="button"
                    className="boton"
                    disabled={!nombre.trim()}
                    onClick={() => descargar("negocio.json", `${JSON.stringify({ nombre: nombre.trim(), direccion: "", horario: "", formasDePago: ["Efectivo"], catalogo: { archivo: `catalogo.${extension}` } }, null, 2)}\n`)}
                  >
                    Descargar negocio.json
                  </button>
                </li>
                <li>Guárdalo en <code>negocios/{slug}/</code> junto con tu hoja, renombrada a <code>catalogo.{extension}</code>.</li>
                <li>Completa dirección y horario, y sube el cambio. Tu servidor queda en <code>/n/{slug}/mcp</code>.</li>
              </ol>
            </>
          )}
        </>
      )}
    </>
  );
}

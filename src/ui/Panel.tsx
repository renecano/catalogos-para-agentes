"use client";
import { useCallback, useEffect, useState } from "react";
import { dinero } from "@/nucleo/texto";

interface Fila {
  folio: string; producto: string; sku: string; cantidad: number; centavos: number | null; moneda: string;
  cliente: string; contacto?: string; nota?: string; estado: string; porConfirmar: boolean; expira: number;
}
interface Datos { demo: boolean; persistente: boolean; apartados: Fila[] }

const hora = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

export function Panel({ slug }: { slug: string }) {
  const [clave, setClave] = useState("");
  const [datos, setDatos] = useState<Datos | null>(null);
  const [pideClave, setPideClave] = useState(false);
  const [mensaje, setMensaje] = useState("Cargando…");
  const url = `/api/n/${slug}/apartados`;

  const cargar = useCallback(async (k: string) => {
    try {
      const r = await fetch(url, { headers: k ? { authorization: `Bearer ${k}` } : {} });
      const c = await r.json();
      setPideClave(r.status === 401);
      if (!r.ok) {
        setDatos(null);
        setMensaje(r.status === 401 && !k ? "" : c.error);
        return;
      }
      setDatos(c);
      setMensaje("");
    } catch {
      setMensaje("No se pudo cargar. Revisa tu conexión y vuelve a intentar.");
    }
  }, [url]);

  useEffect(() => { void cargar(""); }, [cargar]);

  async function cerrar(folio: string, estado: "entregado" | "cancelado") {
    const r = await fetch(url, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${clave}` },
      body: JSON.stringify({ folio, estado }),
    }).catch(() => null);
    const error = r?.ok ? "" : ((await r?.json().catch(() => null))?.error ?? "No se pudo guardar el cambio.");
    await cargar(clave);
    setMensaje(error);
  }

  return (
    <>
      {pideClave && (
        <form className="clave" onSubmit={(e) => { e.preventDefault(); void cargar(clave); }}>
          <label htmlFor="clave">Clave del negocio</label>
          <input id="clave" type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required />
          <button className="boton" type="submit">Entrar</button>
        </form>
      )}
      <p role="status">{mensaje}</p>
      {datos && (
        <>
          {datos.demo && <p>Es la vista de demostración: solo lectura, sin nombres ni folios completos.</p>}
          {!datos.persistente && (
            <p className="sello">Este servidor guarda los apartados en memoria: pueden desaparecer o no verse en todas las visitas.</p>
          )}
          {!datos.demo && <p>Al marcar uno como entregado sus piezas dejan de estar apartadas, así que baja también las existencias en tu hoja.</p>}
          <p><button className="boton claro" type="button" onClick={() => void cargar(clave)}>Actualizar</button></p>
          {datos.apartados.length === 0 ? (
            <p>Todavía no hay apartados. Cuando un agente aparte algo, aparece aquí.</p>
          ) : (
            <div className="tabla" tabIndex={0} role="region" aria-label="Apartados">
              <table>
                <thead><tr><th>Folio</th><th>Producto</th><th className="num">Total</th><th>Cliente</th><th>Vence</th><th>Estado</th>{!datos.demo && <th>Acciones</th>}</tr></thead>
                <tbody>
                  {datos.apartados.map((a, i) => (
                    <tr key={`${a.folio}${i}`}>
                      <td><code>{a.folio}</code></td>
                      <td>{a.cantidad} x {a.producto}</td>
                      <td className="num">{a.centavos === null ? "A consultar" : dinero(a.centavos * a.cantidad, a.moneda)}</td>
                      <td>{a.cliente}{a.contacto && <><br />{a.contacto}</>}{a.nota && <><br /><span className="tenue">{a.nota}</span></>}</td>
                      <td>{hora.format(a.expira)}</td>
                      <td>{a.estado}{a.porConfirmar && a.estado === "activo" && ", por confirmar"}</td>
                      {!datos.demo && (
                        <td className="acciones">
                          {a.estado === "activo" && (
                            <>
                              <button type="button" onClick={() => void cerrar(a.folio, "entregado")}>Entregado</button>
                              <button type="button" onClick={() => void cerrar(a.folio, "cancelado")}>Cancelar</button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}

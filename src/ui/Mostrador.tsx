"use client";
import { useEffect, useRef, useState } from "react";
import { llamar, type ResultadoMcp } from "./mcp";
import type { Pregunta } from "./preguntas";

export interface Puesto {
  slug: string;
  nombre: string;
  preguntas: Pregunta[];
}

/** Hace preguntas a un servidor MCP y enseña la llamada y la respuesta tal cual. */
export function Mostrador({ puestos }: { puestos: Puesto[] }) {
  const [i, setI] = useState(0);
  const [actual, setActual] = useState<Pregunta | null>(null);
  const [r, setR] = useState<ResultadoMcp | null>(null);
  const turno = useRef(0);
  const puesto = puestos[i]!;

  async function preguntar(p: Pregunta, slug = puesto.slug) {
    const mio = ++turno.current;
    setActual(p);
    setR(null);
    let res: ResultadoMcp;
    try {
      res = await llamar(`/n/${slug}/mcp`, p.herramienta, p.args);
    } catch (e) {
      res = { texto: `No se pudo consultar: ${(e as Error).message}. Intenta de nuevo.`, error: true };
    }
    if (mio === turno.current) setR(res);
  }

  // La primera pregunta de cada negocio es de solo lectura: se puede hacer sin que nadie la pida.
  const primera = (n: number) => void preguntar(puestos[n]!.preguntas[0]!, puestos[n]!.slug);
  function cambiar(n: number) {
    setI(n);
    primera(n);
  }
  useEffect(() => primera(0), []);

  return (
    <section className="mostrador" aria-label="Prueba el servidor">
      {puestos.length > 1 && (
        <div className="puestos" role="group" aria-label="Negocio">
          {puestos.map((p, n) => (
            <button key={p.slug} type="button" aria-pressed={n === i} onClick={() => cambiar(n)}>{p.nombre}</button>
          ))}
        </div>
      )}
      <div className="preguntas">
        {puesto.preguntas.map((p) => (
          <button key={p.pregunta} type="button" aria-pressed={p === actual} onClick={() => preguntar(p)}>{p.pregunta}</button>
        ))}
      </div>
      <div className="recibo" aria-live="polite">
        {actual && (
          <>
            <p className="rotulo">El agente llama</p>
            <pre>{`${actual.herramienta}(${JSON.stringify(actual.args, null, 1).replace(/\n\s*/g, " ")})`}</pre>
            <p className="rotulo">El negocio contesta</p>
            {r ? <pre className={r.error ? "rechazo" : undefined}>{r.texto}</pre> : <p className="tenue">Consultando…</p>}
          </>
        )}
      </div>
      <p className="nota">
        Aquí no hay un modelo de IA: cada pregunta ya trae la llamada que haría un agente. La respuesta sí viene del servidor.
      </p>
    </section>
  );
}

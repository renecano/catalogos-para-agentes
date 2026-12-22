"use client";
import { useEffect, useState } from "react";

/** Muestra un texto que depende del dominio, con botón para copiarlo. */
export function Copiar({ ruta, antes = "" }: { ruta: string; antes?: string }) {
  const [origen, setOrigen] = useState("");
  const [estado, setEstado] = useState("Copiar");
  useEffect(() => setOrigen(window.location.origin), []);
  const texto = `${antes}${origen}${ruta}`;
  return (
    <div className="copiar">
      <code>{texto}</code>
      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(texto).then(
            () => setEstado("Copiado"),
            () => setEstado("Cópialo a mano"),
          )
        }
      >
        {estado}
      </button>
    </div>
  );
}

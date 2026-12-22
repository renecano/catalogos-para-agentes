import type { Metadata } from "next";
import { Convertidor } from "@/ui/Convertidor";

export const metadata: Metadata = { title: "Revisar mi hoja" };

export default function PaginaConvertir() {
  return (
    <section className="ancho">
      <h1>Revisa tu hoja antes de publicarla</h1>
      <p className="entrada">
        Elige un Excel (.xlsx) o un CSV, incluido el del catálogo de WhatsApp. Se lee aquí mismo, en tu navegador: el archivo no
        se sube a ningún lado.
      </p>
      <Convertidor />
    </section>
  );
}

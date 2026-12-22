import "@fontsource-variable/bricolage-grotesque/wght.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "./estilos.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: { default: "Catálogos para agentes", template: "%s | Catálogos para agentes" },
  description:
    "Convierte la lista de precios de un negocio en un servidor MCP: cualquier agente puede consultar precios, revisar existencias y apartar productos.",
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: "#ffffff", colorScheme: "light" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body>
        <a className="saltar" href="#contenido">Ir al contenido</a>
        <header className="barra ancho">
          <Link href="/" className="marca">Catálogos para agentes</Link>
          <nav><Link href="/convertir">Revisar mi hoja</Link></nav>
        </header>
        <main id="contenido">{children}</main>
        <footer className="ancho pie">Los tres negocios de esta página son inventados. Nadie va a entregar ni cobrar nada.</footer>
      </body>
    </html>
  );
}

import Link from "next/link";

export default function NoEncontrado() {
  return (
    <section className="ancho">
      <h1>Aquí no hay nada</h1>
      <p>Esa página o ese negocio no existe. <Link href="/">Volver al inicio</Link></p>
    </section>
  );
}

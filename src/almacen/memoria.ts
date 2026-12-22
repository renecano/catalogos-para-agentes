import { type Almacen, type Apartado, type ResultadoApartar, type Solicitud, mismoPedido, vigente } from "./tipos";

const MAX_GUARDADOS = 5000;

/** Para desarrollo, pruebas y la demo. No sirve para un negocio real: ver README. */
export class AlmacenMemoria implements Almacen {
  readonly persistente = false;
  private apartados = new Map<string, Apartado>();
  private claves = new Map<string, string>();

  async apartar({ apartado, existencias, maxActivos, clave }: Solicitud): Promise<ResultadoApartar> {
    // Sin await adentro: en un solo proceso, esto ya es atómico.
    const idClave = clave && `${apartado.negocio}/${clave}`;
    const previo = idClave ? this.apartados.get(this.claves.get(idClave) ?? "") : undefined;
    if (previo) {
      return mismoPedido(previo, apartado)
        ? { ok: true, apartado: { ...previo }, repetido: true }
        : { ok: false, motivo: "clave_en_uso" };
    }
    const activos = this.activos(apartado.negocio);
    if (activos.length >= maxActivos) return { ok: false, motivo: "limite" };
    if (existencias !== null) {
      const ocupadas = activos.filter((a) => a.sku === apartado.sku).reduce((n, a) => n + a.cantidad, 0);
      if (ocupadas + apartado.cantidad > existencias) {
        return { ok: false, motivo: "sin_existencias", disponibles: Math.max(0, existencias - ocupadas) };
      }
    }
    const id = `${apartado.negocio}/${apartado.folio}`;
    this.apartados.set(id, { ...apartado });
    if (idClave) this.claves.set(idClave, id);
    this.recortar();
    return { ok: true, apartado, repetido: false };
  }

  async obtener(negocio: string, folio: string) {
    const a = this.apartados.get(`${negocio}/${folio}`);
    return a ? { ...a } : null;
  }

  async cerrar(negocio: string, folio: string, estado: "entregado" | "cancelado") {
    const a = this.apartados.get(`${negocio}/${folio}`);
    if (!a || !vigente(a)) return null;
    a.estado = estado;
    return { ...a };
  }

  async apartadas(negocio: string, skus: string[]) {
    const total = new Map(skus.map((s) => [s, 0]));
    for (const a of this.activos(negocio)) {
      const n = total.get(a.sku);
      if (n !== undefined) total.set(a.sku, n + a.cantidad);
    }
    return total;
  }

  async listar(negocio: string, limite: number) {
    return [...this.apartados.values()]
      .filter((a) => a.negocio === negocio)
      .reverse()
      .slice(0, limite)
      .map((a) => ({ ...a }));
  }

  private activos(negocio: string) {
    const ahora = Date.now();
    return [...this.apartados.values()].filter((a) => a.negocio === negocio && vigente(a, ahora));
  }

  private recortar() {
    if (this.apartados.size <= MAX_GUARDADOS) return;
    for (const [id, a] of this.apartados) {
      if (this.apartados.size <= MAX_GUARDADOS) break;
      if (!vigente(a)) this.apartados.delete(id);
    }
    for (const [clave, id] of this.claves) if (!this.apartados.has(id)) this.claves.delete(clave);
  }
}

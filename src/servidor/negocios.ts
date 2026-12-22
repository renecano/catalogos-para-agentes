import compilados from "../generado/negocios.json";
import type { NegocioCompilado } from "./fuente";

const todos = compilados as unknown as NegocioCompilado[];
const porSlug = new Map(todos.map((n) => [n.negocio.slug, n]));

export const listarNegocios = () => todos;
export const negocio = (slug: string) => porSlug.get(slug);

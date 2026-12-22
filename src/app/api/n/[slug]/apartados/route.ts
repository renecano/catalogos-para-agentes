import { z } from "zod";
import { almacen } from "@/almacen";
import type { Apartado } from "@/almacen/tipos";
import { estadoVisible } from "@/servidor/herramientas";
import { negocio } from "@/servidor/negocios";
import { type Acceso, acceso, variableClave } from "@/servidor/panel";

type Ctx = { params: Promise<{ slug: string }> };

function vista(a: Apartado, quien: Acceso) {
  const { cliente, contacto, nota, negocio: _, ...resto } = a;
  const personales = quien === "dueno" ? { cliente, contacto, nota } : { cliente: "Oculto en la demo" };
  // En el panel de demo el folio completo dejaría cancelar apartados ajenos por MCP.
  const folio = quien === "dueno" ? a.folio : `${a.folio.slice(0, 5)}-·····`;
  return { ...resto, ...personales, folio, estado: estadoVisible(a) };
}

async function entrar(req: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  const n = negocio(slug)?.negocio;
  const no = (error: string, status: number) => ({ error: Response.json({ error }, { status }) });
  if (!n) return no("No existe ese negocio", 404);
  const quien = acceso(n, req.headers.get("authorization"));
  if (quien === "sin_configurar") return no(`El panel está apagado: falta la variable ${variableClave(slug)}`, 503);
  if (quien === "negado") return no("Clave incorrecta", 401);
  return { slug, quien };
}

export async function GET(req: Request, ctx: Ctx) {
  const e = await entrar(req, ctx);
  if ("error" in e) return e.error;
  const lista = await almacen().listar(e.slug, 100);
  return Response.json(
    { demo: e.quien === "demo", persistente: almacen().persistente, apartados: lista.map((a) => vista(a, e.quien)) },
    { headers: { "cache-control": "no-store" } },
  );
}

const cambio = z.object({ folio: z.string().max(20), estado: z.enum(["entregado", "cancelado"]) });

export async function PATCH(req: Request, ctx: Ctx) {
  const e = await entrar(req, ctx);
  if ("error" in e) return e.error;
  if (e.quien === "demo") return Response.json({ error: "El panel de demostración es de solo lectura" }, { status: 403 });
  const datos = cambio.safeParse(await req.json().catch(() => null));
  if (!datos.success) return Response.json({ error: "Datos inválidos" }, { status: 400 });
  const a = await almacen().cerrar(e.slug, datos.data.folio, datos.data.estado);
  if (!a) return Response.json({ error: "Ese apartado ya no está activo" }, { status: 409 });
  return Response.json({ apartado: vista(a, e.quien) });
}

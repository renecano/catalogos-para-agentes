import { createMcpHandler } from "mcp-handler";
import { almacen } from "@/almacen";
import { cargar } from "@/servidor/fuente";
import { instrucciones, registrarHerramientas } from "@/servidor/herramientas";
import { negocio } from "@/servidor/negocios";

export const maxDuration = 30;

const manejadores = new Map<string, (r: Request) => Promise<Response>>();

function manejador(slug: string) {
  const n = negocio(slug);
  if (!n) return undefined;
  let m = manejadores.get(slug);
  if (!m) {
    m = createMcpHandler(
      (server) => registrarHerramientas(server, { negocio: n.negocio, almacen: almacen(), catalogo: () => cargar(n) }),
      {
        serverInfo: { name: slug, version: "0.1.0" },
        instructions: instrucciones(n.negocio),
      },
    );
    manejadores.set(slug, m);
  }
  return m;
}

// El catálogo es público y no hay cookies de por medio, así que cualquier origen puede consultarlo.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, accept, authorization, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id",
};

async function atender(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const m = manejador((await params).slug);
  if (!m) return Response.json({ error: "No existe ese negocio" }, { status: 404, headers: CORS });
  const r = await m(req);
  const headers = new Headers(r.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(r.body, { status: r.status, headers });
}

export { atender as GET, atender as POST };
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

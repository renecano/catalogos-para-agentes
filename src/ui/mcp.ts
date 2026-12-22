export interface ResultadoMcp {
  texto: string;
  error: boolean;
  datos?: Record<string, unknown>;
}

/** Llama una herramienta del servidor MCP desde el navegador, como lo haría un cliente. */
export async function llamar(url: string, name: string, args: Record<string, unknown>): Promise<ResultadoMcp> {
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  const cuerpo = await r.text();
  if (!r.ok) throw new Error(`El servidor respondió ${r.status}`);
  const json = r.headers.get("content-type")?.includes("event-stream")
    ? cuerpo.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).at(-1)
    : cuerpo;
  const m = JSON.parse(json ?? "{}") as {
    error?: { message: string };
    result?: { content?: { text?: string }[]; isError?: boolean; structuredContent?: Record<string, unknown> };
  };
  if (m.error) return { texto: m.error.message, error: true };
  return {
    texto: m.result?.content?.map((c) => c.text).join("\n") ?? "",
    error: m.result?.isError ?? false,
    datos: m.result?.structuredContent,
  };
}

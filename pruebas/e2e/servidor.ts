import { spawn } from "node:child_process";

/** Levanta la app ya compilada. Con URL_BASE las pruebas corren contra ese despliegue. */
export default async function () {
  const puerto = 3100 + Math.floor(Math.random() * 800);
  const url = `http://127.0.0.1:${puerto}`;
  const p = spawn("node_modules/.bin/next", ["start", "-p", String(puerto)], {
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, CLAVE_PANEL_FERRETERIA_EL_TORNILLO: "clave-de-prueba" },
  });
  process.env.URL_LOCAL = url;
  for (let i = 0; i < 60; i++) {
    if (p.exitCode !== null) throw new Error("next start se cerró; ¿falta npm run build?");
    if (await fetch(url).then((r) => r.ok, () => false)) return () => void p.kill();
    await new Promise((r) => setTimeout(r, 250));
  }
  p.kill();
  throw new Error("La app no respondió a tiempo");
}

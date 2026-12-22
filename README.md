# Catálogos para agentes (catalogs for agents)

**Demo:** https://catalogos-para-agentes.vercel.app

Turns a business's price list into an [MCP](https://modelcontextprotocol.io) server. With that address, Claude or another agent can ask for prices, check stock and reserve products. The interface and the tools are in Spanish.

It reads:

- Excel (`.xlsx`) and CSV
- Google Sheets published as CSV, re-read every 5 minutes
- The WhatsApp Business catalog, in Meta Commerce Manager format or downloaded through its API

The three included businesses are **made up**: a bakery (CSV), a hardware store (Excel) and a clothing store (WhatsApp format). They do not exist, and every server response says so.

## Getting started

You need Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Each business has its page at `/n/<business>` and its MCP server at `/n/<business>/mcp`.

To connect it to Claude Code:

```bash
claude mcp add --transport http panaderia http://localhost:3000/n/panaderia-la-espiga/mcp
```

In Claude, add a custom connector with the deployment's public address.

## Add a business

1. Check the sheet. This shows which columns were understood, which will not be published and which rows have problems. It is also on the web, at `/convertir`, where the file is read in the browser and not uploaded.

   ```bash
   npm run catalogo -- revisar mi-lista.xlsx
   ```

2. Create the business.

   ```bash
   npm run catalogo -- crear mi-tienda mi-lista.xlsx --nombre "Mi tienda"
   ```

3. Fill in `negocios/mi-tienda/negocio.json`. The keys are in Spanish: name, address, opening hours, WhatsApp number, payment methods, delivery, reservations and catalog.

   ```json
   {
     "nombre": "Mi tienda",
     "direccion": "Calle 1, Colonia Centro",
     "horario": "Lunes a sábado de 9:00 a 18:00",
     "whatsapp": "52 y los 10 dígitos, sin espacios",
     "formasDePago": ["Efectivo"],
     "entrega": "Recoger en tienda",
     "apartados": { "activo": true, "minutos": 120, "maxUnidades": 10 },
     "catalogo": { "archivo": "catalogo.xlsx" }
   }
   ```

   `whatsapp` is 52 followed by the 10 digits, with no spaces. For a Google Sheet: File > Share > Publish to web > CSV, and use `"catalogo": { "url": "https://..." }`.

4. Push the change. If a catalog cannot be read, the deployment stops.

### From WhatsApp Business

You need a Meta token with permission to read the catalog, and the catalog id:

```bash
META_TOKEN=... npm run catalogo -- whatsapp mi-tienda --catalogo 1234567890
```

This import is tested against simulated responses, not against a real Meta account.

### Columns

Only the name and one other column are required. Several headers are recognized per field, for example `Precio`, `Precio público` or `price`. The list is in [`src/nucleo/catalogo.ts`](src/nucleo/catalogo.ts).

**Anything not recognized is not published.** Cost and supplier are left out of the responses and of the deployed code. Careful: the original file does stay in the repository. If the repository is public, delete those columns first.

When in doubt, the catalog underpromises: a zero or unreadable price becomes "a consultar" (ask for price), and if `disponibilidad` (availability) and `existencias` (stock) contradict each other, the one that says there is none wins.

## MCP tools

| Tool | What it does |
| --- | --- |
| `info_negocio` | Address, hours, payment, delivery, rules and categories |
| `buscar_productos` | Searches by text, category and maximum price |
| `ver_productos` | Price, available units and variants of one or more SKUs |
| `apartar_producto` | Reserves units and returns a reservation number. It does not charge |
| `consultar_apartado` | Status of a reservation |
| `cancelar_apartado` | Cancels and releases the units |

It works with version 2026-07-28 of the protocol and with 2025 clients. It also runs locally over stdio:

```bash
npm run -s catalogo -- servir mi-lista.xlsx --nombre "Mi tienda"
```

## Reservations

- They expire on their own and release the units.
- Checking stock and reserving is a single step in Redis, so two agents cannot get the same last unit.
- Stock comes from the sheet. When a reservation is marked as delivered its units stop being reserved, and they must also be subtracted in the sheet.
- The business sees them at `/n/<business>/panel`, with the key in the `CLAVE_PANEL_<BUSINESS>` variable. Without a key, the panel of a real business is turned off.
- If `whatsapp` is set, the agent provides a link to notify the business with the reservation number. The business does not receive automatic notifications.

## Deploy to Vercel

1. Import the repository into Vercel. No settings need to be changed.
2. For real reservations, connect an Upstash Redis database to the project from Storage. Vercel creates `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. Add `CLAVE_PANEL_<BUSINESS>` for each real business.
4. Redeploy.

**Without Redis, reservations live in each instance's memory**: they get lost and may not match between visits. That is fine for the demo, not for a business. The app warns about it in every response.

## Tests

```bash
npm test                                             # unit tests
npm run build && npm run test:e2e                    # built app, with the official MCP client
URL_BASE=https://... npm run test:e2e                # against a deployment
```

The storage tests use a real Redis if `redis-server` is installed; otherwise that part is skipped.

## Limits

- Anyone who knows the address can query the catalog and reserve, without an account. This is bounded by the maximum per reservation, the maximum number of active reservations per business and the expiry.
- Adding a business requires pushing files to the repository. There is no web sign-up.
- A catalog holds up to 20,000 products.

## Pending

- Test the import with a real WhatsApp Business account.

## Structure

```
negocios/        one directory per business: negocio.json and its catalog
src/nucleo/      read, normalize and search (no server dependencies)
src/almacen/     reservations: in memory and in Redis
src/servidor/    MCP tools, online sheets and panel access
src/app/, src/ui pages and routes
scripts/         catalog build and command line
pruebas/         unit and end-to-end tests
```

## License

[MIT](LICENSE)

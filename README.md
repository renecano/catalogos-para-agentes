# Catálogos para agentes

**Demo:** https://catalogos-para-agentes.vercel.app

Convierte la lista de precios de un negocio en un servidor [MCP](https://modelcontextprotocol.io). Con esa dirección, Claude u otro agente puede preguntar precios, revisar existencias y apartar productos.

Lee:

- Excel (`.xlsx`) y CSV
- Google Sheets publicado como CSV, que se vuelve a leer cada 5 minutos
- El catálogo de WhatsApp Business, en el formato de Meta Commerce Manager o bajado por su API

Los tres negocios incluidos son **inventados**: una panadería (CSV), una ferretería (Excel) y una tienda de ropa (formato de WhatsApp). No existen, y cada respuesta del servidor lo dice.

## Empezar

Necesitas Node 22 o más nuevo.

```bash
npm install
npm run dev
```

Abre http://localhost:3000. Cada negocio tiene su página en `/n/<negocio>` y su servidor MCP en `/n/<negocio>/mcp`.

Para conectarlo a Claude Code:

```bash
claude mcp add --transport http panaderia http://localhost:3000/n/panaderia-la-espiga/mcp
```

En Claude, agrega un conector personalizado con la dirección pública del despliegue.

## Agregar un negocio

1. Revisa la hoja. Muestra qué columnas se entendieron, cuáles no se van a publicar y qué filas tienen problemas. También está en la web, en `/convertir`, donde el archivo se lee en el navegador y no se sube.

   ```bash
   npm run catalogo -- revisar mi-lista.xlsx
   ```

2. Crea el negocio.

   ```bash
   npm run catalogo -- crear mi-tienda mi-lista.xlsx --nombre "Mi tienda"
   ```

3. Completa `negocios/mi-tienda/negocio.json`:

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

   Para una hoja de Google: Archivo > Compartir > Publicar en la web > CSV, y usa `"catalogo": { "url": "https://..." }`.

4. Sube el cambio. Si un catálogo no se puede leer, el despliegue se detiene.

### Desde WhatsApp Business

Hace falta un token de Meta con permiso para leer el catálogo y el id del catálogo:

```bash
META_TOKEN=... npm run catalogo -- whatsapp mi-tienda --catalogo 1234567890
```

Esta importación está probada contra respuestas simuladas, no contra una cuenta real de Meta.

### Columnas

Solo se necesita el nombre y otra columna. Se reconocen varios encabezados por campo, por ejemplo `Precio`, `Precio público` o `price`. La lista está en [`src/nucleo/catalogo.ts`](src/nucleo/catalogo.ts).

**Lo que no se reconoce no se publica.** Costo y proveedor quedan fuera de las respuestas y del código desplegado. Ojo: el archivo original sí queda en el repositorio. Si el repositorio es público, borra antes esas columnas.

Ante la duda, el catálogo promete de menos: un precio en cero o ilegible queda "a consultar", y si `disponibilidad` y `existencias` se contradicen, gana la que dice que no hay.

## Herramientas MCP

| Herramienta | Qué hace |
| --- | --- |
| `info_negocio` | Dirección, horario, pago, entrega, reglas y categorías |
| `buscar_productos` | Busca por texto, categoría y precio máximo |
| `ver_productos` | Precio, unidades libres y variantes de uno o varios SKU |
| `apartar_producto` | Aparta unidades y entrega un folio. No cobra |
| `consultar_apartado` | Estado de un folio |
| `cancelar_apartado` | Cancela y libera las unidades |

Funciona con la versión 2026-07-28 del protocolo y con los clientes de 2025. También corre en local por stdio:

```bash
npm run -s catalogo -- servir mi-lista.xlsx --nombre "Mi tienda"
```

## Apartados

- Se vencen solos y liberan las piezas.
- Revisar existencias y apartar es un solo paso en Redis, así que dos agentes no se quedan con la misma última pieza.
- Las existencias salen de la hoja. Al marcar un apartado como entregado sus piezas dejan de estar apartadas, y hay que bajarlas también en la hoja.
- El negocio los ve en `/n/<negocio>/panel`, con la clave de la variable `CLAVE_PANEL_<NEGOCIO>`. Sin clave, el panel de un negocio real está apagado.
- Si hay `whatsapp`, el agente entrega una liga para avisar al negocio con el folio. El negocio no recibe avisos automáticos.

## Desplegar en Vercel

1. Importa el repositorio en Vercel. No hay que cambiar ningún ajuste.
2. Para apartados de verdad, conecta una base Upstash Redis al proyecto desde Storage. Vercel crea `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
3. Agrega `CLAVE_PANEL_<NEGOCIO>` por cada negocio real.
4. Vuelve a desplegar.

**Sin Redis los apartados viven en la memoria de cada instancia**: se pierden y pueden no coincidir entre visitas. Sirve para la demo, no para un negocio. La app lo avisa en cada respuesta.

## Pruebas

```bash
npm test                                             # unitarias
npm run build && npm run test:e2e                    # app compilada, con el cliente oficial de MCP
URL_BASE=https://... npm run test:e2e                # contra un despliegue
```

Las pruebas del almacén usan un Redis real si `redis-server` está instalado; si no, esa parte se salta.

## Límites

- Quien conozca la dirección puede consultar el catálogo y apartar, sin cuenta. Lo acotan el máximo por apartado, el máximo de apartados activos por negocio y el vencimiento.
- Agregar un negocio requiere subir archivos al repositorio. No hay registro por web.
- Un catálogo admite hasta 20,000 productos.

## Pendiente

- Probar la importación con una cuenta real de WhatsApp Business.

## Estructura

```
negocios/        un directorio por negocio: negocio.json y su catálogo
src/nucleo/      leer, normalizar y buscar (sin dependencias del servidor)
src/almacen/     apartados: en memoria y en Redis
src/servidor/    herramientas MCP, hojas en línea y acceso al panel
src/app/, src/ui páginas y rutas
scripts/         compilar catálogos y línea de comandos
pruebas/         unitarias y de punta a punta
```

## Licencia

[MIT](LICENSE)

# Tu Tienda a Domicilio · Vibras Positivas HM

La app de pedidos para tiendas de barrio: el cliente ve los productos con foto y precio, arma su pedido y le llega al tendero por WhatsApp con el total y la dirección. El tendero maneja todo desde su propio panel con PIN.

## Páginas
- `index.html`: página de venta (ES/EN), con la demo funcionando dentro de un celular.
- `tienda.html?t=codigo`: la app que usa el cliente. Sin `?t=` muestra la demo «Tienda Doña Rosa» (los pedidos de prueba llegan al WhatsApp de Harold).
- `admin.html?t=codigo`: panel del tendero con PIN. Productos con foto de la cámara, precios en la lista, agotados, agregar varios de una vez, subir precios en %, datos del domicilio, link, QR, cartel para imprimir y mensajes listos.
- `panel.html`: panel de Harold para crear tiendas, reiniciar PIN y ver la lista de tiendas.
- `calculadora.html`: a cuánto vender según el costo, y el pedido mínimo para que el domicilio salga a cuenta.

## Cómo funciona
- Backend: `netlify/functions/api.mjs` (Netlify Functions) y los datos en **Netlify Blobs**. Sin Google Sheets, sin servidor aparte y sin base de datos que pagar.
- El PIN se guarda cifrado (hash con sal). Después de 8 intentos fallidos la tienda se bloquea 15 minutos.
- Fotos: las que sube el tendero (se reducen en el celular antes de subirlas); si no, la del empaque por código de barras (Open Food Facts); si no, la del alimento en Wikipedia.

## Puesta en marcha en Netlify (una sola vez)
1. Importar el repo `haroldco45/tienda-a-domicilio` en Netlify (sin comando de build, carpeta de publicación `.`).
2. Site configuration › Environment variables › agregar `ADMIN_KEY` con una clave larga que solo sepa Harold.
3. Volver a desplegar (Deploys › Trigger deploy).
4. Entrar a `/panel.html`, escribir la clave y crear la primera tienda.

## Precio en la página de venta
En `index.html`, busca `var PRECIO='';` y escribe el valor, por ejemplo `'$69.900'`.

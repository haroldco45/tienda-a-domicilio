# Tu Tienda a Domicilio · Vibras Positivas HM

La app de pedidos para tiendas de barrio: el cliente ve los productos con foto y precio, arma su pedido y le llega al tendero por WhatsApp con el total y la dirección.

## Páginas
- `index.html`: página de venta (ES/EN), con la demo funcionando dentro de un celular.
- `tienda.html`: la app que usa el cliente. Sin parámetros muestra la demo «Tienda Doña Rosa» (los pedidos de prueba llegan al WhatsApp de Harold).
- `armar.html`: el tendero pega el link de su planilla de Google y le sale su link, el QR, el cartel para imprimir y el kit de mensajes.
- `calculadora.html`: a cuánto vender según el costo, y el pedido mínimo para que el domicilio salga a cuenta.

## Cómo funciona
- Los productos viven en una planilla de Google publicada como CSV (`plantilla.csv` trae las columnas: categoria, producto, precio, foto, codigo, disponible).
- Los datos de la tienda (nombre, WhatsApp, domicilio, pedido mínimo, zona, horario) van dentro del link `tienda.html?t=…`.
- Fotos reales: la que pegue el tendero; si no, la del empaque por código de barras (Open Food Facts); si no, la del alimento en Wikipedia.
- Sin servidor y sin mensualidad. Netlify + Google Sheets + WhatsApp.

## Precio en la página de venta
En `index.html`, busca `var PRECIO='';` y escribe el valor, por ejemplo `'$69.900'`.

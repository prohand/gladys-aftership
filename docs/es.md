# AfterShip

Siga en Gladys los paquetes de todos sus transportistas (Correos, SEUR, MRW, DHL, UPS, Amazon… más de 1.100 transportistas) con [AfterShip](https://www.aftership.com). La integración lee los envíos de su cuenta de AfterShip, cuenta los que aún no se han entregado, inicia sus escenas cuando un paquete cambia de estado y muestra los envíos en camino en el panel.

## Requisitos

- Una cuenta de AfterShip cuyo plan incluya la **API de Tracking** (plan Pro o superior: AfterShip la retiró de los planes gratuito y Essentials).
- Una clave de API: en la administración de AfterShip, abra **Settings > API keys** y cree una clave.

AfterShip es un servicio en línea: la integración necesita Internet y funciona en todos los países.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **AfterShip** y haga clic en **Instalar**.
3. Espere a que el contenedor arranque: la integración aparece en la lista.

## Configuración

En la pestaña **Configuración** de la integración:

- **Clave de API**: pegue la clave creada en AfterShip.
- **Intervalo de actualización**: frecuencia de lectura de los envíos, en segundos (900 por defecto, es decir 15 minutos; de 5 minutos a 1 hora).

Guarde y haga clic en **Probar la conexión**: el número de envíos de la cuenta aparece bajo el botón. Otros dos botones permiten **seguir un envío** (número de seguimiento, nombre opcional, código de transportista opcional: AfterShip lo detecta si está vacío) y **dejar de seguir un envío**.

## Dispositivo

En la pestaña **Descubrimiento**, añada el dispositivo **AfterShip**. Incluye:

- **Envíos sin entregar**: el número de envíos que no están en el estado «Entregado» (como el sensor de Home Assistant), con historial;
- un contador por estado: pendiente, info recibida, en tránsito, en reparto, para recoger, intento fallido, incidencia, caducado, entregado;
- **Última etapa**: un texto que describe el envío actualizado más recientemente.

## Escenas y paneles

**Disparadores** (tarjeta «AfterShip» del editor de escenas):

- **Estado de un envío cambiado**: un envío pasa a un nuevo estado. Filtre por estado (por ejemplo «En reparto» o «Para recoger») y, si hace falta, por número de seguimiento. Variables: nombre del envío, número, transportista, estado, estado anterior, mensaje del transportista, entrega prevista, enlace de seguimiento.
- **Nueva etapa de un envío**: el transportista registró una nueva etapa. Mismos filtros; variables adicionales: lugar y hora de la etapa.

Un envío añadido no dispara nada: solo cuentan los cambios de los envíos ya conocidos. Un cambio ocurrido durante un reinicio se señala en la siguiente actualización.

**Acciones**:

- **Seguir un envío**: añade un número de seguimiento; devuelve el identificador de AfterShip, el transportista y el estado. Un número ya seguido no es un error.
- **Dejar de seguir un envío**: elimina un número; devuelve el número de envíos eliminados (0 si ninguno).
- **Actualizar los envíos**: lee la cuenta de inmediato; devuelve el número de envíos sin entregar, en reparto y para recoger.

**Widget «Envíos»**: dos contadores en directo (sin entregar, en reparto), la lista de los envíos en camino, los más urgentes primero (en reparto, para recoger, intento fallido, incidencia…), con su última etapa, la fecha prevista y un enlace de seguimiento, y un botón **Actualizar**. La opción «Mostrar los envíos entregados» los añade a la lista.

Ejemplo: «cuando un envío pase a "En reparto", envíame un mensaje con `{{triggerEvent.data.title}}`».

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-aftership/issues).

Si la configuración indica «AfterShip rechaza la clave de API», compruebe la clave y que su plan incluye la API de Tracking.

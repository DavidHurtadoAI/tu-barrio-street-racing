# Tu Barrio Street Racing

[**Jugar en el navegador**](https://davidhurtadoai.github.io/tu-barrio-street-racing/)

Elige un barrio, diseña un circuito en calles reales y corre contra el crono. Para jugar en línea necesitas un teclado y un navegador compatible con WebGL 2. Puedes empezar directamente en Madrid o buscar otra ubicación.

## Jugar en local en Windows

Abre "Jugar.cmd" con doble clic. Deja abierta la consola mientras juegas. El lanzador sirve la versión compilada en el equipo y abre el navegador. Requiere Node.js 24 y un navegador con WebGL 2. Para jugar en Madrid sin Internet, conserva las carpetas node_modules y dist de la instalación.

Pulsa "Correr" para salir en la calle de Hermosilla. Las flechas amarillas señalan el recorrido y el círculo marca el siguiente control. El botón con flechas cruzadas cambia la semilla. Pulsa la silueta del circuito para ver el barrio desde arriba.

| Teclas | Función |
|---|---|
| W o ↑ | Acelerar |
| S o ↓ | Frenar y luego dar marcha atrás |
| A y D o ← y → | Girar |
| Espacio | Freno de mano. Mantén pulsado en curva para aumentar el derrape y suelta para recuperar el agarre |
| R | Volver al último control válido |
| T | Telemetría |
| Rueda del ratón, + y - | Acercar y alejar la cámara, también con los botones bajo la pausa |
| Esc | Pausar o volver |

En carrera, la rueda hacia arriba acerca la cámara y hacia abajo la aleja. Los nombres de las calles aparecen sobre el asfalto en los cruces con espacio suficiente y datos de OpenStreetMap. El centro queda libre para las flechas de la ruta.

El laboratorio conserva el mismo coche en un óvalo con rectas de asfalto y grava. Se puede probar un mando estándar con el eje izquierdo, los gatillos y el botón principal.

Desde "Cambiar ubicación" escribe una ciudad, barrio o calle y pulsa Intro o "Buscar". Elige un resultado para centrar el mapa. Para una calle, añade el municipio, por ejemplo "Gran Vía, Madrid". También puedes hacer clic en el mapa o escribir las coordenadas. Ajusta distancia, vueltas, semilla y ayudas. La distancia es orientativa. Si faltan calles conectadas, amplía el área.

El buscador envía el texto a Photon (Komoot) al pulsar Buscar o Intro. Los resultados recientes se reutilizan en la pestaña. Al diseñar o generar en una zona nueva, el juego envía los límites del área a Overpass. Prueba primero el servidor regional de ovp.dresel.systems en la zona europea y dispone de los servidores mundiales de Private.coffee y VK Maps como alternativas. El contador indica los segundos restantes para cada intento. Pulsa Cancelar o Esc para interrumpir la descarga y conservar la selección. Los extractos se guardan en IndexedDB. La copia incluida de Madrid cubre una zona de 1,07 km de lado.

## Editor de circuitos

1. Pulsa "Cambiar ubicación", elige la zona, las vueltas y el modo de conducción. Selecciona "Diseñar circuito". La semilla y la distancia objetivo sirven para la generación automática. La distancia también determina el tamaño de la zona de búsqueda.
2. Marca una recta resaltada. La bandera a cuadros señala la salida y la meta. Elige el sentido con una flecha azul.
3. En cada cruce, haz clic en la flecha, el tramo resaltado o la calle en el panel. El editor sigue la geometría de la calle y redondea las curvas. Solo ofrece continuaciones que permiten volver sin repetir cruces ni dar la vuelta en la misma calle.
4. Vuelve a la bandera por las calles o pulsa "Cerrar circuito" para completar el regreso. Pasa el ratón por ese botón para ver la propuesta en verde. Puedes deshacer un paso con Ctrl+Z, incluido el cierre.
5. Comprueba el sentido y la distancia. Pulsa "Usar circuito" y luego "Correr". La portada permite volver a "Editar circuito".

## Mis circuitos

Desde que marcas la salida puedes pulsar "Guardar" y ponerle nombre al circuito. Guarda los cambios antes de salir. Si quieres probar una variante sin sobrescribir el original, escribe un nombre distinto y pulsa "Guardar una copia".

Abre "Mis circuitos" en la pantalla principal. Puedes seguir editando un borrador y deshacer los pasos anteriores. Los circuitos cerrados también permiten correr directamente. Se conservan las calles y edificios de la zona, el sentido de salida, las decisiones en los cruces, las vueltas y el modo de conducción. La capa de fondo del mapa del editor sigue necesitando conexión.

Los circuitos se guardan en IndexedDB, en el perfil del navegador y el origen desde el que juegas. La web pública y la versión local de "Jugar.cmd" (http://127.0.0.1:4174/) tienen bibliotecas independientes. Los circuitos se perderán si borras los datos del sitio o cierras una sesión privada. No hay sincronización entre equipos.

## Conducción en la versión 0.6.0

En Sport tú decides cuándo frenar. Para una esquina de 90°, prueba a entrar a unos 50 km/h. Suelta el freno, gira y vuelve a acelerar a medida que enderezas el coche. A más velocidad necesitarás más espacio para girar.

Si estás empezando, elige Accesible. La ayuda ajusta la frenada según lo cerrada que sea la curva y te ayuda a mantener la trayectoria en las rectas. Cuando aparezca «¡Ahora!», deja de intervenir en los pedales. Gira hacia el lado indicado y acelera al salir. Si te desvías, pulsa R para volver al último control. Puedes cambiar de modo con Esc. En el laboratorio tú decides cuándo frenar en ambos modos.

El marcador de rally indica hacia dónde gira la próxima curva y a cuántos metros está siguiendo el trazado. El número va del 1 (horquilla) al 6 (curva suave). Una curva de 90° es un 3. La barra se llena durante los últimos 100 metros.

Para practicar el derrape, entra en el laboratorio, acelera hasta unos 55 km/h y empieza a girar. Pulsa Espacio medio segundo para sacar la trasera o mantenlo un segundo para cruzar más el coche. La estela de humo te muestra por dónde deslizan las ruedas traseras. Mantén el acelerador para que las ruedas delanteras sigan tirando del coche. Suelta Espacio y abre la dirección al salir de la curva. En Accesible el contravolante interviene antes.

Ambos modos usan el mismo modelo de dos ejes. Un toque corto de dirección sirve para corregir la trayectoria. Mantén la tecla pulsada para cerrar la curva. Las ruedas giran hasta 61° en maniobras y el ángulo máximo disminuye con la velocidad. El agarre lateral extra aumenta en las curvas rápidas para poder cerrarlas sin derrapar. Al tirar del freno de mano se reduce y, al soltarlo, vuelve a medida que el coche recupera la trayectoria.

Al acelerar, las ruedas delanteras ayudan a las traseras a transmitir la potencia al suelo. Su aportación disminuye al girar y vuelve a aumentar al enderezar el coche. Sobre asfalto, el coche pasa de 0 a 100 km/h en unos 2,8 segundos en Sport y 2,9 en Accesible. La frenada desde 100 km/h necesita unos 37 metros. Fuera del asfalto hay menos agarre y más resistencia a la rodadura.

La cámara se aleja suavemente al ganar velocidad y se acerca al frenar. El ajuste automático respeta el zoom que elijas con el ratón o el teclado.

Pulsa Esc o el botón de pausa para ajustar **Giro de cámara**. Al bajar el porcentaje, la cámara se mantiene más cerca del centro del coche y sigue los cambios de dirección con más suavidad. El valor inicial es 35 % y al 100 % recuperas la respuesta anterior. El navegador recuerda el ajuste para las próximas carreras y el laboratorio.

## Alcance de 0.6.0

- Circuitos urbanos cerrados al tráfico. Se permiten ambos sentidos y se excluyen puentes y túneles de la ruta. El modelo es plano. Se interpretan vías y contornos simples, sin reconstrucción completa de relaciones multipolígono. Las alturas se comprimen y se estiman con una semilla cuando faltan datos. Pendientes los estilos regionales y los tejados detallados.
- Modelo bicicleta con dos ejes, saturación combinada, transferencia longitudinal, motor y cambio automático simplificados. Los perfiles Accesible y Sport modifican la dirección y el par disponible. Sin simulación individual del bloqueo de cada rueda. Colisiones por impulso con edificios y barreras. Árboles decorativos.
- Las vueltas se validan mediante puertas ordenadas y orientadas. El generador realiza una búsqueda acotada y puede pasar por alto recorridos o producir giros difíciles. La calidad depende de la red de calles. No se incluyen rivales ni geolocalización automática en esta versión.

## Desarrollo

Con Node 24, ejecutar `npm ci`, `npm run dev` y abrir la dirección de Vite. Usar `npm test` para las pruebas y `npm run build` para generar la aplicación estática en dist. Servir por HTTP.

Cada subida a `main` ejecuta las pruebas y compila el sitio con rutas relativas. El [flujo de publicación](.github/workflows/pages.yml) despliega solo el contenido de `dist` en GitHub Pages si ambos pasos terminan correctamente. También se puede iniciar desde la pestaña Actions.

El proveedor y la consulta están en src/provider.ts y src/query.ts. El procesado, la red de calles y el generador están en src/geo.ts. La geometría estática y la vista están en src/scenery.ts y src/render.ts. El coche se parametriza en src/car.ts. Los módulos physics, race y sound se coordinan desde main. Las pruebas incluyen una vuelta simulada completa con los datos locales de Madrid y la semilla 2, sin modificar la posición del vehículo.

## Cartografía

Las licencias de las bibliotecas y las fuentes utilizadas se incluyen en [avisos.txt](public/avisos.txt).

Datos © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
El extracto de Madrid en public se distribuye bajo https://opendatacommons.org/licenses/odbl/1-0/. Regenerarlo con `npm run sample` solo cuando se necesite actualizarlo. El mapa de selección usa teselas interactivas de OpenStreetMap. Las zonas nuevas requieren conexión y disponibilidad de Overpass. Uso de desarrollo de bajo volumen. Para un despliegue concurrido hay que contratar o alojar la infraestructura cartográfica.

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
| Espacio | Freno de mano. Toca para cerrar la curva o mantén pulsado para hacer un trompo |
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

## Conducción en la versión 0.3.3

Sport es el modo inicial. Elige Accesible en la portada si tienes poca experiencia con los juegos de carreras. También puedes cambiar el modo en la pantalla de pausa o al configurar un circuito.

En Accesible puedes mantener pulsado el acelerador. La frenada asistida sigue activa y ahora permite entrar en las esquinas de 90° a unos 45 km/h. Cuando aparezca "¡Ahora!", gira hacia el lado indicado. Si te desvías mucho, pulsa R para volver al último control. Sport y el laboratorio dejan en tus manos la frenada y la alineación con la carretera.

Puedes arrancar a fondo con las ruedas giradas. El coche gana velocidad de inmediato y modera el ángulo de dirección a medida que acelera. Suelta la dirección y mantén el gas para salir en recta con todo el empuje de primera. En recta sobre asfalto, el coche alcanza 30 km/h en menos de medio segundo y 100 km/h en unos 2,7 segundos en Sport y 2,9 en Accesible. Fuera del asfalto hay algo menos de tracción.

Al frenar, el cambio reduce antes y el motor conserva mejor las revoluciones. Vuelve a dar gas al enderezar el coche para aprovechar el empuje extra. Dura hasta un segundo tras la curva y desaparece al recuperar la velocidad de entrada.

La cámara se aleja suavemente al ganar velocidad. A 60 km/h ves un 23 % más de pista en cada dirección que en parado. La cámara se acerca al frenar, también al usar el freno de mano. El ajuste automático respeta el zoom que elijas con el ratón o el teclado.

Las ruedas giran hasta 58° en maniobras. Para corregir la trayectoria, da un toque de dirección. Para derrapar, mantén la dirección y el gas al entrar en la curva. A unos 45-55 km/h prueba con medio segundo para una esquina de 90°. Levanta el pie para reducir la deriva o suelta la dirección cuando el morro apunte a la salida. El coche recupera el agarre por sí solo. Puedes enlazar curvas cambiando directamente de lado. El derrape se atenúa al arrancar y a velocidades altas.

Pulsa Esc para cambiar de perfil durante la carrera o en el laboratorio. El cambio se conserva al reiniciar la vuelta. Accesible anticipa el contravolante y reduce más el par al girar. Sport permite una deriva mayor antes de corregir. En ambos perfiles la dirección responde más deprisa y los frenos reservan agarre lateral al entrar en curva.

Da un toque de Espacio al girar para cerrar la curva con el freno de mano. Si lo mantienes pulsado durante el derrape, las ayudas se retiran progresivamente y puedes hacer un trompo aunque sueltes la dirección. Prueba en el laboratorio a 60 km/h. En Sport las ayudas empiezan a retirarse a los 0,4 segundos y en Accesible a los 0,55.

Si el coche ya está haciendo un trompo, suelta Espacio para cortar el giro. El coche conserva algo de inercia y puede seguir deslizando de lado o hacia atrás mientras recupera el agarre.

Tras un toque corto de Espacio, mantén el acelerador para prolongar el derrape. Da toques de dirección hacia el interior para cerrar la curva o hacia el lado contrario para abrirla. Si quieres que la trasera recupere el agarre antes, suelta el acelerador. Sport permite sostener el derrape algo más que Accesible. El efecto se atenúa a velocidades muy bajas y muy altas.

## Alcance de 0.3.3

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

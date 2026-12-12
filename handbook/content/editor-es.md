---
title: "MiSSiONS Editor"
subtitle: "Escribir juegos en editor.missions.mysterygames.ch"
lang: es
manifest: editor-es
---

# Para qué sirve

En el editor escribes juegos para MiSSiONS y Rail Adventure: modos,
misiones, textos en todos los idiomas, respuestas, pistas y objetivos
GPS. Un juego está listo cuando lo exportas a un archivo. Después, una
persona con la contraseña de los ajustes importa ese archivo en la app.

El editor está totalmente separado de la app. No ve partidas en curso,
equipos ni ajustes, y no puede cambiar nada en la app.

> **El editor no guarda nada.** Todo lo que escribes existe solo en
> esta pestaña del navegador. Si cierras la pestaña, recargas la página
> o bloqueas el editor, todo desaparece. Por eso, exporta tu trabajo con
> regularidad. Para seguir más tarde, vuelve a importar el archivo.

# Abrir

Abre **editor.missions.mysterygames.ch** e introduce el PIN. Te lo da
la persona que se ocupa de la app. La contraseña de los ajustes de la
app también abre el editor. Debajo del campo eliges el idioma.

Tras 10 intentos fallidos tienes que esperar 15 minutos.

::shot:ed-01-pin

Al abrirlo, el editor está vacío. A la izquierda eliges **MiSSiONS** o
**Rail Adventure**. La barra de arriba muestra:

- la nota de que no se guarda nada;
- **Cambios sin exportar** en cuanto cambias algo que aún no has
  exportado;
- **Manual**: este manual en el idioma elegido;
- el **idioma** del editor;
- **Bloquear**: cierra el editor y borra todo lo que hay en la pestaña.

::shot:ed-02-start

# Trabajar con archivos

## Seguir trabajando: Importar

**Importar** abre un archivo que exportaste antes, o un archivo de la
app. En MiSSiONS, el editor crea también los modos y lugares del
archivo. En Rail Adventure, **Importar** en la zona vacía crea el modo
del archivo. Si ya hay un modo abierto, las misiones del archivo se
añaden a ese modo.

::shot:ed-03-missions

## Guardar tu trabajo: Exportar

**Exportar** guarda tu trabajo en un archivo en tu dispositivo:

- **MiSSiONS:** todas las MiSSiONS del modo elegido, como
  `missions-<modo>-<fecha>.json`. Si tienes varios modos, expórtalos
  uno a uno. Con **Seleccionar** también puedes exportar solo algunas
  MiSSiONS.
- **Rail Adventure:** el modo elegido con todas sus misiones y pistas,
  como `cityrush-missions-<modo>-<fecha>.json`.

Mientras haya algo sin exportar, la barra de arriba indica **Cambios
sin exportar**. Si intentas salir de la página entonces, el navegador
te pregunta antes.

::shot:ed-05-dirty

> El archivo es la única copia de tu trabajo. Ponle un nombre claro y
> guárdalo bien.

# Escribir MiSSiONS

## Modos

**＋ Modo** crea un modo. En el editor solo necesita un nombre. El lápiz
de un modo sirve para cambiarle el nombre o borrarlo junto con sus
MiSSiONS. El conjunto de reglas, el temporizador, el mosaico y la imagen
final se configuran en la app después de importar.

::shot:ed-06-mode

## MiSSiONS

**＋ MiSSiON** crea una misión nueva, **Editar** abre una existente.
Eliges si los equipos envían una foto o un vídeo, escribes el nombre,
los puntos, la historia y la tarea, y decides si la misión también se
puede hacer en interior.

- Los botones de idioma (DE, EN, FR, IT, ES, ZH) cambian entre los
  idiomas de un campo. Una marca indica dónde ya hay texto.
- **Traducir automáticamente** rellena los idiomas vacíos a partir del
  texto en alemán. Revisa la traducción después.
- En **Lugar** eliges uno existente, **Pool** para todos los lugares o
  **＋ Nuevo lugar…**.

Las fotos múltiples y la imagen de la tarea no forman parte del archivo.
Se configuran en la app después de importar.

::shot:ed-04-mission

# Escribir Rail Adventure

**＋ Modo** crea un modo de Rail Adventure, también aquí solo con un
nombre. Los medios permitidos, la duración, los idiomas y el aspecto se
configuran en la app.

::shot:ed-07-cr

**＋ Misión** crea una misión, el lápiz abre una existente. Como en la
app, eliges qué hacen los jugadores (Quiz, Foto / vídeo, Puzle, Dibujar,
Escanear), colocas el objetivo GPS con su radio y escribes la tarea, las
respuestas y las pistas.

Las imágenes no van en el editor: las imágenes de puzle, la imagen de
la tarea, las imágenes objetivo de AR y las imágenes de las pistas se
añaden en la app después de importar. El editor lo indica donde iría
una imagen. Si una misión ya tiene imágenes porque el archivo viene de
la app, se mantienen en la exportación.

::shot:ed-08-cr-puzzle

# A la app

Lo hace una persona con la contraseña de los ajustes, en la app en
**Ajustes**:

1. **MiSSiONS:** Primero crear los modos y lugares con exactamente los
   nombres del archivo, si todavía no existen. Después, en
   **MiSSiONS**, pulsar **Importar** y elegir el archivo. Las MiSSiONS
   cuyo modo falta van al modo elegido; las que no tienen un lugar
   que coincida van al pool.
2. **Rail Adventure:** Crear o elegir el modo que debe recibir las
   misiones y pulsar **Importar**. Las misiones llegan con sus pistas
   detrás de las que ya hay.
3. Después, completar en la app lo que el editor no conoce: imágenes,
   fotos múltiples, conjuntos de reglas y los ajustes de los modos.

# Bloqueo y sesión

**Bloquear** termina la sesión y borra todo lo que hay en la pestaña.
Si queda algo sin exportar, el editor pregunta antes.

Una sesión dura como máximo 12 horas y también termina cuando el
servidor se reinicia. Tu trabajo se queda en la pestaña: cuando el
editor vuelve a necesitar el servidor, por ejemplo para traducir, pide
el PIN y continúa.

# Preguntas frecuentes

**He cerrado la pestaña. ¿He perdido mi trabajo?**
Sí, si no lo exportaste. Con el archivo lo recuperas mediante
**Importar**.

**¿Puedo probar o empezar una partida en el editor?**
No. El editor solo escribe archivos. Se juega en la app.

**¿Por qué no puedo subir imágenes?**
Las imágenes están en el servidor de la app, y el editor no está
conectado a él. Se añaden en la app después de importar.

**¿Dónde se configura el PIN?**
En la app, en **Ajustes › Seguridad › PIN del editor**.

Para jugar a **Minecraft: Java Edition** sin mods bastan entre 2 y 4 GB de RAM. Con mods, lo normal es entre 4 y 6 GB, y un modpack grande puede necesitar 8 GB. Darle más de lo necesario no sube los FPS.

## Tabla orientativa

| Qué juegas | Memoria para el juego | RAM total del PC |
| --- | --- | --- |
| Sin mods | 2 a 4 GB | 8 GB |
| Unos pocos mods o mods de rendimiento | 3 a 4 GB | 8 GB |
| Modpack mediano | 4 a 6 GB | 16 GB |
| Modpack grande | 6 a 8 GB | 16 GB |
| Modpack enorme o con texturas en alta resolución | 8 a 10 GB | 16 GB o más |

Son valores de partida. Si el autor del modpack recomienda una cantidad, usa la suya.

## Cómo asignar más RAM en Takumi Launcher

En [Takumi Launcher](/descargas) no tienes que hacer nada: la opción **Automática** calcula la memoria según tu PC y los mods de cada instancia, sin dejar al sistema sin espacio.

Para ponerla a mano:

- **En todas las instancias:** ve a **Ajustes → Java y rendimiento** y cambia **Memoria para el juego** a **Manual**.
- **En una sola:** abre los ajustes de la instancia y escribe la **Memoria máxima (MB)**. 4 GB son 4096, 6 GB son 6144 y 8 GB son 8192.

## Cómo hacerlo en el launcher oficial

1. Abre **Instalaciones** y edita la que uses.
2. Pulsa **Más opciones**.
3. En **Argumentos de JVM**, cambia el número de `-Xmx2G`. Por ejemplo, `-Xmx4G` son 4 GB.

Cambia solo ese número y deja el resto como está.

## Cómo saber si te falta memoria

- El juego se cierra con el error `OutOfMemoryError`.
- Hay tirones cada pocos segundos, sobre todo al explorar.
- Al pulsar **F3**, el porcentaje de **Mem** (arriba a la derecha) sube casi al 100 % una y otra vez, y el juego se para al bajar.

Que ese porcentaje suba y baje es normal. El problema es que esté siempre cerca del máximo.

## Por qué no conviene pasarse

Windows, el navegador y Discord también necesitan memoria. Si el juego se queda con casi toda, el sistema usa el disco en su lugar y todo va más lento. Además, Java puede tardar más en limpiar una memoria muy grande, y eso también se nota como tirones.

Como regla, no le des al juego más de la mitad o el 60 % de la RAM de tu PC.

## Si los FPS siguen bajos

Los FPS suelen depender más de la tarjeta gráfica, del procesador y de los ajustes que de la memoria. Sigue la guía para [mejorar el rendimiento de Minecraft](/guias/mejorar-rendimiento-minecraft). Si juegas un modpack, mira también cómo [instalar modpacks de Modrinth](/guias/instalar-modpack-mrpack).

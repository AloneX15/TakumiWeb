Si Minecraft se cierra al abrirlo con mods, casi siempre es por una de estas causas: falta un mod necesario, hay un mod de otra versión o dos mods chocan entre sí. El propio juego suele decir cuál es.

## 1. Lee el error

En [Takumi Launcher](/descargas), abre la **Consola** de la instancia y busca las líneas con `ERROR` o `Caused by`. El nombre del mod que falla suele estar cerca.

También puedes mirar estos archivos en la carpeta de la instancia:

- `logs/latest.log`: todo lo que pasó en la última partida.
- `crash-reports`: un informe por cada cierre inesperado. No siempre se crea.

El «código de salida 1» solo indica que el juego terminó con un error. La causa está en el registro.

## 2. Busca tu mensaje

| Lo que aparece | Qué significa | Qué hacer |
| --- | --- | --- |
| `requires ... which is missing` | Falta un mod del que depende otro | Instala el que nombra el mensaje |
| `Incompatible mods found` | Hay versiones que no encajan | Actualiza o quita los mods de la lista |
| `Mixin apply failed` | Un mod choca con otro o con la versión del juego | Actualiza el mod que nombra y, si sigue, desactívalo |
| `OutOfMemoryError` | Falta memoria | Mira [cuánta RAM asignar](/guias/cuanta-ram-minecraft) |
| `UnsupportedClassVersionError` | Se usa un Java demasiado antiguo | Usa el Java automático del launcher |
| `GLFW error 65542` | Falla el controlador de la gráfica | Instala el controlador desde la web del fabricante |

## 3. Comprueba lo básico

1. Todos los mods son para la **misma versión** de Minecraft que la instancia.
2. Todos son para el **mismo cargador**. Un mod de Forge no funciona en Fabric. Tienes las diferencias en [Fabric, Forge, NeoForge o Quilt](/guias/fabric-forge-neoforge-quilt).
3. No hay dos copias del mismo mod.
4. No hay dos mods que hagan lo mismo, como Sodium y OptiFine.

En **Contenido**, pulsa **Buscar actualizaciones** para poner los mods al día.

## 4. Encuentra el mod culpable

Si el mensaje no lo aclara, ve por mitades:

1. Duplica la instancia para no arriesgar tus mundos.
2. En la copia, desactiva la mitad de los mods y abre el juego.
3. Si funciona, el problema está en la mitad desactivada. Si no, está en la otra.
4. Repite con la mitad que falla hasta quedarte con uno.

Con 64 mods basta con unas seis pruebas. Si al desactivar uno el juego pide otro, déjalos activados juntos.

## 5. Repara los archivos

Si falla incluso sin mods, puede haber un archivo dañado. En los ajustes de la instancia, pulsa **Reparar archivos**: el launcher comprueba el juego y descarga de nuevo lo que esté mal.

## Cómo pedir ayuda

Si sigue sin funcionar, escribe al autor del mod en su página oficial. Incluye la versión de Minecraft, el cargador, la lista de mods y el registro completo, que puedes copiar desde la **Consola**. Antes de publicarlo, quita tus datos personales, como tu nombre de usuario de Windows en las rutas.

¿Prefieres empezar de cero? Sigue la guía para [instalar mods en Minecraft](/guias/instalar-mods-minecraft).

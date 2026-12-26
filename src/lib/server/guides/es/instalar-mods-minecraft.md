Para jugar con mods en **Minecraft: Java Edition** necesitas tres cosas: un cargador de mods (*loader*), mods hechos para ese cargador y que todos sean para tu misma versión del juego. Takumi Launcher prepara las tres por ti.

## Antes de empezar

- Los mods de esta guía son para Minecraft: Java Edition. No funcionan en Bedrock (consolas, móviles y la app de Windows).
- Decide qué mods quieres **antes** de elegir la versión. No todos se actualizan al mismo ritmo, así que conviene usar una versión en la que estén todos.
- Necesitas [Takumi Launcher](/descargas) y una [cuenta gratuita de Takumi](/registro) para abrirlo.

## 1. Crea una instancia con cargador de mods

Una instancia es una instalación de Minecraft separada de las demás, con sus propios mundos, mods y ajustes. Si algo falla en una, las otras siguen igual.

1. Abre **Instancias** y pulsa **Nueva instancia**.
2. Elige la versión de Minecraft.
3. En **Cargador de mods**, elige Fabric, Quilt, Forge o NeoForge. Si no sabes cuál usar, mira la [comparativa de cargadores](/guias/fabric-forge-neoforge-quilt).
4. Deja la versión del cargador en «Última estable (recomendada)» y pulsa **Crear instancia**.

Con la opción Vanilla no se pueden instalar mods: hace falta un cargador.

## 2. Busca e instala los mods

1. Entra en **Contenido** dentro de la instancia.
2. Pulsa **Explorar Modrinth** y busca el mod por su nombre.
3. Pulsa **Instalar**.

El buscador solo enseña contenido compatible con la versión de tu instancia, y el launcher descarga también las **dependencias**, es decir, los otros mods que ese mod necesita para funcionar (por ejemplo, Fabric API). Los paquetes de recursos y los shaders se instalan igual, cada uno en su pestaña.

¿El mod no está en Modrinth? Descárgalo de la página oficial de su autor y copia el archivo `.jar` a la carpeta `mods` de la instancia. Evita las webs que vuelven a subir mods de otros: es una forma habitual de repartir malware.

## 3. Juega

Pulsa **Jugar**. La primera vez se descargan el juego, el cargador y el Java que necesita esa versión, así que tarda un poco más.

## Actualizar o quitar mods

En **Contenido**, el botón **Buscar actualizaciones** comprueba si hay versiones nuevas y **Actualizar todo** las instala. También puedes desactivar un mod sin borrarlo, que es la forma más rápida de saber si es el que está dando problemas.

## Si el juego se cierra al abrirlo

1. Abre la **Consola** de la instancia: el nombre del mod que falla suele aparecer cerca del error.
2. Comprueba que todos los mods son para el mismo cargador y la misma versión de Minecraft.
3. Desactiva la mitad de los mods y prueba. Si ya funciona, el problema está en la otra mitad: repite hasta dar con él.
4. Si sospechas de un archivo dañado, usa **Reparar archivos** en los ajustes de la instancia.

Tienes los errores más comunes explicados en [Minecraft se cierra con mods](/guias/minecraft-se-cierra-con-mods).

Haz una copia de tus mundos antes de añadir o quitar mods que cambien la generación del terreno o añadan bloques. Con **Duplicar instancia** tienes una copia completa, mundos incluidos.

Los **shaders** cambian la iluminación de Minecraft: sombras reales, agua con reflejos, cielos y niebla. En **Minecraft: Java Edition** necesitas dos cosas: un mod que los cargue, como **Iris**, y el paquete de shaders que más te guste.

## Antes de empezar

- Los shaders exigen mucho a la tarjeta gráfica. Con una gráfica integrada, empieza por uno ligero.
- Iris necesita un cargador de mods. Lo más sencillo es usar **Fabric**.
- Comprueba que Iris ya tiene versión para el Minecraft que quieres jugar. Cuando sale una versión nueva del juego puede tardar un tiempo.

## 1. Crea una instancia con Fabric

1. Abre [Takumi Launcher](/descargas), entra en **Instancias** y pulsa **Nueva instancia**.
2. Elige la versión de Minecraft y, en **Cargador de mods**, Fabric.
3. Pulsa **Crear instancia**.

Si ya tienes una con tus mundos, duplícala antes para probar sin riesgo.

## 2. Instala Iris

1. Entra en **Contenido** y pulsa **Explorar Modrinth**.
2. Busca **Iris** en la pestaña **Mods** y pulsa **Instalar**.

El launcher descarga también **Sodium**, el mod de rendimiento que Iris necesita. No instales OptiFine en la misma instancia: hace lo mismo y no es compatible con Sodium.

## 3. Elige un shader

En la misma pantalla, abre la pestaña **Shaders** y busca uno. Estos son conocidos y tienen varios niveles de calidad:

- **MakeUp - Ultra Fast**: pensado para equipos modestos.
- **Complementary Reimagined**: mantiene el estilo de Minecraft con mejor luz.
- **Complementary Unbound**: más realista que el anterior.
- **BSL Shaders**: luz cálida y colores suaves.

Si has descargado un shader de la página de su autor, copia el archivo `.zip` sin descomprimir a la carpeta `shaderpacks` de la instancia.

## 4. Actívalo dentro del juego

1. Pulsa **Jugar** y entra en un mundo.
2. Pulsa la tecla **O**, o ve a **Opciones → Gráficos → Paquetes de shaders**.
3. Elige el shader y aplica los cambios.

Con la tecla **K** los activas y desactivas para comparar.

## Si va lento

1. Baja el perfil de calidad en los ajustes del propio shader.
2. Reduce la **distancia de renderizado** a 8 o 10 chunks.
3. Baja la calidad de las sombras, que suelen ser lo que más pesa.
4. En un portátil con dos gráficas, activa **Usar la gráfica dedicada** en los ajustes del launcher.

Tienes más ideas en la guía para [mejorar el rendimiento de Minecraft](/guias/mejorar-rendimiento-minecraft).

## Si no se ve bien o no aparece

- **La pantalla se ve negra o con colores raros:** prueba otro shader y actualiza los controladores de la gráfica. En macOS algunos shaders no funcionan.
- **No sale el menú de shaders:** Iris no está instalado o está desactivado. Míralo en **Contenido**.
- **El juego se cierra al abrirlo:** sigue la guía de [errores de Minecraft con mods](/guias/minecraft-se-cierra-con-mods).

## ¿Se pueden usar en servidores?

En general sí: los shaders solo cambian lo que ves tú, y el servidor no necesita tenerlos. Aun así, respeta las normas de cada servidor sobre mods.

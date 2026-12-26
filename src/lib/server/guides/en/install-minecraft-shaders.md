**Shaders** change how Minecraft is lit: real shadows, water reflections, skies and fog. In **Minecraft: Java Edition** you need two things: a mod that loads them, such as **Iris**, and the shader pack you like best.

## Before you start

- Shaders are demanding on the graphics card. With integrated graphics, start with a light one.
- Iris needs a mod loader. **Fabric** is the simplest choice.
- Check that Iris already supports the Minecraft version you want to play. After a new game release it can take a while.

## 1. Create a Fabric instance

1. Open [Takumi Launcher](/en/descargas), go to **Instances** and click **New instance**.
2. Pick the Minecraft version and, under **Mod loader**, Fabric.
3. Click **Create instance**.

If you already have one with your worlds, duplicate it first so you can experiment safely.

## 2. Install Iris

1. Open **Content** and click **Browse Modrinth**.
2. Search for **Iris** in the **Mods** tab and click **Install**.

The launcher also downloads **Sodium**, the performance mod Iris needs. Do not install OptiFine in the same instance: it does the same job and does not work with Sodium.

## 3. Choose a shader

On the same screen, open the **Shaders** tab and search for one. These are well known and have several quality levels:

- **MakeUp - Ultra Fast**: made for modest computers.
- **Complementary Reimagined**: keeps the Minecraft look with better light.
- **Complementary Unbound**: more realistic than the previous one.
- **BSL Shaders**: warm light and soft colors.

If you downloaded a shader from its author’s page, copy the `.zip` file, without extracting it, into the instance’s `shaderpacks` folder.

## 4. Turn it on in the game

1. Click **Play** and open a world.
2. Press **O**, or go to **Options → Video Settings → Shader Packs**.
3. Pick the shader and apply the changes.

Press **K** to turn shaders on and off and compare.

## If it runs slowly

1. Lower the quality profile in the shader’s own settings.
2. Reduce **render distance** to 8 or 10 chunks.
3. Lower shadow quality, usually the heaviest setting.
4. On a laptop with two graphics cards, turn on **Use the dedicated graphics card** in the launcher’s settings.

There are more ideas in the guide to [improve Minecraft performance](/en/guias/improve-minecraft-performance).

## If it looks wrong or does not show up

- **Black screen or strange colors:** try another shader and update your graphics drivers. Some shaders do not work on macOS.
- **There is no shader menu:** Iris is not installed or is disabled. Check **Content**.
- **The game closes as it opens:** follow the guide to [Minecraft crashes with mods](/en/guias/fix-minecraft-crashes-with-mods).

## Can I use them on servers?

Usually yes: shaders only change what you see, and the server does not need them. Still, follow each server’s rules on mods.

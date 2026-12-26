To play with mods in **Minecraft: Java Edition** you need three things: a mod loader, mods made for that loader, and all of them for the same version of the game. Takumi Launcher sets up all three for you.

## Before you start

- The mods in this guide are for Minecraft: Java Edition. They do not work on Bedrock (consoles, phones and the Windows app).
- Decide which mods you want **before** choosing the version. Not all mods are updated at the same pace, so pick a version all of them support.
- You need [Takumi Launcher](/en/descargas) and a [free Takumi account](/en/registro) to open it.

## 1. Create an instance with a mod loader

An instance is a Minecraft installation kept apart from the others, with its own worlds, mods and settings. If something breaks in one, the others are untouched.

1. Open **Instances** and click **New instance**.
2. Pick the Minecraft version.
3. Under **Mod loader**, pick Fabric, Quilt, Forge or NeoForge. If you are not sure which, read the [mod loader comparison](/en/guias/fabric-vs-forge-vs-neoforge-vs-quilt).
4. Leave the loader version on “Latest stable (recommended)” and click **Create instance**.

Vanilla cannot load mods: you need a loader.

## 2. Find and install mods

1. Open the instance’s **Content**.
2. Click **Browse Modrinth** and search for the mod by name.
3. Click **Install**.

The search only shows content that works with your instance’s version, and the launcher also downloads the **dependencies**, the other mods a mod needs to work (for example, Fabric API). Resource packs and shaders are installed the same way, each in its own tab.

Is the mod not on Modrinth? Download it from its author’s official page and copy the `.jar` file into the instance’s `mods` folder. Avoid sites that re-upload other people’s mods: they are a common way to spread malware.

## 3. Play

Click **Play**. The first time, the game, the loader and the Java that version needs are downloaded, so it takes a little longer.

## Updating or removing mods

In **Content**, **Check for updates** looks for new versions and **Update all** installs them. You can also disable a mod without deleting it, which is the quickest way to find out whether it is the one causing trouble.

## If the game closes as it opens

1. Open the instance’s **Console**: the name of the failing mod usually appears near the error.
2. Check that every mod is for the same loader and the same Minecraft version.
3. Disable half of the mods and try again. If it works, the problem is in the other half: repeat until you find it.
4. If you suspect a damaged file, use **Repair files** in the instance settings.

The most common errors are explained in [Minecraft crashes with mods](/en/guias/fix-minecraft-crashes-with-mods).

Back up your worlds before adding or removing mods that change terrain generation or add blocks. **Duplicate instance** gives you a full copy, worlds included.

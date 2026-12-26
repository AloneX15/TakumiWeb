If Minecraft closes as it opens with mods, the cause is almost always one of these: a required mod is missing, a mod is for another version, or two mods conflict. The game itself usually tells you which.

## 1. Read the error

In [Takumi Launcher](/en/descargas), open the instance’s **Console** and look for lines with `ERROR` or `Caused by`. The name of the failing mod is usually nearby.

You can also check these in the instance’s folder:

- `logs/latest.log`: everything that happened in the last session.
- `crash-reports`: one report per crash. It is not always created.

“Exit code 1” only means that the game ended with an error. The cause is in the log.

## 2. Find your message

| What you see | What it means | What to do |
| --- | --- | --- |
| `requires ... which is missing` | A mod that another one depends on is missing | Install the one it names |
| `Incompatible mods found` | Some versions do not fit together | Update or remove the mods listed |
| `Mixin apply failed` | A mod conflicts with another one or with the game version | Update the mod it names and, if it still fails, disable it |
| `OutOfMemoryError` | Not enough memory | See [how much RAM to allocate](/en/guias/how-much-ram-minecraft) |
| `UnsupportedClassVersionError` | The Java in use is too old | Use the launcher’s automatic Java |
| `GLFW error 65542` | The graphics driver is failing | Install the driver from the manufacturer’s website |

## 3. Check the basics

1. Every mod is for the **same Minecraft version** as the instance.
2. Every mod is for the **same loader**. A Forge mod does not work on Fabric. See the differences in [Fabric vs Forge vs NeoForge vs Quilt](/en/guias/fabric-vs-forge-vs-neoforge-vs-quilt).
3. There are no two copies of the same mod.
4. There are no two mods doing the same job, such as Sodium and OptiFine.

In **Content**, click **Check for updates** to bring your mods up to date.

## 4. Find the mod to blame

If the message does not make it clear, work by halves:

1. Duplicate the instance so your worlds are safe.
2. In the copy, disable half of the mods and open the game.
3. If it works, the problem is in the disabled half. If not, it is in the other one.
4. Repeat with the failing half until one mod is left.

With 64 mods, about six tries are enough. If disabling one makes the game ask for it, keep those two enabled together.

## 5. Repair the files

If it fails even without mods, a file may be damaged. In the instance settings, click **Repair files**: the launcher checks the game and downloads again whatever is wrong.

## How to ask for help

If it still does not work, write to the mod’s author on its official page. Include the Minecraft version, the loader, the list of mods and the full log, which you can copy from the **Console**. Before posting it, remove personal details such as your Windows user name in the paths.

Would you rather start from scratch? Follow the guide to [install Minecraft mods](/en/guias/install-minecraft-mods).

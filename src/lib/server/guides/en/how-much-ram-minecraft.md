**Minecraft: Java Edition** without mods runs well with 2 to 4 GB of RAM. With mods, 4 to 6 GB is typical, and a large modpack may need 8 GB. Giving it more than it needs does not raise your FPS.

## Quick reference

| What you play | Memory for the game | Total RAM in the PC |
| --- | --- | --- |
| No mods | 2 to 4 GB | 8 GB |
| A few mods, or performance mods | 3 to 4 GB | 8 GB |
| Medium modpack | 4 to 6 GB | 16 GB |
| Large modpack | 6 to 8 GB | 16 GB |
| Huge modpack, or high-resolution textures | 8 to 10 GB | 16 GB or more |

These are starting points. If the modpack’s author recommends an amount, use theirs.

## How to allocate more RAM in Takumi Launcher

In [Takumi Launcher](/en/descargas) you do not have to do anything: the **Automatic** option works out the memory from your PC and each instance’s mods, and leaves enough for the system.

To set it yourself:

- **For every instance:** go to **Settings → Java and performance** and change **Game memory** to **Manual**.
- **For one instance:** open its settings and type the **Maximum memory (MB)**. 4 GB is 4096, 6 GB is 6144 and 8 GB is 8192.

## How to do it in the official launcher

1. Open **Installations** and edit the one you use.
2. Click **More options**.
3. In **JVM arguments**, change the number in `-Xmx2G`. For example, `-Xmx4G` is 4 GB.

Change only that number and leave the rest as it is.

## How to tell you are short of memory

- The game closes with an `OutOfMemoryError`.
- It stutters every few seconds, mostly while exploring.
- When you press **F3**, the **Mem** percentage (top right) keeps climbing to almost 100% and the game freezes as it drops.

It is normal for that percentage to go up and down. The problem is when it always sits near the maximum.

## Why more is not better

Windows, your browser and Discord need memory too. If the game takes almost all of it, the system falls back to the disk and everything slows down. Java can also take longer to clean up a very large heap, which shows up as stutter.

As a rule, do not give the game more than half, or 60%, of your PC’s RAM.

## If your FPS is still low

FPS usually depends more on the graphics card, the processor and your settings than on memory. Follow the guide to [improve Minecraft performance](/en/guias/improve-minecraft-performance). If you play a modpack, see also how to [install Modrinth modpacks](/en/guias/install-modrinth-modpacks).

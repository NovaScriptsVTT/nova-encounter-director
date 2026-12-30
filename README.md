# Nova Encounter Director (free, for Foundry VTT 14)

![A rope bridge cracks under a token while the GM panel lists who is on it](media/cover.jpg)

Your players step on the bridge. The bridge cracks. They look at you, and you have three buttons: Hold, Secure, Collapse.

This module turns a place on any map into a small encounter with a warning and a choice. No macros and no setup menus. You mark the bridge, press Arm and wait for somebody to walk on it.

https://github.com/user-attachments/assets/773ad3b0-d1e4-4fe0-ac27-473b5e98d80f

## Install

1. In Foundry, open **Add-on Modules** and press **Install Module**.
2. Paste this address and press Install:

   `https://github.com/NovaScriptsVTT/nova-encounter-director/releases/latest/download/module.json`
3. Switch on **Nova Encounter Director** in your world.
4. Press **Shift+E**, then **Create demo** at The Last Plank. Put a player character on the left bank, press **Arm**, and walk onto the bridge.

## How it works

| 1. Mark it | 2. Somebody steps on it | 3. You decide |
|---|---|---|
| ![The GM draws a box over the bridge](media/step-1.jpg) | ![The planks crack for everybody](media/step-2.jpg) | ![The planks are gone](media/step-3.jpg) |

Players see nothing until it happens. **Preview** and **Try it alone** play only on your screen. **Undo** takes back a step, and **Remove** takes away the marks and leaves the rest of your scene alone.

Three presets are included:

- **Collapsing Bridge**: the first step cracks it. Hold, secure or drop it.
- **Pressure Plate**: it clicks when you step on, and fires when the last one steps off.
- **Tripwire Alarm**: even a run straight through sets it off. Silence it, or let the camp wake up.

## What it does not do

It never moves a token, rolls dice, changes hit points or touches the turn order. It shows you who is on the bridge. What happens to them is your call, in your rules.

It asks before anything that could hit somebody, and it lists the names. If somebody moves while you read, the list is made again.

## Good to know

- Foundry VTT 14 only. Tested on 14.371 with D&D 5e 6.1.2 and Pathfinder 2e 8.7.2. It reads no game rules, so other systems should work, but I have not tried them.
- Your setups and secrets are kept in the browser of the GM, because Foundry sends world data to every player. Under **Diagnostics and backup** you can save them and load them on another computer.
- It has not been playtested with a live group yet. If you run it, tell me what broke.
- All limits are in [LIMITS.md](docs/LIMITS.md). The full guide is [GM-MANUAL.md](docs/GM-MANUAL.md), and [UNINSTALL.md](docs/UNINSTALL.md) shows how to take it out cleanly.

## The member editions

On [Patreon](https://www.patreon.com/cw/novascripts) there are two bigger packages. **Plus** has twelve more presets, a builder for your own encounters without code, and Rebind, which takes a finished encounter to another map. The **Director's Vault** adds fifteen more presets and a small adventure.

## Use

You may use and change these files for your own games, and show them to your players, also on streams. Please do not resell them or upload them somewhere else. Details: [Terms.md](Terms.md).

The maps, marks and sounds are made by scripts of this project. The code and texts were made with an AI assistant. Foundry VTT, D&D and Pathfinder belong to their owners, and this is not an official product.

Questions and bugs: [Discord](https://discord.gg/hVHTsyXhCC)

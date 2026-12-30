# Recovery and moving

## Where everything is

| What | Where |
|---|---|
| Marks on the scene | In your world, as tiles, drawings and walls that belong to the encounter |
| Setup, running step, solutions, history | In the browser of the GM, and in the browser of every other GM who was online |
| Demo scenes | In your world |
| Vault files | `Data/directors-vault/<version>` |

The private part is not in the world on purpose. A world is sent to every player.

## Another browser or computer

1. Old one: **Library → Diagnostics and backup → Save a backup**.
2. New one: **Load a backup**.

If another GM is online who has the records, they arrive by themselves.

## The browser data is gone and there is no backup

The marks are still on the scene, and the Director tells you so in **Run**: *encounter left marks here, but this browser has no record of it*. **Clear these marks** removes them. Then set the encounter up again. A door that was closed at that moment has to be opened by hand.

## An encounter is asleep

It needs a preset that is not loaded, for example because Plus is switched off. Nothing is lost. Switch Plus on or load the Vault again and it wakes up in the same step. **Clear its marks for now** cleans the scene until then.

## Update

1. Save a backup.
2. Reset encounters that are running.
3. Stop Foundry. Replace the contents of the module folders with the new version. Folder names stay the same.
4. Free and Plus must have the same version. If they do not fit, Plus says so and stays off.
5. Vault: unpack the new archive and press **Load the Director's Vault** again.

0.9.0 is the first version, so there are no older records to convert yet. If the Director finds records that it cannot read, or records from a newer version, it does not overwrite them: it puts them aside in the browser and starts with an empty list. Then load your backup.

## Something failed halfway

If one part of a change fails, the parts before it are taken back and you see a message. If that is not possible either, press **Reset** and look at the scene.

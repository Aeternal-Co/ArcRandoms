# Attachment compatibility review

Reviewed December 20, 2026 using each weapon's infobox on the Embark-supported ARC Raiders Wiki. The source pages identify muzzle, shotgun muzzle, underbarrel, stock and ammunition-specific magazine slots. The app retains one shared muzzle hardpoint and one shared magazine hardpoint, and separately checks muzzle family and magazine ammunition.

The mod-side whitelist and the weapon-side hardpoint must both allow a fit. Old mod lists incorrectly admitted Tempest stocks and Venator muzzles. The weapon infoboxes exclude those slots, so those relationships were removed. Osprey's documented underbarrel slot was added to its metadata; individual mods still require an explicit whitelist entry. A slot alone never invents a missing mod fit.

| Weapon         | Supported app hardpoints             | Reviewed source                                         |
| -------------- | ------------------------------------ | ------------------------------------------------------- |
| Ferro          | muzzle, underbarrel, stock           | [Weapon page](https://arcraiders.wiki/wiki/Ferro)       |
| Stitcher       | muzzle, underbarrel, magazine, stock | [Weapon page](https://arcraiders.wiki/wiki/Stitcher)    |
| Burletta       | muzzle, magazine                     | [Weapon page](https://arcraiders.wiki/wiki/Burletta)    |
| Anvil          | muzzle                               | [Weapon page](https://arcraiders.wiki/wiki/Anvil)       |
| Arpeggio       | muzzle, underbarrel, magazine, stock | [Weapon page](https://arcraiders.wiki/wiki/Arpeggio)    |
| Il Toro        | muzzle, underbarrel, magazine, stock | [Weapon page](https://arcraiders.wiki/wiki/Il_Toro)     |
| Venator        | underbarrel, magazine                | [Weapon page](https://arcraiders.wiki/wiki/Venator)     |
| Torrente       | muzzle, magazine, stock              | [Weapon page](https://arcraiders.wiki/wiki/Torrente)    |
| Osprey         | muzzle, underbarrel, magazine, stock | [Weapon page](https://arcraiders.wiki/wiki/Osprey)      |
| Renegade       | muzzle, magazine, stock              | [Weapon page](https://arcraiders.wiki/wiki/Renegade)    |
| Tempest        | muzzle, underbarrel, magazine        | [Weapon page](https://arcraiders.wiki/wiki/Tempest)     |
| Bettina        | muzzle, underbarrel, stock           | [Weapon page](https://arcraiders.wiki/wiki/Bettina)     |
| Bobcat         | muzzle, underbarrel, magazine, stock | [Weapon page](https://arcraiders.wiki/wiki/Bobcat)      |
| Vulcano        | muzzle, underbarrel, magazine, stock | [Weapon page](https://arcraiders.wiki/wiki/Vulcano)     |
| Hullcracker    | underbarrel, stock                   | [Weapon page](https://arcraiders.wiki/wiki/Hullcracker) |
| Jupiter        | None documented                      | [Weapon page](https://arcraiders.wiki/wiki/Jupiter)     |
| Equalizer      | None documented                      | [Weapon page](https://arcraiders.wiki/wiki/Equalizer)   |
| Aphelion Rifle | underbarrel, stock                   | [Weapon page](https://arcraiders.wiki/wiki/Aphelion)    |
| Bantam         | None documented                      | [Weapon page](https://arcraiders.wiki/wiki/Bantam)      |
| Canto          | muzzle, underbarrel, magazine, stock | [Weapon page](https://arcraiders.wiki/wiki/Canto)       |
| Dolabra        | None documented                      | [Weapon page](https://arcraiders.wiki/wiki/Dolabra)     |
| Hairpin        | magazine                             | [Weapon page](https://arcraiders.wiki/wiki/Hairpin)     |
| Kettle         | muzzle, underbarrel, magazine, stock | [Weapon page](https://arcraiders.wiki/wiki/Kettle)      |
| Rascal         | None documented                      | [Weapon page](https://arcraiders.wiki/wiki/Rascal)      |
| Rattler        | muzzle, underbarrel, stock           | [Weapon page](https://arcraiders.wiki/wiki/Rattler)     |
| Stiletto       | muzzle, underbarrel, stock           | [Weapon page](https://arcraiders.wiki/wiki/Stiletto)    |

The reviewed map is in src/lib/weapon-attachments.ts; the corrected development seed is src/lib/seed-items.json. A known weapon's reviewed hardpoints take precedence over stale or overridden weapon metadata. Paid kits and True Randomizer share this check. Custom presets mount only compatible selections, one per hardpoint, using the first compatible selection when multiple requested mods share a slot. Other experimental capacity, shield and ammunition combinations retain warnings.

Runtime cache restoration applies reviewed mounting metadata without discarding cached item prices or source timestamps. The upstream timestamps remain upstream timestamps; the review date belongs to this record. Run npm run db:seed:attachments to persist only mounting metadata and attachment compatibility rules, preserving prices, weights, source timestamps, kit policies and account records. The initial catalog must already be seeded. No private game API or automatic website scrape is used at runtime.

The general mod-slot reference is [Weapon Mods](https://arcraiders.wiki/wiki/Weapon_Mods). Some mod pages retain older compatibility lists, so positive mod whitelists are bounded by the reviewed weapon-side slots. This catalog is a reviewed snapshot and must be rechecked after game patches.

# Homepage randomizer artwork

The True Randomizer and Custom Randomizers homepage graphics use the existing, unmodified ARC Raiders item PNG files in `public/items/`, matching the paid-kit thumbnails. `src/components/home-randomizer-art.tsx` arranges these files in CSS over a simple grid background. Custom Randomizers additionally includes a basic gear-and-wrench symbol from the existing Lucide icon library, as requested. The symbol sits between the augment and Zipline, alongside all seven game item images. No generated raster illustrations are used.

- True Randomizer: Tempest, Venator, Vulcano, Looting Mk. 1, Combat Mk. 2, Tactical Mk. 3 (Defensive), Snap Hook, Jolt Mine, and Smoke Grenade.
- Custom Randomizers: Venator, Silencer II, Stable Stock II, Combat Mk. 2, Angled Grip II, Extended Medium Mag II, and Zipline.

Each file's original public source, retrieval date and item name are recorded in `public/items/manifest.json`. These are game item renderings cached from the documented MetaForge catalog; the files remain unchanged. See SOURCES.md for artwork provenance and the site's existing attribution.

Next.js Image serves responsive versions of the local files. The compositions are decorative for assistive technology, reserve a 3:2 aspect ratio, and stack above their text and actions on mobile. Gun and attachment images are arranged as a decorative selection rather than a preview of a guaranteed roll.

The earlier generated arsenal and gear-and-wrench images were removed from the homepage and public assets at the user's request.

The gear-and-wrench icon addition passed the production build and browser checks at 1440, 390 and 320px. All seven Custom Randomizers item images still loaded; the icon fit inside the artwork, there was no horizontal overflow or browser error, and the setup link worked. Desktop and mobile screenshots were visually reviewed.

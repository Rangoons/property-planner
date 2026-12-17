# Property Planner: Spec

Working name. Draft, 2026-12-16.

## 1. Summary

A browser app for planning a home and property in 3D that feels as simple as build mode in The Sims. Two people use it, one at a time, on a laptop.

The first job is planning a new kitchen layout and an addition to the house. Later it grows to cover the rest of the 10-acre property: fencing, a garage and outbuildings.

It is a vision board as much as a floor plan. Picking cabinet colors, countertops, paint and flooring matters more than exact measurements.

**The property:** about 10 acres. The house is built into a hill, with a basement that has its own door to the outside. There's a main floor with tall ceilings and a small attic. There is no second floor, but the app must not assume that.

## 2. Principles

- **Built for someone who isn't comfortable with design software.** If a feature would confuse someone who has only played The Sims, it's wrong.
- **Rough is fine.** Everything snaps to a grid. Sizes can be typed in but never have to be.
- **Finishes come first.** The color and material pickers are the most polished part of the app.
- **Everything can be undone.** Trying things must feel safe.
- **It runs locally.** There are no accounts and no server, and the app makes no network calls after it loads. Data lives in the browser and can be exported to a file.
- **It's all data.** Levels, plans and catalog items are lists. Nothing assumes a fixed number of floors or a single plan.

## 3. Scope

### Version 1
- Property setup from a satellite screenshot
- Building the house as it is today: rooms, walls, doors, windows, stairs, and multiple levels including a basement
- Plans: full copies of the house, such as "Today" and "New kitchen A", that you can switch between
- Finishes: wall paint, flooring, exterior siding and backsplash
- Kitchen: cabinets, countertops, appliances and sinks
- A small furniture catalog
- A 3D camera like The Sims', with walls up, cut away or down
- Autosave, undo and redo, and export and import

### Later (planned for in the design, not built yet)
- Roofs and the attic. The data model reserves a place for roof settings.
- Hillside terrain, so the basement's outside door shows
- Outdoor projects: fences with measured lengths, a garage, outbuildings, gardens, paths and trees. These are being built as the yard and decks (spec #24, ADR-0001): a third **Yard** tab, surfaces, fences, items, terrain and decks.
- Typing an address to load satellite imagery
- Inspiration photos pinned to rooms, cost estimates, and a first-person walk-through
- More than one project, and syncing between computers
- Automatic backups to a file in a folder you choose, such as iCloud Drive, using Chrome's file access

### Out of scope
- Construction drawings, permits and structural accuracy
- Real-time collaboration and user accounts

## 4. How it works

### 4.1 Screen layout

- **Top bar:** plan switcher, level switcher (up and down arrows with the level's name), undo and redo, and a menu with export, import, property setup and settings.
- **Bottom panel:** three mode tabs, **Build**, **Decorate** and **Yard** (see the yard spec, #24), and the catalog for the current mode. The catalog shows large thumbnails with labels, grouped by category.
- **Side panel:** appears when something is selected. It shows the item's name, size and options (colors and styles), and a delete button.
- **View buttons, always on screen:** rotate left and right, zoom in and out, top view, and wall mode (up, cutaway or down). Every camera action has a button, so nobody has to discover gestures.
- Labels use plain words like "Room" and "Paint", not "polygon" or "material".

### 4.2 First run: setting up the property

The app opens with a short step-by-step setup:

1. **Upload a satellite image** (PNG or JPG), for example a Google Earth screenshot of the property.
2. **Set the scale.** Click two points on the image and type the distance between them, for example the length of the house ("52 ft").
3. **Line the house up with the grid.** Rotate the image with a slider or by dragging until the house walls run along the grid lines, since walls are easiest to draw straight along the grid.
4. **Name the first plan** ("Today"). The setup then opens Build mode, with the image as the ground.

The image becomes the ground, sized using the scale. Beyond its edges the ground is plain grass color. The setup can be run again from the menu to replace or realign the image.

### 4.3 Camera

- Orbit, pan and zoom work with a mouse or a MacBook trackpad: pinch to zoom, two-finger drag to pan, and a modifier key plus drag (or the on-screen buttons) to rotate. It must be comfortable without a mouse.
- The zoom range runs from the whole property (about 800 ft across) down to a single kitchen.
- The camera rotates in 90° steps from keys and buttons, as in The Sims.
- **Top view:** looks straight down, for laying out rooms.
- **Wall modes:**
  - *Up:* walls at full height.
  - *Cutaway* (the default): walls between the camera and the room drop to a short stub.
  - *Down:* all walls are short.
- **Levels:** while you work on a level, the levels above it are hidden and the levels below are shown, optionally faded. Below ground level, the ground is hidden.
- **Switching plans keeps the camera where it is,** so flipping between "Today" and "New kitchen A" is an instant before-and-after.

### 4.4 Build mode

The tools are **Room**, **Wall**, **Doors**, **Windows**, **Openings**, **Stairs** and **Delete**. The default tool selects and moves things.

- **Room tool:** drag a rectangle to get four walls. It snaps to a 6" grid and shows the size while you drag.
- **Wall tool:** drag to draw a wall. Walls snap to the grid and to 0°, 45° and 90° angles, and connect to existing walls and corners.
- **Rooms are found automatically** from closed loops of walls, as in The Sims. Deleting the wall between two rooms merges them, and drawing a wall across a room splits it. When rooms merge or split, the larger piece keeps the name and finishes, and a piece split off keeps the floor.
- **Typing sizes:** select a rectangular room to type its width × length, or select a wall to type its length.
  - Room sizes are inside measurements, from wall face to wall face, as you'd measure with a tape.
  - Moving a shared wall resizes the room on the other side, and you see the change as you type.
- **Room labels** in top view show each room's name and area in sq ft. A plan summary shows the total area of each level and the difference from another plan.
- **Doors and windows** are dragged onto a wall, snap to it and slide along it. Their size can be typed.
  - Doors: interior, exterior, sliding glass, French (double), pocket and barn
  - Windows: single, double and picture. Bay windows come later.
  - Opening: a doorway with no door, for opening up a wall
- **Stairs:** a straight staircase placed on one level connects it to the level above and cuts a hole in that floor. Its width and direction can be changed. L- and U-shaped stairs come later.
- **Levels:** add a level above or below (a basement). Each level has a ceiling height, which defaults to 9 ft and can be raised for tall ceilings. A level's height off the ground is worked out from the levels below it.
- **Selecting:** click to select, drag to move, press R or a button to rotate, and press Delete or a button to remove.

### 4.5 Decorate mode

The catalog categories are **Paint**, **Floors**, **Siding**, **Kitchen** and **Furniture**.

- **Paint:** pick a color and click a wall. Every wall in that room is painted on the side facing the room. Hold a modifier key, or turn on "just this wall," to paint an accent wall.
- **Floors:** pick a material and click a room.
- **Siding:** pick a material and color and click an outside wall. The whole outside of that level changes, and "just this wall" is available here too. Outside wall faces are the ones that don't face any room. The house starts with vertical wood siding.
- **Kitchen:** cabinets, appliances, sinks and backsplash (see 4.6).
- **Furniture:** drag items in. They snap to walls and rotate in 90° steps, or 45° steps if you ask for them.

All pickers are grids of named swatches. There is no free-form color wheel in version 1.

### 4.6 Kitchen

The kitchen is the first real use, so it gets the most care.

- **Cabinets are generated in code, not loaded as 3D models,** so any size, door style and color works.
  - Types: base, upper, tall (pantry), corner base, sink base, drawer base, and island (a freestanding row of base cabinets).
  - Widths snap to 3" steps from 9" to 48".
  - Default sizes:
    - Base: 24" deep and 34.5" tall.
    - Upper: 12" deep, 30", 36" or 42" tall, hung 18" above the counter.
    - Tall: 84", 90" or 96".
    All sizes can be changed, but the defaults should look right untouched.
  - Options: door style (shaker, slab, raised panel, or glass-front uppers), color, hardware style (bar pull, knob or cup pull) and hardware finish (black, brass, nickel or chrome).
  - Cabinets snap against walls and each other to form **runs**. A color change applies to the whole kitchen by default. "Just this cabinet" covers cases like an island in a contrasting color.
- **Countertops** are generated over each run of base cabinets, with a 1" overhang at the front. Islands can have a seating overhang (12" by default). Each run has its own countertop material.
- **Appliances** sit in runs like cabinets: refrigerator, range, cooktop, wall oven, dishwasher, microwave and range hood. Each appliance says whether the countertop continues over it (a dishwasher) or stops (a range or refrigerator).
- **Sinks** are single or double basin and drop into a sink base. The faucet matches the hardware finish by default.
- **Backsplash:** the wall behind each countertop run gets a backsplash band. It's 18" high by default, or reaches up to the upper cabinets or range hood, and its material comes from the backsplash swatches.

### 4.7 Plans

- A **plan** is a complete copy of the house: levels, walls, rooms, doors and windows, items and finishes.
- "Duplicate plan" makes a copy you can change freely. Plans can be renamed and deleted, with a confirmation. "Today" is just the first plan and isn't treated specially in code.
- The satellite image and its alignment belong to the project, and all plans share them.
- To compare plans, switch between them from the top bar or with a keyboard shortcut. The camera stays where it is.

### 4.8 Saving

- **Autosave** writes to IndexedDB, the browser's larger built-in storage, shortly after every change. There is no save button.
- **Undo and redo** work with Cmd+Z and Cmd+Shift+Z and with on-screen buttons. They keep at least 100 steps and cover every edit, including finishes.
- **Export** writes the project to a single `.homeplan` file: JSON with the image embedded. **Import** reads one back and replaces the current project after a confirmation.
- The menu shows when the project was last exported, and the app gives a gentle reminder after a week, because browsers can clear a site's data.
- The app asks the browser for persistent storage (`navigator.storage.persist()`) on first run.

## 5. Look and feel

- The look is clean, softly lit and slightly simplified: simple shapes with realistic materials. Think of a tidy dollhouse, neither photorealistic nor cartoonish.
- **Colors must look right on screen,** because picking them is the point. That means correct color management (sRGB output and a linear workflow), neutral lighting, soft shadows, and an environment map for gentle reflections on counters and hardware.
- Textures for wood, tile, stone and siding come from free CC0 sources such as ambientCG or Poly Haven and are bundled with the app.
- Furniture comes from free CC0 model libraries or is built from simple shapes. Pick one style and use it everywhere.

## 6. Data model

**Units:** feet, stored as decimals. Sizes are shown in feet and inches (`12' 6"`). Typed sizes can be `12`, `12.5`, `12'6"`, `12' 6"` or `150"`.

**Coordinates:** plan positions are 2D (x, y) in feet on the ground. Height is in feet. Three.js treats y as up, so the plan's y maps to Three.js z, and that conversion lives in one place.

```ts
type Id = string; // nanoid
type Vec2 = { x: number; y: number };
type SwatchId = string; // e.g. 'paint.warm-white', 'floor.oak-light'

interface Project {
  schemaVersion: number;
  id: Id;
  name: string;
  site: Site;
  plans: Plan[];
  activePlanId: Id;
  lastExportedAt?: string;   // ISO date
}

interface Site {
  imageId: Id | null;        // image stored in IndexedDB; embedded in exports
  feetPerPixel: number;
  rotationDeg: number;       // rotation applied to the image
  offset: Vec2;              // image position in plan coordinates
}

interface Plan {
  id: Id;
  name: string;
  levels: Level[];           // ordered bottom to top
  groundLevelId: Id;         // the level at ground height; levels below it are underground
}

interface Level {
  id: Id;
  name: string;              // "Basement", "Main floor"
  ceilingHeight: number;     // ft, default 9
  floorThickness: number;    // ft, default 1
  corners: Corner[];
  walls: Wall[];
  rooms: Room[];             // found from walls; stored so names and finishes persist
  openings: Opening[];
  items: Item[];
  roof?: RoofSettings;       // reserved for later; not drawn in v1
}

interface Corner { id: Id; position: Vec2 }

interface Wall {
  id: Id;
  start: Id;                 // Corner id
  end: Id;                   // Corner id
  thickness: number;         // ft, default 0.5
  height?: number;           // overrides the level's ceilingHeight
  left: WallFinish;          // each face, relative to the start→end direction
  right: WallFinish;
}

interface WallFinish {
  paint?: SwatchId;
  siding?: SwatchId;
  backsplash?: SwatchId;
}

interface Room {
  id: Id;
  name: string;
  wallIds: Id[];             // the loop of walls around it
  floor: SwatchId;
}

interface Opening {
  id: Id;
  wallId: Id;
  kind: 'door' | 'window' | 'opening';
  style: string;             // catalog id, e.g. 'door.french'
  offset: number;            // ft from wall start to the opening's center
  width: number;
  height: number;
  sillHeight: number;        // 0 for doors
  flip?: boolean;            // which way a door swings
}

interface Item {
  id: Id;
  catalogId: string;         // e.g. 'cabinet.base', 'appliance.range', 'stairs.straight', 'furniture.sofa-3'
  position: Vec2;
  rotationDeg: number;
  elevation?: number;        // ft above the floor, e.g. upper cabinets
  size?: Partial<{ width: number; depth: number; height: number }>;
  options: Record<string, string>; // e.g. { doorStyle: 'shaker', color: 'cab.sage', hardware: 'bar-pull.brass' }
}

interface RoofSettings {}    // shape to be designed with roofs
```

Notes:
- **Finding rooms** (the closed loops in the wall layout) is a pure function with unit tests. It matches newly found rooms to stored rooms by overlap, so names and finishes survive edits.
- **Cabinet runs and countertops** are worked out from the items each time they're drawn, not stored. The one exception is choices made per run, such as countertop material, which are stored on the items in the run.
- **Stairs are items.** The floor hole on the level above is worked out from them.
- **Exported files must keep opening,** so `schemaVersion` and migration functions exist from day one.
- **The catalog** (doors, windows, cabinets, appliances, furniture and swatches) is static typed data in the codebase, not user data.

## 7. Tech

- **TypeScript** in strict mode, **React** and **Vite**
- **Three.js** through **@react-three/fiber** and **@react-three/drei**
- **An editor core inside a thin shell.** All domain logic lives in a framework-free TypeScript editor core with no React, Three.js, DOM or IndexedDB. Tool events, typed values and commands go in. Queries describing what to draw and show come out, along with export and import. The React and Three.js shell only turns pointer input into tool events (by raycasting) and draws the query output.
- **Zustand** bridges the core to React. **Undo and redo live in the core** (Immer patches or snapshots), so they can be tested.
- **IndexedDB** through a small wrapper library (idb or Dexie), behind a storage interface that has an in-memory version for tests
- **Two test seams:**
  - **Vitest** against the editor core, driven like a user session. This covers all behavior.
  - One **Playwright** smoke test against the production build served under the GitHub Pages path. It checks that the app loads, the 3D canvas appears and the console has no errors.
  - Typecheck, unit tests and the smoke test run in CI, and deploys happen only when they pass. How things look and feel is checked by hand.
- **Geometry:** walls are boxes split around doors and windows, so no boolean mesh operations are needed. Cabinets and countertops are built from boxes too.
- Everything runs in the browser, and the build is a static site.

### Hosting and browser

- **Chrome only.** Test in Chrome and don't spend effort on other browsers.
- **GitHub Pages,** deployed by a GitHub Actions workflow on every push to `main`. A project site is served under a path such as `https://<user>.github.io/property-planner/`, so Vite's `base` setting must match the repo name. The app has a single page, so no routing setup is needed.
- **Only the app's code is published.** Satellite images and plans stay in the browser and must never be committed: add `*.homeplan` and an image folder for test images to `.gitignore`. On a free GitHub account, Pages needs a public repo. If the code should stay private, Cloudflare Pages or Netlify host from a private repo for free.
- **The address must not change.** Browser data belongs to the exact address, so moving to a custom domain later would leave the saved project behind. Export before moving, then import at the new address.
- **Installable app (PWA):** include a web manifest and a service worker (for example with vite-plugin-pwa), so Chrome's "Install" puts the app in the Dock with its own window and it works offline. Installed apps are also more likely to be granted persistent storage.

## 8. Milestones

Each milestone ends with something usable.

1. **Ground:** project setup and GitHub Pages deployment, the 3D scene, camera and view buttons, the satellite image setup, autosave, and export and import.
2. **Walls and rooms:** the room and wall tools, grid snapping, finding rooms, typed sizes, top view, wall modes, and undo and redo.
3. **Levels, doors and windows:** adding levels (including a basement), ceiling heights, stairs, doors, windows and openings. By the end, the house as it is today can be built.
4. **Finishes:** paint, floors, siding, swatch sets, and tuning the lighting and color.
5. **Kitchen:** cabinets, runs, countertops, appliances, sinks and backsplash.
6. **Plans and furniture:** duplicating and switching plans, the plan area summary, the furniture catalog, making the app installable, and polishing the first-run setup.

## 9. Open questions

- **Art style:** a couple of reference screenshots would help pin down "tidy dollhouse."
- **Name** for the app.

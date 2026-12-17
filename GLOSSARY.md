# Property Planner

A Sims-style 3D planner for one home and the land around it, used to try out ideas for the house and the property before building them.

## Language

**Project**:
Everything saved for one property: its site and all its plans. There is one project at a time.

**Property**:
The real place being planned: the house, its land and everything on the land.
_Avoid_: lot, parcel

**Site**:
The satellite image of the property and how it is scaled and lined up with the grid. All plans share one site.
_Avoid_: map, background

**Plan**:
A complete, separately editable version of the property, the house and everything outside it, such as "Today" or "New kitchen A".
_Avoid_: scenario, option, version, design

### The house

**Wall**:
A wall of a building, drawn on a level. Rooms are found from walls, and doors and windows sit in them.
_Avoid_: using "wall" for anything outdoors; a rock wall is a fence

**Deck**:
An open wooden platform attached to the house, drawn on a level at that level's floor height and held up by posts down to the ground. It's part of the house, not the yard. In the code its height is the level's `elevation`, the height of the top of that level's floor, the same word `LevelView` uses (see **Ground height** for why that isn't the terrain's height).
_Avoid_: porch, patio (a patio is a surface), platform

**Decking**:
The boards a deck is surfaced with, chosen from the decking swatches such as cedar. The railing matches it unless given its own.
_Avoid_: deck material, boards

**Railing**:
The wooden barrier along a deck's open edges. It's on by default and can be switched off one edge at a time, such as where steps or a door open onto the deck. There is none along an edge against a wall.
_Avoid_: balustrade, fence (a fence stands in the yard)

**Deck steps**:
The stairs down from a deck's edge to the ground. Only where they stand and how wide they are is stored: how many steps there are comes from the drop between the deck and the ground where they land, so they follow the terrain. A deck on the ground needs none.
_Avoid_: stairs (those join levels inside the house), stoop

### The yard

**Yard**:
Everything a plan has outside its buildings: its fences, surfaces and outdoor items. It belongs to the plan, not to any level.
_Avoid_: garden (that's one use of the yard), exterior, landscape

**Fence**:
A barrier drawn as a line across the yard, whatever it's made of, such as a board fence or a dry-stacked stone wall.
_Avoid_: wall, border, edge

**Gate**:
An opening in a fence, placed and sized the way a door is in a wall.

**Gap**:
An opening in a stone wall with nothing in it, the outdoor counterpart of a doorway.

**Surface**:
A piece of ground covered with one material, such as a gravel driveway, a flagstone patio, garden soil or lawn. It's drawn as a shape, or as a path with a width.
_Avoid_: area (that means square footage), zone, region, patch

**Garden**:
A surface of garden soil that marks where things are grown. Raised beds can sit in it or anywhere else.
_Avoid_: garden plot, vegetable patch

**Item**:
Anything placed whole from the catalog, indoors or out: a cabinet, a sofa, a tree, a raised bed.
_Avoid_: object, asset, prop

**Terrain**:
The shape of the ground in a plan's yard: its hills and slopes, sculpted with brushes. Everything outdoors sits on it.
_Avoid_: landscape, topography

**Ground height**:
How high the terrain is at one point, in feet from the flat ground. Yard things never store it; they always take it from the terrain (ADR-0001).
_Avoid_: elevation, altitude

In code, `elevation` is not a terrain height: it is the height of a level's floor (`LevelView.elevation`, which a deck uses), or how far an item sits above its floor (`ItemView.elevation`, a rendering offset such as a hanging cabinet's).

### Using the app

**Mode**:
One of the three tabs along the bottom, **Build**, **Decorate** and **Yard**. Each offers its own tools and catalog. Choosing a tab starts from the Select tool, and leaving the Yard tab clears a selected fence, surface, gate or other yard thing.
_Avoid_: tab (in the code), view, screen

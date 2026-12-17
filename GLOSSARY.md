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
An open wooden platform attached to the house, drawn on a level at that level's floor height and held up by posts down to the ground. It's part of the house, not the yard.
_Avoid_: porch, patio (a patio is a surface), platform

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
_Avoid_: elevation (that's a height), landscape, topography

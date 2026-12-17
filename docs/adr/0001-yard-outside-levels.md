# The yard lives outside levels, and the terrain sets outdoor heights

Each plan has a yard, separate from its levels, holding its fences, surfaces, outdoor items and terrain. A level sits at one fixed height and the level switcher decides what can be seen and edited, but the outdoors follows a sculpted hill with no single height. So yard things store only a 2D position and always take their height from the terrain. That means the terrain can arrive after the rest of the yard without changing the data. Anything raised and attached to the house, such as a deck, belongs to a level instead: it sits at that level's floor height and moves with it, and only its posts and steps reach down to the terrain.

## Considered Options

- **Put outdoor things on the ground level.** Rejected: they would inherit the ground level's fixed height and be bound to the level switcher. They would also be hidden or uneditable while someone works on the basement, though the basement's outside door is the reason terrain exists.
- **Store an elevation on each outdoor thing.** Rejected: every terrain brush stroke would then have to rewrite the heights of everything under it, and the two could drift apart.

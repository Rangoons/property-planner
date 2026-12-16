import { describe, expect, it } from 'vitest';
import type { Vec2 } from './model';
import { click, drawRoom, placeItem, playSession, type SessionStep } from './testing/session';

const p = (x: number, y: number): Vec2 => ({ x, y });

describe('placing an item', () => {
  it('drops a catalog item where the pointer is released, snapped to the grid', () => {
    const query = playSession(placeItem('furniture.sofa', p(5.2, 4.9)));

    expect(query.items()).toEqual([
      expect.objectContaining({
        catalogId: 'furniture.sofa',
        name: 'Sofa',
        position: p(5, 5),
        rotationDeg: 0,
        width: 7,
        depth: 3,
        height: 2.75,
        options: { fabric: 'fabric.oatmeal', wood: 'wood.oak' },
      }),
    ]);
  });

  it('shows the item following the pointer before it is dropped', () => {
    const query = playSession([{ pickItem: 'furniture.armchair' }, { tool: { type: 'pointerMove', point: p(3.1, 2.2) } }]);

    expect(query.itemPreview()).toMatchObject({ catalogId: 'furniture.armchair', position: p(3, 2), rotationDeg: 0 });
    expect(query.items()).toEqual([]);
  });

  it('selects the new item and goes back to the select tool', () => {
    const query = playSession(placeItem('furniture.desk', p(2, 2)));

    const [item] = query.items();
    expect(query.selection()).toEqual({
      kind: 'item',
      id: item!.itemId,
      name: 'Desk',
      size: `4' 6" × 2'`,
      width: null,
      height: 2.5,
      heights: null,
    });
    expect(query.activeTool()).toBe('select');
    expect(query.itemPreview()).toBeNull();
  });

  it('keeps the new item selected when it was dropped with a click on the floor', () => {
    const query = playSession([
      { pickItem: 'furniture.desk' },
      { tool: { type: 'pointerMove', point: p(2, 2) } },
      { tool: { type: 'pointerDown', point: p(2, 2) } },
      { tool: { type: 'pointerUp', point: p(2, 2) } },
      // The same press and release, seen by the view as a click.
      click({ kind: 'ground' }),
    ]);

    expect(query.selection()).toMatchObject({ kind: 'item', name: 'Desk' });
    expect(playSession([...placeItem('furniture.desk', p(2, 2)), click({ kind: 'ground' })]).selection()).toBeNull();
  });

  it('places nothing for an unknown catalog id', () => {
    const query = playSession(placeItem('furniture.unicorn', p(2, 2)));

    expect(query.items()).toEqual([]);
  });
});

describe('snapping to a wall', () => {
  // A room with inside faces at x = 0.25 and 12.25, y = 0.25 and 10.25.
  const room: SessionStep[] = drawRoom(p(0, 0), p(12.5, 10.5));

  it('pulls an item near a wall flush against its inside face', () => {
    // A 3' deep sofa whose back lands 3" from the south wall's face.
    const query = playSession([...room, ...placeItem('furniture.sofa', p(6, 2.15))]);

    expect(query.items()[0]?.position).toEqual(p(6, 1.75));
  });

  it('uses the turned footprint when the item is rotated', () => {
    // Turned a quarter, the 7' × 3' sofa is 3' across, so its center sits 1.5' from the west face.
    const query = playSession([
      ...room,
      { pickItem: 'furniture.sofa' },
      { rotate: 90 },
      ...releaseAt(p(2, 5)),
    ]);

    expect(query.items()[0]).toMatchObject({ position: p(1.75, 5), rotationDeg: 90 });
  });

  it('leaves an item alone when no wall is near', () => {
    const query = playSession([...room, ...placeItem('furniture.armchair', p(6, 5))]);

    expect(query.items()[0]?.position).toEqual(p(6, 5));
  });

  it('does not pull items that stand free, such as rugs', () => {
    const query = playSession([...room, ...placeItem('furniture.rug', p(6, 3))]);

    expect(query.items()[0]?.position).toEqual(p(6, 3));
  });

  it('ignores a wall the item is not beside', () => {
    // Past the east end of the south wall.
    const query = playSession([...room, ...placeItem('furniture.armchair', p(20, -1.5))]);

    expect(query.items()[0]?.position).toEqual(p(20, -1.5));
  });
});

function releaseAt(point: Vec2): SessionStep[] {
  return [{ tool: { type: 'pointerMove', point } }, { tool: { type: 'pointerUp', point } }];
}

const selectFirstItem = (steps: SessionStep[]): SessionStep[] => {
  const id = playSession(steps).items()[0]!.itemId;
  return [...steps, click({ kind: 'ground' }), click({ kind: 'item', itemId: id })];
};

describe('rotating', () => {
  const placed = placeItem('furniture.sofa', p(10, 10));

  it('turns the selected item 90° at a time', () => {
    const query = playSession([...placed, { rotate: 90 }]);
    expect(query.items()[0]?.rotationDeg).toBe(90);

    const fourTimes = playSession([...placed, { rotate: 90 }, { rotate: 90 }, { rotate: 90 }, { rotate: 90 }]);
    expect(fourTimes.items()[0]?.rotationDeg).toBe(0);
  });

  it('turns 45° at a time with the modifier key', () => {
    const query = playSession([...placed, { rotate: 45 }, { rotate: 45 }, { rotate: 45 }]);

    expect(query.items()[0]?.rotationDeg).toBe(135);
  });

  it('turns the other way with a negative step', () => {
    const query = playSession([...placed, { rotate: -90 }]);

    expect(query.items()[0]?.rotationDeg).toBe(270);
  });

  it('turns an item picked by clicking it', () => {
    const query = playSession([...selectFirstItem(placed), { rotate: 90 }]);

    expect(query.items()[0]?.rotationDeg).toBe(90);
  });

  it('does nothing with nothing selected', () => {
    const query = playSession([...placed, click({ kind: 'ground' }), { rotate: 90 }]);

    expect(query.items()[0]?.rotationDeg).toBe(0);
  });
});

describe('moving', () => {
  const placed = placeItem('furniture.armchair', p(5, 5));
  const id = () => playSession(placed).items()[0]!.itemId;
  const grab = (at: Vec2): SessionStep => ({ tool: { type: 'pointerDown', point: at, target: { kind: 'item', itemId: id() } } });

  it('drags an item by where it was grabbed, snapped to the grid', () => {
    const query = playSession([...placed, grab(p(5.5, 5.5)), ...releaseAt(p(9.6, 3.4))]);

    expect(query.items()[0]?.position).toEqual(p(9, 3));
  });

  it('shows the item at the pointer while dragging, without changing the project yet', () => {
    const query = playSession([...placed, grab(p(5, 5)), { tool: { type: 'pointerMove', point: p(8, 8) } }]);

    expect(query.items()[0]?.position).toEqual(p(8, 8));
    expect(query.project().plans[0]!.levels[0]!.items[0]!.position).toEqual(p(5, 5));
  });

  it('selects the item it grabs', () => {
    const query = playSession([...placed, click({ kind: 'ground' }), grab(p(5, 5))]);

    expect(query.selection()).toMatchObject({ kind: 'item', id: id() });
  });

  it('reports a drag in progress, so the camera leaves the pointer alone', () => {
    expect(playSession([...placed, grab(p(5, 5))]).isDraggingItem()).toBe(true);
    expect(playSession([...placed, grab(p(5, 5)), ...releaseAt(p(6, 6))]).isDraggingItem()).toBe(false);
  });

  it('snaps against walls as it moves', () => {
    const inRoom: SessionStep[] = [...drawRoom(p(0, 0), p(12.5, 10.5)), ...placed];
    const itemId = playSession(inRoom).items()[0]!.itemId;

    const query = playSession([
      ...inRoom,
      { tool: { type: 'pointerDown', point: p(5, 5), target: { kind: 'item', itemId } } },
      ...releaseAt(p(5, 9)),
    ]);

    expect(query.items()[0]?.position).toEqual(p(5, 8.75));
  });

  it('makes one undo step for the whole drag', () => {
    const query = playSession([
      ...placed,
      grab(p(5, 5)),
      { tool: { type: 'pointerMove', point: p(6, 6) } },
      { tool: { type: 'pointerMove', point: p(7, 7) } },
      { tool: { type: 'pointerUp', point: p(7, 7) } },
      'undo',
    ]);

    expect(query.items()[0]?.position).toEqual(p(5, 5));
  });

  it('makes no undo step when released where it started', () => {
    const query = playSession([...placed, grab(p(5, 5)), ...releaseAt(p(5.1, 5.1)), 'undo']);

    expect(query.items()).toEqual([]);
  });
});

describe('deleting', () => {
  it('removes the selected item and clears the selection', () => {
    const query = playSession([...placeItem('furniture.desk', p(2, 2)), { command: { type: 'deleteSelection' } }]);

    expect(query.items()).toEqual([]);
    expect(query.selection()).toBeNull();
  });

  it('removes an item by id', () => {
    const placed = placeItem('furniture.desk', p(2, 2));
    const itemId = playSession(placed).items()[0]!.itemId;

    const query = playSession([...placed, ...placeItem('furniture.rug', p(9, 9)), { command: { type: 'deleteItem', itemId } }]);

    expect(query.items().map((i) => i.name)).toEqual(['Rug']);
  });
});

describe('undo and redo', () => {
  const placed = placeItem('furniture.sofa', p(10, 10));

  it('undoes and redoes placing', () => {
    expect(playSession([...placed, 'undo']).items()).toEqual([]);
    expect(playSession([...placed, 'undo', 'redo']).items()).toHaveLength(1);
  });

  it('undoes and redoes a rotation', () => {
    expect(playSession([...placed, { rotate: 90 }, 'undo']).items()[0]?.rotationDeg).toBe(0);
    expect(playSession([...placed, { rotate: 90 }, 'undo', 'redo']).items()[0]?.rotationDeg).toBe(90);
  });

  it('undoes and redoes deleting', () => {
    const deleted: SessionStep[] = [...placed, { command: { type: 'deleteSelection' } }];

    expect(playSession([...deleted, 'undo']).items()).toHaveLength(1);
    expect(playSession([...deleted, 'undo', 'redo']).items()).toEqual([]);
  });

  it('drops the selection when undo takes the item away', () => {
    expect(playSession([...placed, 'undo']).selection()).toBeNull();
  });
});

describe('items in plan copies', () => {
  it('changes only the active plan’s items', () => {
    const placed = placeItem('furniture.sofa', p(10, 10));
    const before = playSession(placed);
    const todayId = before.activePlan().id;
    const itemId = before.items()[0]!.itemId;

    const query = playSession([
      ...placed,
      { command: { type: 'duplicatePlan', planId: todayId } },
      { command: { type: 'rotateItem', itemId, byDeg: 90 } },
      { command: { type: 'moveItem', itemId, position: p(2, 2) } },
      ...placeItem('furniture.rug', p(5, 5)),
      { command: { type: 'deleteItem', itemId } },
      { command: { type: 'switchPlan', planId: todayId } },
    ]);

    expect(query.items()).toEqual([expect.objectContaining({ itemId, position: p(10, 10), rotationDeg: 0 })]);
  });
});

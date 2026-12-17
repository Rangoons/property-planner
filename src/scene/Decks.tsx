import type { ThreeEvent } from '@react-three/fiber';
import { Plane, Vector3 } from 'three';
import type { DeckEdge, DeckPost, DeckView } from '../core/decks';
import type { Id } from '../core/model';
import { toolEvent, useEditorQuery } from '../store';
import { fromScene, sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';

const SELECTED_TINT = '#8fb8f5';
/** Cedar, until decking can be picked. */
const DECKING = '#a8794f';
const POST = '#8a6a49';
const RAILING = '#b58b62';
/** Lifts the boards a hair above the level's floor, so they don't flicker against the grid. */
const DECK_LIFT = 0.01;
const POST_SIZE = 0.33;
const RAIL_SIZE = 0.2;
/** The deck's floor, in the group lifted to its level: where a grabbed deck is dragged. */
const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
const hit = new Vector3();

interface Props {
  levelId: Id;
  /** The level's floor height off the ground. */
  elevation: number;
  /** Only the current level's decks can be clicked, selected and dragged. */
  current: boolean;
  opacity: number;
}

/**
 * The decks of a level, in the group lifted to the level's floor: boards at
 * the floor height, posts down to the terrain and wood railing on every open edge.
 */
export function Decks({ levelId, elevation, current, opacity }: Props) {
  const decks = useEditorQuery((q) => q.decks(levelId), [levelId]);
  const selection = useEditorQuery((q) => (current ? q.selection() : null), [current]);
  const selecting = useEditorQuery((q) => current && q.activeTool() === 'select', [current]);
  return (
    <group>
      {decks.map((deck) => (
        <group key={deck.deckId}>
          {deck.pieces.map((piece) => (
            <mesh
              key={`${piece.rectId}-${piece.x0}-${piece.y0}-${piece.x1}-${piece.y1}`}
              position={toScene(
                { x: (piece.x0 + piece.x1) / 2, y: (piece.y0 + piece.y1) / 2 },
                DECK_LIFT - deck.thickness / 2,
              )}
              castShadow
              receiveShadow
              onPointerDown={selecting ? grab(deck, piece.rectId, elevation) : undefined}
              onClick={selecting ? pickOnClick(() => ({ kind: 'deck', deckId: deck.deckId, rectId: piece.rectId })) : undefined}
            >
              <boxGeometry args={[piece.x1 - piece.x0, deck.thickness, piece.y1 - piece.y0]} />
              <meshStandardMaterial
                color={selection?.kind === 'deck' && selection.rectId === piece.rectId ? SELECTED_TINT : DECKING}
                roughness={0.9}
                transparent={opacity < 1}
                opacity={opacity}
              />
            </mesh>
          ))}
          {deck.posts.map((post) => (
            <Post key={`${post.position.x},${post.position.y}`} post={post} elevation={elevation} opacity={opacity} />
          ))}
          {deck.edges
            .filter((edge) => edge.railing)
            .map((edge) => (
              <Railing key={edge.id} edge={edge} height={deck.railingHeight} opacity={opacity} />
            ))}
        </group>
      ))}
    </group>
  );
}

/** A post from the deck's underside down to the ground; `elevation` is lifted off to put the group's origin at the floor. */
function Post({ post, elevation, opacity }: { post: DeckPost; elevation: number; opacity: number }) {
  const top = post.top - elevation;
  const bottom = post.bottom - elevation;
  return (
    <mesh position={toScene(post.position, (top + bottom) / 2)} castShadow>
      <boxGeometry args={[POST_SIZE, post.height, POST_SIZE]} />
      <meshStandardMaterial color={POST} roughness={0.9} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
}

/** A top rail and a bottom rail along an edge, with a baluster at each end. */
function Railing({ edge, height, opacity }: { edge: DeckEdge; height: number; opacity: number }) {
  const center = { x: (edge.from.x + edge.to.x) / 2, y: (edge.from.y + edge.to.y) / 2 };
  const angle = Math.atan2(edge.to.y - edge.from.y, edge.to.x - edge.from.x);
  const material = <meshStandardMaterial color={RAILING} roughness={0.9} transparent={opacity < 1} opacity={opacity} />;
  return (
    <group position={toScene(center, DECK_LIFT)} rotation={[0, sceneYaw(angle), 0]}>
      <mesh position={[0, height, 0]} castShadow>
        <boxGeometry args={[edge.length, RAIL_SIZE, RAIL_SIZE]} />
        {material}
      </mesh>
      <mesh position={[0, height * 0.4, 0]}>
        <boxGeometry args={[edge.length, RAIL_SIZE / 2, RAIL_SIZE / 2]} />
        {material}
      </mesh>
      {[-edge.length / 2, edge.length / 2].map((x) => (
        <mesh key={x} position={[x, height / 2, 0]}>
          <boxGeometry args={[RAIL_SIZE, height, RAIL_SIZE]} />
          {material}
        </mesh>
      ))}
    </group>
  );
}

/** Pressing a board with the Select tool grabs the deck: the point is where the press lands on the level's floor, so the deck doesn't jump. */
function grab(deck: DeckView, rectId: Id, elevation: number) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    FLOOR.constant = -elevation;
    const point = e.ray.intersectPlane(FLOOR, hit) ? fromScene(hit) : fromScene(e.point);
    toolEvent({ type: 'pointerDown', point, target: { kind: 'deck', deckId: deck.deckId, rectId } });
  };
}

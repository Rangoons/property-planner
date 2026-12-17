import type { ThreeEvent } from '@react-three/fiber';
import { Plane, Vector3 } from 'three';
import type { DeckEdge, DeckPost, DeckView } from '../core/decks';
import { railingRuns, type DeckStepsView } from '../core/deckSteps';
import type { Id } from '../core/model';
import { toolEvent, useEditorQuery } from '../store';
import { fromScene, sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';
import { swatchById } from '../core/swatches';

const SELECTED_TINT = '#8fb8f5';
/** Posts and the underside stay plain wood whatever the decking is. */
const POST = '#8a6a49';
/** How wide a strip along an edge is, for clicking its railing (or the place it could go). */
const EDGE_HIT_WIDTH = 1;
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
  // Clicking decking with the Floors tool puts it on the deck, or on its railing.
  const flooring = useEditorQuery((q) => current && q.activeTool() === 'floor', [current]);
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
              onClick={selecting || flooring ? pickOnClick(() => ({ kind: 'deck', deckId: deck.deckId, rectId: piece.rectId })) : undefined}
            >
              <boxGeometry args={[piece.x1 - piece.x0, deck.thickness, piece.y1 - piece.y0]} />
              <meshStandardMaterial
                color={selection?.kind === 'deck' && selection.rectId === piece.rectId ? SELECTED_TINT : colorOf(deck.decking)}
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
            .flatMap((edge) => runsOf(edge))
            .map((run) => (
              <Railing
                key={`${run.id}@${run.from.x},${run.from.y}`}
                edge={run}
                height={deck.railingHeight}
                color={selection?.kind === 'deckEdge' && selection.edgeId === run.id ? SELECTED_TINT : colorOf(deck.railing)}
                opacity={opacity}
              />
            ))}
          {deck.steps.map((steps) => (
            <Steps
              key={steps.stepsId}
              steps={steps}
              elevation={elevation}
              color={selection?.kind === 'deckSteps' && selection.id === steps.stepsId ? SELECTED_TINT : colorOf(deck.decking)}
              selecting={selecting}
              opacity={opacity}
            />
          ))}
          {(selecting || flooring) &&
            deck.edges
              .filter((edge) => !edge.againstWall && (selecting || edge.railing))
              .map((edge) => (
                <EdgeStrip
                  key={edge.id}
                  edge={edge}
                  deckId={deck.deckId}
                  selected={selection?.kind === 'deckEdge' && selection.edgeId === edge.id}
                />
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

/** The stretches of an edge's railing, as edges of their own: the steps' gaps are left out. */
function runsOf(edge: DeckEdge): DeckEdge[] {
  const along = { x: (edge.to.x - edge.from.x) / edge.length, y: (edge.to.y - edge.from.y) / edge.length };
  const at = (feet: number) => ({ x: edge.from.x + along.x * feet, y: edge.from.y + along.y * feet });
  return railingRuns(edge).map((run) => ({ ...edge, from: at(run.from), to: at(run.to), length: run.to - run.from }));
}

/**
 * Steps down from the deck edge: solid treads, each from its own height down
 * to the ground where the steps land. The group's x axis runs away from the deck.
 */
function Steps({ steps, elevation, color, selecting, opacity }: { steps: DeckStepsView; elevation: number; color: string; selecting: boolean; opacity: number }) {
  const angle = Math.atan2(steps.outward.y, steps.outward.x);
  const treads = Array.from({ length: Math.max(steps.risers - 1, 0) }, (_, i) => i + 1);
  const select = pickOnClick(() => ({ kind: 'deckSteps', deckId: steps.deckId, stepsId: steps.stepsId }));
  const press = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    FLOOR.constant = -elevation;
    const point = e.ray.intersectPlane(FLOOR, hit) ? fromScene(hit) : fromScene(e.point);
    toolEvent({ type: 'pointerDown', point, target: { kind: 'deckSteps', deckId: steps.deckId, stepsId: steps.stepsId } });
  };
  return (
    <group position={toScene(steps.center, DECK_LIFT)} rotation={[0, sceneYaw(angle), 0]}>
      {treads.map((i) => {
        const top = -i * steps.riserHeight;
        const bottom = steps.landingHeight - steps.elevation;
        return (
          <mesh
            key={i}
            position={[(i - 0.5) * steps.treadDepth, (top + bottom) / 2, 0]}
            castShadow
            receiveShadow
            onPointerDown={selecting ? press : undefined}
            onClick={selecting ? select : undefined}
          >
            <boxGeometry args={[steps.treadDepth, top - bottom, steps.width]} />
            <meshStandardMaterial color={color} roughness={0.9} transparent={opacity < 1} opacity={opacity} />
          </mesh>
        );
      })}
    </group>
  );
}

/** A top rail and a bottom rail along an edge, with a baluster at each end. */
function Railing({ edge, height, color, opacity }: { edge: DeckEdge; height: number; color: string; opacity: number }) {
  const center = { x: (edge.from.x + edge.to.x) / 2, y: (edge.from.y + edge.to.y) / 2 };
  const angle = Math.atan2(edge.to.y - edge.from.y, edge.to.x - edge.from.x);
  const material = <meshStandardMaterial color={color} roughness={0.9} transparent={opacity < 1} opacity={opacity} />;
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

/** A swatch's color, for the boards and the railing. */
const colorOf = (swatchId: string) => swatchById(swatchId)?.color ?? '#a8794f';

/**
 * An invisible strip along a deck edge to click: it selects the edge, so
 * its railing can be switched off or back on, and takes decking for the
 * railing. It is faintly shown while selected, which also marks an edge whose railing is off.
 */
function EdgeStrip({ edge, deckId, selected }: { edge: DeckEdge; deckId: Id; selected: boolean }) {
  const center = { x: (edge.from.x + edge.to.x) / 2, y: (edge.from.y + edge.to.y) / 2 };
  const angle = Math.atan2(edge.to.y - edge.from.y, edge.to.x - edge.from.x);
  return (
    <mesh
      position={toScene(center, DECK_LIFT + 0.05)}
      rotation={[0, sceneYaw(angle), 0]}
      onClick={pickOnClick(() => ({ kind: 'deckEdge', deckId, edgeId: edge.id }))}
      visible={selected}
    >
      <boxGeometry args={[edge.length, 0.05, EDGE_HIT_WIDTH]} />
      <meshBasicMaterial color={SELECTED_TINT} transparent opacity={0.6} />
    </mesh>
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

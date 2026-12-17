import type { ShownLevel } from '../core/editor';
import { useEditorQuery } from '../store';
import { Backsplashes } from './Backsplashes';
import { Countertops } from './Countertops';
import { Decks } from './Decks';
import { useFadeLowerLevels } from './levelFadeStore';
import { Items } from './Items';
import { Openings } from './Openings';
import { RoomFloors } from './RoomFloors';
import { RoomLabels } from './RoomLabels';
import { Walls } from './Walls';

/** How see-through the levels below the current one are drawn, when faded. */
const FADED_OPACITY = 0.35;

/**
 * The current level and the levels below it, each lifted to its height off
 * the ground. Levels above the current one are hidden; only the current one
 * can be clicked.
 */
export function Levels() {
  const levels = useEditorQuery((q) => q.shownLevels());
  const fade = useFadeLowerLevels();
  return (
    <>
      {levels.map((level) => (
        <LevelContents key={level.id} level={level} opacity={level.current || !fade ? 1 : FADED_OPACITY} />
      ))}
    </>
  );
}

function LevelContents({ level, opacity }: { level: ShownLevel; opacity: number }) {
  return (
    <group position={[0, level.elevation, 0]}>
      <RoomFloors levelId={level.id} floorThickness={level.floorThickness} current={level.current} opacity={opacity} />
      <Walls levelId={level.id} current={level.current} opacity={opacity} />
      <Decks levelId={level.id} elevation={level.elevation} current={level.current} opacity={opacity} />
      <Items levelId={level.id} elevation={level.elevation} current={level.current} opacity={opacity} />
      <Countertops levelId={level.id} current={level.current} opacity={opacity} />
      <Backsplashes levelId={level.id} current={level.current} opacity={opacity} />
      <Openings levelId={level.id} current={level.current} opacity={opacity} />
      {level.current && <RoomLabels />}
    </group>
  );
}

/** Lifts its children to the current level's floor: tool previews and the drawing plane. */
export function OnCurrentLevel({ children }: { children: React.ReactNode }) {
  const elevation = useEditorQuery((q) => q.shownLevels().find((l) => l.current)?.elevation ?? 0);
  return <group position={[0, elevation, 0]}>{children}</group>;
}

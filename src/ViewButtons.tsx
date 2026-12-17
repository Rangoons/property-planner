import type { ReactNode } from 'react';
import type { WallMode } from './core/walls';
import { setSatelliteShown, useEditorQuery } from './store';
import { cameraActions, useIsTopView } from './scene/cameraStore';
import { setWallMode, useWallMode } from './scene/wallModeStore';

// Every camera action has a button, so nobody has to discover gestures
// (SPEC.md §4.1). The wall-mode buttons sit in a second row.

const icon = (path: ReactNode) => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {path}
  </svg>
);

const icons = {
  rotateLeft: icon(<><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 3v6h6" /></>),
  rotateRight: icon(<><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 3v6h-6" /></>),
  zoomIn: icon(<><circle cx="11" cy="11" r="7" /><path d="M21 21l-5-5M8 11h6M11 8v6" /></>),
  zoomOut: icon(<><circle cx="11" cy="11" r="7" /><path d="M21 21l-5-5M8 11h6" /></>),
  topView: icon(<><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 12h16M12 4v16" /></>),
  wallsUp: icon(<><path d="M3 21h18" /><rect x="5" y="5" width="14" height="16" /><path d="M5 10h14M5 15h14M12 5v5M9 10v5M15 10v5M12 15v6" /></>),
  wallsCutaway: icon(<><path d="M3 21h18" /><path d="M5 21V5h14v16" /><path d="M5 17l14-8" /></>),
  wallsDown: icon(<><path d="M3 21h18" /><rect x="5" y="17" width="14" height="4" /></>),
  satellite: icon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>),
  view3d: icon(<><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></>),
};

function ViewButton(props: {
  label: string;
  hint: string;
  icon: ReactNode;
  onClick: () => void;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className="view-button"
      title={props.hint}
      aria-pressed={props.pressed}
      onClick={props.onClick}
    >
      {props.icon}
      <span>{props.label}</span>
    </button>
  );
}

const WALL_MODES: { mode: WallMode; label: string; hint: string; icon: ReactNode }[] = [
  { mode: 'up', label: 'Walls up', hint: 'Show walls at full height', icon: icons.wallsUp },
  { mode: 'cutaway', label: 'Cutaway', hint: 'Drop the walls in front of each room', icon: icons.wallsCutaway },
  { mode: 'down', label: 'Walls down', hint: 'Drop every wall to a short stub', icon: icons.wallsDown },
];

export function ViewButtons() {
  const topView = useIsTopView();
  const wallMode = useWallMode();
  const hasImage = useEditorQuery((q) => q.groundImage() !== null);
  const satelliteShown = useEditorQuery((q) => q.satelliteShown());
  return (
    <div className="view-buttons" role="toolbar" aria-label="View">
      <div className="view-button-row">
        <ViewButton label="Turn left" hint="Turn left (Q or ,)" icon={icons.rotateLeft} onClick={cameraActions.rotateLeft} />
        <ViewButton label="Turn right" hint="Turn right (E or .)" icon={icons.rotateRight} onClick={cameraActions.rotateRight} />
        <ViewButton label="Zoom in" hint="Zoom in (+)" icon={icons.zoomIn} onClick={cameraActions.zoomIn} />
        <ViewButton label="Zoom out" hint="Zoom out (-)" icon={icons.zoomOut} onClick={cameraActions.zoomOut} />
        <ViewButton
          label={topView ? '3D view' : 'Top view'}
          hint={topView ? 'Back to the 3D view (T)' : 'Look straight down (T)'}
          icon={topView ? icons.view3d : icons.topView}
          pressed={topView}
          onClick={cameraActions.toggleTopView}
        />
      </div>
      <div className="view-button-row" role="group" aria-label="Walls">
        {WALL_MODES.map((option) => (
          <ViewButton
            key={option.mode}
            label={option.label}
            hint={option.hint}
            icon={option.icon}
            pressed={wallMode === option.mode}
            onClick={() => setWallMode(option.mode)}
          />
        ))}
      </div>
      {hasImage && (
        <div className="view-button-row" role="group" aria-label="Ground">
          <ViewButton
            label="Satellite"
            hint={satelliteShown ? 'Hide the satellite image (plain grass)' : 'Show the satellite image'}
            icon={icons.satellite}
            pressed={satelliteShown}
            onClick={() => setSatelliteShown(!satelliteShown)}
          />
        </div>
      )}
    </div>
  );
}

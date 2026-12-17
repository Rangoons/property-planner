import { nanoid } from 'nanoid';
import { useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import type { SetupView } from '../core/editor';
import type { SetupStep } from '../core/setup';
import { dispatch, storeImage, typeValue, useEditorQuery, useImageUrl } from '../store';

const INSTRUCTIONS: Record<SetupStep, string> = {
  image: 'Upload a satellite screenshot of your property, such as one from Google Earth.',
  scale: 'Click two points on the image, then type how many feet apart they are.',
  rotate: 'Turn the image until the walls of the house run along the grid lines.',
  name: 'Name your first plan. It is the house as it is today.',
};

/** The step-by-step property setup. Shown while the core has it open. */
export function PropertySetup() {
  const setup = useEditorQuery((q) => q.setup());
  const url = useImageUrl(setup?.imageId ?? null);
  if (!setup) return null;

  const firstRun = setup.steps.includes('name');

  return (
    <div className="setup-backdrop">
      <section className="setup" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        <header className="setup-header">
          <h2 id="setup-title">Property setup</h2>
          <span className="setup-progress">
            Step {setup.stepIndex + 1} of {setup.steps.length}
          </span>
        </header>
        <p className="setup-instruction">{INSTRUCTIONS[setup.step]}</p>

        <div className="setup-body">
          {setup.step === 'image' && <ImageStep url={url} />}
          {setup.step === 'scale' && <ScaleStep setup={setup} url={url} />}
          {setup.step === 'rotate' && <RotateStep setup={setup} url={url} />}
          {setup.step === 'name' && <NameStep setup={setup} />}
        </div>

        <footer className="setup-footer">
          <button type="button" className="link-button" onClick={() => dispatch({ type: 'cancelSetup' })}>
            {firstRun ? 'Skip for now' : 'Cancel'}
          </button>
          <span className="spacer" />
          <button type="button" disabled={!setup.canGoBack} onClick={() => dispatch({ type: 'setupBack' })}>
            Back
          </button>
          <button
            type="button"
            className="primary"
            disabled={!setup.canGoNext}
            onClick={() => dispatch({ type: 'setupNext' })}
          >
            {setup.isLastStep ? 'Done' : 'Next'}
          </button>
        </footer>
      </section>
    </div>
  );
}

function ImageStep({ url }: { url: string | null }) {
  const [error, setError] = useState<string | null>(null);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      setError('Please choose a PNG or JPG image.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const { width, height } = bitmap;
      bitmap.close();
      const imageId = nanoid();
      await storeImage(imageId, file);
      setError(null);
      dispatch({ type: 'setupImage', imageId, width, height });
    } catch {
      setError('That image could not be opened. Please try another.');
    }
  };

  return (
    <div className="image-step">
      {url && <img className="setup-preview" src={url} alt="Your satellite image" />}
      <label className="upload-button">
        {url ? 'Choose a different image' : 'Choose an image'}
        <input type="file" accept="image/png,image/jpeg" onChange={upload} hidden />
      </label>
      {error && <p className="setup-error">{error}</p>}
    </div>
  );
}

function ScaleStep({ setup, url }: { setup: SetupView; url: string | null }) {
  const [distance, setDistance] = useState(() => (setup.distanceFeet === null ? '' : String(setup.distanceFeet)));
  const size = setup.imageSize;
  if (!url || !size) return null;

  const click = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    dispatch({
      type: 'placeScalePoint',
      point: {
        x: ((event.clientX - rect.left) / rect.width) * size.width,
        y: ((event.clientY - rect.top) / rect.height) * size.height,
      },
    });
  };

  const [a, b] = setup.scalePoints;
  const dot = Math.max(size.width, size.height) / 120;

  return (
    <div className="scale-step">
      <div className="image-frame clickable" onPointerDown={click}>
        <img src={url} alt="Your satellite image" draggable={false} />
        <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none">
          {a && b && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="scale-line" />}
          {setup.scalePoints.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={dot} className="scale-point" />
          ))}
        </svg>
      </div>
      {setup.kept && setup.scalePoints.length === 0 && (
        <p className="setup-hint">The current scale is kept unless you click two new points.</p>
      )}
      <label className="field">
        Distance between the points
        <input
          type="text"
          inputMode="decimal"
          placeholder="52"
          value={distance}
          disabled={setup.scalePoints.length < 2}
          onChange={(event) => {
            setDistance(event.target.value);
            typeValue(event.target.value);
          }}
        />
        <span>feet</span>
      </label>
    </div>
  );
}

function RotateStep({ setup, url }: { setup: SetupView; url: string | null }) {
  const drag = useRef<{ startAngle: number; startRotation: number } | null>(null);
  if (!url) return null;

  const pointerAngle = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    // Screen y points down, so this angle grows clockwise, like the site's.
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  };
  const rotateTo = (rotationDeg: number) => dispatch({ type: 'setSetupRotation', rotationDeg });

  return (
    <div className="rotate-step">
      <div
        className="image-frame rotatable"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { startAngle: pointerAngle(event), startRotation: setup.rotationDeg };
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          const turned = pointerAngle(event) - drag.current.startAngle;
          rotateTo(Math.round((drag.current.startRotation + turned) * 2) / 2);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <img
          src={url}
          alt="Your satellite image"
          draggable={false}
          style={{ transform: `rotate(${setup.rotationDeg}deg)` }}
        />
        <div className="grid-overlay" />
      </div>
      <label className="field">
        Turn
        <input
          type="range"
          min={-180}
          max={180}
          step={0.5}
          value={setup.rotationDeg}
          onChange={(event) => rotateTo(Number(event.target.value))}
        />
        <span className="rotation-value">{setup.rotationDeg}°</span>
      </label>
    </div>
  );
}

function NameStep({ setup }: { setup: SetupView }) {
  return (
    <label className="field">
      Plan name
      <input
        type="text"
        value={setup.planName}
        autoFocus
        onChange={(event) => dispatch({ type: 'setSetupPlanName', name: event.target.value })}
      />
    </label>
  );
}

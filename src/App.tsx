import { Scene } from './scene/Scene';
import { useEditorQuery } from './store';

export function App() {
  const planName = useEditorQuery((q) => q.activePlan().name);
  const levelName = useEditorQuery((q) => q.groundLevel().name);

  return (
    <div className="app">
      <header className="top-bar">
        {planName} · {levelName}
      </header>
      <Scene />
    </div>
  );
}

import { Scene } from './scene/Scene';
import { BottomPanel } from './ui/BottomPanel';
import { TopBar } from './ui/TopBar';

export function App() {
  return (
    <div className="app">
      <TopBar />
      <Scene />
      <BottomPanel />
    </div>
  );
}

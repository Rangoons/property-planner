import { Scene } from './scene/Scene';
import { PropertySetup } from './setup/PropertySetup';
import { TopBar } from './TopBar';

export function App() {
  return (
    <div className="app">
      <TopBar />
      <Scene />
      <PropertySetup />
    </div>
  );
}

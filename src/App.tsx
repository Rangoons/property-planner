import { Scene } from './scene/Scene';
import { PropertySetup } from './setup/PropertySetup';
import { TopBar } from './TopBar';
import { ViewButtons } from './ViewButtons';

export function App() {
  return (
    <div className="app">
      <TopBar />
      <Scene />
      <ViewButtons />
      <PropertySetup />
    </div>
  );
}

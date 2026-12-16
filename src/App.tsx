import { Scene } from './scene/Scene';
import { PropertySetup } from './setup/PropertySetup';
import { BottomPanel } from './ui/BottomPanel';
import { ExportReminder } from './ui/ExportReminder';
import { TopBar } from './ui/TopBar';
import { ViewButtons } from './ViewButtons';

export function App() {
  return (
    <div className="app">
      <TopBar />
      <Scene />
      <ViewButtons />
      <BottomPanel />
      <ExportReminder />
      <PropertySetup />
    </div>
  );
}

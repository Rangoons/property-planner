import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { startEditor } from './store';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');
const root = createRoot(container);

function StartupError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" style={{ padding: 24, maxWidth: 480, margin: '10vh auto', fontFamily: 'sans-serif' }}>
      <h1>Your saved project could not be opened</h1>
      <p>{message}</p>
      <p>Nothing has been changed or overwritten.</p>
      <button onClick={retry}>Try again</button>
    </div>
  );
}

function start(): void {
  startEditor().then(
    () => {
      root.render(
        <StrictMode>
          <App />
        </StrictMode>,
      );
    },
    (error: unknown) => {
      console.error('Could not open the saved project', error);
      const message = error instanceof Error ? error.message : 'Something went wrong.';
      root.render(<StartupError message={message} retry={start} />);
    },
  );
}

start();

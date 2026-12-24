import { createRoot } from 'react-dom/client';
import { App } from './App';
import { getGame } from './store/game';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Handy for debugging in the console during development only.
if (import.meta.env.DEV) (window as unknown as { __state: typeof getGame }).__state = getGame;

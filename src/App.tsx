import { useEffect, useState } from 'react';
import { PhaserGame } from './game/PhaserGame';
import { startLoop } from './store/game';
import { startAutosave, startGame } from './store/save';
import { ui } from './store/ui';
import { Inspector } from './ui/Inspector';
import { CameraControls, Checklist, HintBar, Toasts } from './ui/Overlay';
import { SideMenu } from './ui/SideMenu';
import { TitleScreen } from './ui/TitleScreen';
import { TopBar } from './ui/TopBar';

function Game() {
  const panelOpen = ui.use((u) => !!u.panel);
  const hintShown = ui.use((u) => u.tool.kind !== 'idle');
  useEffect(() => {
    const stopClock = startLoop();
    const stopAutosave = startAutosave();
    return () => {
      stopClock();
      stopAutosave();
    };
  }, []);
  return (
    <main className="relative h-full select-none">
      <PhaserGame />
      {/* The HUD floats above the canvas; only its widgets take pointer events. */}
      <div className="pointer-events-none absolute inset-0">
        <TopBar />
        <SideMenu />
        <Toasts />
        <div className="absolute top-36 right-2 z-10 flex flex-col items-end gap-2 sm:top-24">
          <Inspector />
          {/* An open panel already takes the left side; don't box the room in on both. */}
          <div className={panelOpen ? 'max-xl:hidden' : ''}>
            <Checklist />
          </div>
        </div>
        <div className={`absolute inset-x-0 bottom-16 z-30 flex justify-center px-2 sm:bottom-14 ${panelOpen ? 'sm:pl-[25rem]' : ''}`}>
          <HintBar />
        </div>
        <div className={`absolute right-2 z-20 sm:bottom-3 ${panelOpen ? 'max-sm:hidden' : ''} ${hintShown ? 'bottom-28' : 'bottom-16'}`}>
          <CameraControls />
        </div>
      </div>
    </main>
  );
}

export function App() {
  const [playing, setPlaying] = useState(false);
  if (playing) return <Game />;
  return (
    <TitleScreen
      onPlay={() => {
        startGame();
        setPlaying(true);
      }}
    />
  );
}

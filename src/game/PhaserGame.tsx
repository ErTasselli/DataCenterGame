import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { WorldScene } from './WorldScene';

/** Mounts the Phaser canvas behind the React interface. */
export function PhaserGame() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let game: Phaser.Game | null = null;
    let cancelled = false;
    // Wait for the pixel font so in-world labels render with it.
    void document.fonts.load('12px "DCT Pixel"').finally(() => {
      if (cancelled) return;
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host.current!,
        pixelArt: true,
        backgroundColor: '#4f9b4a',
        scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
        // Input is handled with DOM events so it works across the HTML overlay.
        input: { keyboard: false, mouse: false, touch: false },
        audio: { noAudio: true },
        scene: [WorldScene],
      });
      if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
    });
    return () => {
      cancelled = true;
      game?.destroy(true);
    };
  }, []);
  return <div ref={host} className="absolute inset-0 overflow-hidden" />;
}

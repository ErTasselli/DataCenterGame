import { useMemo } from 'react';
import { characterThumb } from '../art/characters';
import { objectThumb } from '../art/objects';
import { unlockAudio } from '../audio/sfx';
import { hasSave } from '../store/save';

export function TitleScreen({ onPlay }: { onPlay: () => void }) {
  const art = useMemo(
    () => ({
      racks: ['rack_basic', 'rack_gpu', 'rack_dense', 'rack_nvidia', 'cool_crac'].map(objectThumb),
      people: [
        characterThumb({ skin: 1, hair: 1, style: 0, shirt: 1, pants: 0 }, 'sysadmin'),
        characterThumb({ skin: 3, hair: 0, style: 1, shirt: 2, pants: 1 }, 'electrician'),
      ],
    }),
    [],
  );

  return (
    <div className="scroll-thin flex h-full flex-col items-center overflow-y-auto bg-[radial-gradient(circle_at_50%_0%,#2f3a72,#15172f_70%)] px-4 py-6">
      <div className="my-auto w-full max-w-sm">
        <h1 className="text-center font-logo text-4xl leading-9 font-bold text-gold drop-shadow-[0_4px_0_#000]">
          DATACENTER
          <br />
          TYCOON
        </h1>
        <div className="my-4 flex items-end justify-center">
          <img src={art.people[0]} alt="" className="pixelated h-20" />
          {art.racks.map((src, i) => <img key={i} src={src} alt="" className="pixelated -mx-1 h-24 w-auto" />)}
          <img src={art.people[1]} alt="" className="pixelated h-20" />
        </div>
        <p className="mb-3 text-center text-sm text-mute">Start with an empty room and €10,000. Build a global datacenter empire.</p>
        <div className="pixel-panel p-4">
          <button
            className="btn btn-good w-full !py-2 !text-base"
            data-action="play"
            autoFocus
            onClick={() => {
              unlockAudio();
              onPlay();
            }}
          >
            {hasSave() ? 'Continue' : 'Play'}
          </button>
          <p className="mt-2 text-center text-xs text-mute">Your company is saved in this browser.</p>
        </div>
      </div>
    </div>
  );
}

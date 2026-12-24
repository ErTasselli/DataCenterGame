// One-way commands from the React UI to the Phaser scene.
export type SceneCommand =
  | { type: 'rotate'; step: 1 | -1 }
  | { type: 'zoom'; step: 1 | -1 }
  | { type: 'center' }
  | { type: 'focus'; objectId: string };

type Handler = (c: SceneCommand) => void;
const handlers = new Set<Handler>();

export const bus = {
  emit: (c: SceneCommand) => handlers.forEach((h) => h(c)),
  on(h: Handler) {
    handlers.add(h);
    return () => void handlers.delete(h);
  },
};

/** Where the player's character stands, for proximity checks in the UI. */
export const playerPos = { x: 17.5, y: 17.5 };

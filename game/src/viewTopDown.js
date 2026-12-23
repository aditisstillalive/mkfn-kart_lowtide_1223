// The fallback view for browsers without WebGL: the original top-down renderer, centred where the
// tilted camera looks, with the same calling shape as the tilted view.

import { createCamera } from './camera.js';
import { createTerrainLayers } from './renderTerrain.js';
import { renderRace } from './renderScene.js';

export function createTopDownView(ctx) {
  const cam2d = createCamera(0, 0);
  let layers = null, layersFor = null;
  return {
    kind: 'topdown',
    draw(world, cam) {
      if (layersFor !== world) { layers = createTerrainLayers(world); layersFor = world; }
      cam2d.x = cam.x; cam2d.y = cam.y; cam2d.shake = cam.shake;
      cam2d.zoom = cam.mode === 'close' ? 1.6 : 1.3;
      renderRace(ctx, world, layers, cam2d, { hud: false });
      return null;
    },
  };
}

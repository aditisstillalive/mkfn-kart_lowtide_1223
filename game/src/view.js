// Picks how the race is drawn: the tilted WebGL view, or, where WebGL is unavailable, the original
// top-down view (loaded only then). Either way draw(world, cam) paints the scene and its labels
// onto the game canvas; the HUD and menus go on top.

import { createScene3d } from './scene3d.js';
import { drawSceneLabels } from './sceneLabels.js';

export async function createView(ctx) {
  try {
    const glCanvas = document.createElement('canvas');
    glCanvas.width = ctx.canvas.width;
    glCanvas.height = ctx.canvas.height;
    const scene = createScene3d(glCanvas);
    return {
      kind: '3d',
      draw(world, cam) {
        const frame = scene.render(world, cam);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(glCanvas, 0, 0);
        drawSceneLabels(ctx, world, frame);
        return frame;
      },
    };
  } catch (err) {
    console.warn(`LOWTIDE: tilted view unavailable (${err.message}); using the top-down view`);
    const { createTopDownView } = await import('./viewTopDown.js');
    return createTopDownView(ctx);
  }
}

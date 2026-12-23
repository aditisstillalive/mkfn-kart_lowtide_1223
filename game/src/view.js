// Picks the view: WebGL, or the top-down fallback (loaded only then).

import { createScene3d } from './scene3d.js';
import { drawSceneLabels } from './sceneLabels.js';

export async function createView(ctx) {
  try {
    const glCanvas = document.createElement('canvas');
    glCanvas.width = ctx.canvas.width;
    glCanvas.height = ctx.canvas.height;
    let scene = createScene3d(glCanvas);
    // A lost GL context pauses the 3D frame; on restore every GPU resource is built again.
    glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); scene = null; });
    glCanvas.addEventListener('webglcontextrestored', () => { scene = createScene3d(glCanvas); });
    return {
      kind: '3d',
      draw(world, cam) {
        if (!scene) return null;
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

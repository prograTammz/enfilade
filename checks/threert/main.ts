// Check 5: the same room and lighting as the browser, drawn natively by ThreeRT. Bundled by check.ts.
import { bakeBuildingOnly } from '../light/probes.ts';
import { createStage } from '../light/stage.ts';
import { VIEWS } from '../room/room.ts';

declare const __native: { sys: { exit(code: number): void } };
declare const __threertGpuCanvas: HTMLCanvasElement;

const FRAMES_AFTER_BAKE = 10;

async function start(): Promise<void> {
  const stage = await createStage(1, __threertGpuCanvas);
  stage.camera.position.set(...VIEWS.main.from);
  stage.camera.lookAt(...VIEWS.main.to);
  const lighting = bakeBuildingOnly(stage);

  const startedAt = performance.now();
  let frames = 0;
  let framesAfterBake = 0;
  const draw = (): void => {
    lighting.update();
    lighting.render();
    frames += 1;
    if (lighting.done && ++framesAfterBake >= FRAMES_AFTER_BAKE) {
      console.log(`room drawn: ${frames} frames in ${Math.round(performance.now() - startedAt)} ms`);
      __native.sys.exit(0);
      return;
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

start().catch((error: unknown) => {
  console.error('room failed:', error instanceof Error ? (error.stack ?? error.message) : error);
  __native.sys.exit(1);
});

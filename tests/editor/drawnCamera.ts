import type {Page} from '@playwright/test';

/** A drawn camera, the same in every browser and without questions. `window.camera.started` counts. */
export const drawnCamera = (page: Page, width = 80, height = 60) =>
  page.addInitScript(
    ([width, height]) => {
      const state = ((window as any).camera = {started: 0});
      const getUserMedia = async () => {
        state.started++;
        const canvas = Object.assign(document.createElement('canvas'), {width, height});
        const context = canvas.getContext('2d')!;
        // Every picture is another one
        setInterval(() => {
          context.fillStyle = `hsl(${performance.now() % 360} 90% 50%)`;
          context.fillRect(0, 0, width, height);
        }, 30);
        return canvas.captureStream(30);
      };
      const devices = {getUserMedia, enumerateDevices: async () => []};
      Object.defineProperty(navigator, 'mediaDevices', {value: devices, configurable: true});
    },
    [width, height]
  );

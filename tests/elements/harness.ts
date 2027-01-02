import {test as base, expect, type Page} from '@playwright/test';
import {serveChimeraBeside} from '../chimera.ts';

/**
 * Puts markup into an <mm-graph> on an empty page, loads the nodes it uses,
 * and collects what they send. Any uncaught error or console.error fails the
 * test.
 */
export class Harness {
  readonly page: Page;
  errors: string[] = [];
  constructor(page: Page) {
    this.page = page;
    page.on('pageerror', (error) => this.errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') this.errors.push(message.text());
    });
  }

  async mount(markup: string) {
    await this.page.goto('/tests/elements/harness.html');
    await this.page.evaluate(async (html) => {
      const tags = new Set([...html.matchAll(/<((?:mm|chimera)-[\w-]+)/g)].map((match) => match[1]));
      for (const tag of ['mm-graph', 'mm-wire', 'mm-group']) tags.delete(tag);
      await Promise.all([...tags].map((tag) => import(/* @vite-ignore */ `/elements/nodes/${tag}.js`)));
      const sent: Record<string, unknown[]> = ((window as any).sent = {});
      const graph = document.getElementById('graph')!;
      const template = document.createElement('template');
      template.innerHTML = html;
      // Listen before connecting, so the first values count too
      const nodes = document.importNode(template.content, true);
      for (const element of nodes.querySelectorAll<any>('[id]')) {
        // A box has none before its nodes are there; its class knows
        for (const name of Object.keys({...element.constructor.outputs, ...element.outputs})) {
          element.addEventListener(name, (event: CustomEvent) => {
            if (event.target === element) (sent[`${element.id}.${name}`] ??= []).push(event.detail);
          });
        }
      }
      graph.replaceChildren(nodes);
    }, markup);
    await this.frames();
  }

  /** Waits for a few animation frames. */
  frames(count = 3) {
    return this.page.evaluate(async (n) => {
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
    }, count);
  }

  /** Values sent by "id.output": numbers, strings, booleans. */
  sent(port: string): Promise<any[]> {
    return this.page.evaluate((key) => {
      const values = (window as any).sent[key] ?? [];
      return values.map((value: unknown) =>
        value instanceof HTMLCanvasElement ? `canvas ${value.width}x${value.height}` : value
      );
    }, port);
  }

  /** Runs code with the element: h.run('a', (el) => el.start()) */
  run<T>(id: string, action: (element: any) => T): Promise<Awaited<T>> {
    return this.page.locator('#' + id).evaluate(action as any) as any;
  }

  /** [r, g, b, a] of the element's canvas at x, y. */
  pixel(id: string, x: number, y: number): Promise<number[]> {
    return this.page
      .locator('#' + id)
      .evaluate(
        (element: any, [px, py]) => [...element.canvas.getContext('2d').getImageData(px, py, 1, 1).data],
        [x, y]
      );
  }
}

export const test = base.extend<{h: Harness}>({
  h: async ({page}, use) => {
    await serveChimeraBeside(page);
    const harness = new Harness(page);
    await use(harness);
    expect(harness.errors).toEqual([]);
  },
});
export {expect};

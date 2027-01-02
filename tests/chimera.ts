// The singer comes from a CDN, and tests have no network: they get the same files, from npm.
import {readFileSync} from 'node:fs';
import type {BrowserContext, Page, Route} from '@playwright/test';
import {singer} from '../src/model/chimera.ts';

const folder = new URL('../node_modules/meemoo-chimera/', import.meta.url);
const {version} = JSON.parse(readFileSync(new URL('package.json', folder), 'utf8'));
const root = singer.slice(0, singer.indexOf('elements/'));
if (!root.endsWith(`@${version}/`))
  throw new Error(`package.json has meemoo-chimera ${version}, src/model/chimera.ts another: ${singer}`);

const answer = (route: Route) => {
  const path = new URL(route.request().url()).pathname.replace(/^.*?(?=elements\/)/, '');
  return route.fulfill({
    contentType: 'text/javascript',
    headers: {'Access-Control-Allow-Origin': '*'},
    body: readFileSync(new URL(path, folder)),
  });
};
export const serveChimera = (page: Page | BrowserContext) => page.route(`${root}**`, answer);
/** As if they were in elements/ here. */
export const serveChimeraBeside = (page: Page) =>
  page.route(/\/elements\/(nodes\/chimera-[\w-]+|chimera\/[\w.-]+)\.js$/, answer);

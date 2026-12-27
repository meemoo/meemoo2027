// A theme is how the editor looks to one person: a stylesheet for the editor, one
// for the controls inside nodes, and the numbers needed to place ports and draw
// wires. It never leaves the editor; an app has a style of its own.
import {effect, signal} from '@preact/signals';
import {storage} from '../src/host.ts';

export interface Metrics {
  /** Title bar height, and frame width around the content. */
  header: number;
  pad: number;
  /** Height of a port row. */
  row: number;
  wire: 'cable' | 'noodle' | 'pipe' | 'line';
}
export interface Theme {
  id: string;
  name: string;
  about: string;
  metrics: Metrics;
  /** Wire color by port type, instead of each wire's own color. */
  colorOf?: (type: string) => string;
}

// Blender's socket colors
const blenderSockets: Record<string, string> = {
  image: '#c7c729',
  animation: '#c7c729',
  color: '#c7c729',
  int: '#598c5c',
  float: '#a1a1a1',
  number: '#a1a1a1',
  boolean: '#cca6d6',
  string: '#70b2ff',
  array: '#6363c7',
  data: '#70b2ff',
  bang: '#ed9e5c',
  audio: '#00d6a3',
  all: '#d6d6d6',
};

export const themes: Theme[] = [
  {
    id: 'meemoo-2012',
    name: 'Meemoo 2012',
    about: 'The original: paper, plugs and fat cables.',
    metrics: {header: 30, pad: 10, row: 18, wire: 'cable'},
  },
  {
    id: 'mac-classic',
    name: 'Mac Classic',
    about: 'One bit per pixel, and every one in its place.',
    metrics: {header: 21, pad: 8, row: 18, wire: 'line'},
    colorOf: () => '#000',
  },
  {
    id: 'windows-me',
    name: 'Windows Me',
    about: 'Beveled grey, gradient title bars, and 3D pipes.',
    metrics: {header: 26, pad: 8, row: 20, wire: 'pipe'},
  },
  {
    id: 'blender',
    name: 'Blender Nodes',
    about: 'Dark, compact, colored by type.',
    metrics: {header: 26, pad: 8, row: 22, wire: 'noodle'},
    colorOf: (type) => blenderSockets[type.split(':')[0]] ?? blenderSockets.all,
  },
];

const key = 'meemoo.theme';
const find = (id: string | null) => themes.find((theme) => theme.id === id);
export const theme = signal<Theme>(find(storage.getItem(key)) ?? themes[0]);

export function setTheme(id: string) {
  theme.value = find(id) ?? themes[0];
  storage.setItem(key, theme.value.id);
}

effect(() => {
  document.documentElement.dataset.theme = theme.value.id;
});

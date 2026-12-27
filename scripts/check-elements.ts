// Checks that every node keeps to docs/elements.md: it can be linked into an
// exported page, its file and tag agree, and its ports are well formed.
import {lint} from '../src/model/unit.ts';
import {list, loadNode, read} from './nodes.ts';

const types = 'int float number string color boolean bang image animation audio array data all'.split(' ');
const baseType = (port: {type: string}) => port.type.split(':')[0];

/** What is wrong with the class of a node. */
function* problemsOf(node: any, tag: string): Generator<string> {
  if (!node.info?.title || !node.info?.description) yield 'needs info.title and info.description';
  if (node.css && !node.css.includes(tag) && !node.css.includes('.mm-')) yield 'css is not scoped to the tag';
  for (const [name, port] of Object.entries<any>({...node.inputs, ...node.outputs})) {
    if (!types.includes(baseType(port))) yield `${name} has type "${port.type}"`;
    if (port.options && !Array.isArray(port.options)) yield `${name}.options is not an array`;
  }
  for (const [name, port] of Object.entries<any>(node.inputs)) {
    // define() keeps a member that exists already, which would break the input
    const member = Object.getOwnPropertyDescriptor(node.prototype, name)?.value;
    if (member && !String(member).includes('receive(name)'))
      yield `method ${name}() hides the input "${name}"`;
    const handler = 'on' + name[0].toUpperCase() + name.slice(1);
    // A box hands its inputs to nodes in it
    if (baseType(port) === 'bang' && !node.source && typeof node.prototype[handler] !== 'function')
      yield `bang "${name}" has no ${handler}()`;
  }
}

const problems: string[] = [];
const files = await list('elements/', '.js');
for (const file of files) {
  problems.push(...lint(await read(file)).map((problem) => `${file}: has ${problem}`));
  const tag = file.match(/^elements\/nodes\/(.+)\.js$/)?.[1];
  if (!tag) continue;
  try {
    const node = await loadNode(tag);
    if (!node) throw new Error(`it does not define '${tag}'`);
    problems.push(...[...problemsOf(node, tag)].map((problem) => `${file}: ${problem}`));
  } catch (error) {
    problems.push(`${file}: cannot be linked: ${(error as Error).message}`);
  }
}
for (const problem of problems) console.error(`✗ ${problem}`);
if (problems.length) process.exit(1);
console.log(`✓ ${files.length} element modules`);

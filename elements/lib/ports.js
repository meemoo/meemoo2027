// The ports of any element: ours, a custom element with an mmManifest() (such
// as meemoo-elements), or a plain HTML control.
//
// A port is {name, type, kind, …}. Input kinds: "bang" (called without a
// value), "method" (called with it), "field" (assigned). Output kinds are
// those of meemoo-elements: "signal", "message" and "state".
const text = (name, type = 'string') => [name, {name, type, kind: 'field'}];
const control = (...inputs) => ({
  inputs: Object.fromEntries(inputs),
  outputs: Object.fromEntries(
    ['input', 'change'].map((name) => [name, {name, type: 'all', kind: 'message', native: true}])
  ),
});

const htmlPorts = {
  button: {
    inputs: Object.fromEntries([
      ['click', {name: 'click', type: 'bang', kind: 'bang'}],
      text('disabled', 'boolean'),
    ]),
    outputs: {click: {name: 'click', type: 'bang', kind: 'signal', native: true}},
  },
  input: control(text('value'), text('checked', 'boolean'), text('disabled', 'boolean')),
  select: control(text('value'), text('disabled', 'boolean')),
  textarea: control(text('value'), text('disabled', 'boolean')),
};

function ourPorts(ports, isInput) {
  return Object.fromEntries(
    Object.entries(ports).map(([name, port]) => {
      const bang = port.type.split(':')[0] === 'bang';
      const kind = isInput ? (bang ? 'bang' : 'field') : bang ? 'signal' : 'message';
      return [name, {...port, name, kind}];
    })
  );
}

function manifestPorts(manifest) {
  const inputs = {};
  const outputs = {};
  for (const member of manifest?.members || []) {
    if (member.readonly || member.privacy === 'private') continue;
    const {name, description} = member;
    if (member.kind === 'field') {
      inputs[name] = {
        ...member.mm,
        name,
        description,
        kind: 'field',
        type: member.mm?.type || simpleType(member.type?.text),
        default: member.default,
      };
    } else if (member.kind === 'method' && (member.parameters || []).length < 2) {
      const parameter = member.parameters?.[0];
      const bang = !parameter || parameter.optional;
      inputs[name] = {
        ...parameter?.mm,
        name,
        description,
        kind: bang ? 'bang' : 'method',
        type: bang ? 'bang' : parameter.mm?.type || simpleType(parameter.type?.text),
      };
    }
  }
  for (const {name, description, type, mm = {}} of manifest?.events || []) {
    const kind = mm.kind || 'message';
    const inner = type?.text?.match(/^CustomEvent<(.+)>$/)?.[1];
    outputs[name] = {
      ...mm,
      name,
      description,
      kind,
      type: kind === 'signal' ? 'bang' : mm.type || simpleType(inner),
    };
  }
  return {inputs, outputs};
}

function simpleType(text = '') {
  if (/CanvasImageSource|HTML(Canvas|Video|Image)Element/.test(text)) return 'image';
  if (/^(number|boolean|string)$/.test(text)) return text;
  if (/\[\]$|^Array/.test(text)) return 'array';
  return 'all';
}

// Resolves at once for our own elements, so that wiring order stays simple.
export function portsOf(element) {
  if (typeof element.receive === 'function' && element.inputs) {
    return {
      inputs: ourPorts(element.inputs, true),
      outputs: ourPorts(element.outputs, false),
    };
  }
  if (htmlPorts[element.localName]) return htmlPorts[element.localName];
  const manifest = element.constructor.mmManifest?.();
  return manifest?.then ? manifest.then(manifestPorts) : manifestPorts(manifest);
}

export function outputValue(element, port, event) {
  if (port.kind === 'signal') return true;
  if (port.kind === 'state') return element[port.property];
  if (port.native) {
    if (element.type === 'checkbox' || element.type === 'radio') return element.checked;
    if (element.type === 'number' || element.type === 'range') return element.valueAsNumber;
    return element.value;
  }
  return event.detail;
}

export function deliver(element, port, value, wire) {
  if (typeof element.receive === 'function') return element.receive(port.name, value, wire);
  if (port.kind === 'bang') return element[port.name]();
  if (port.kind === 'method') return element[port.name](value);
  element[port.name] = value;
  return undefined;
}

/** The order of wires is that of the markup. */
export const isBefore = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

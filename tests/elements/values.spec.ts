// What a person edits is text. For each type of input that has a text field, any value it can
// hold must come back the same from its text: value → editableValue() → coerce() → value.
import {test, expect} from './harness.ts';

const object = {value: 'a1', label: 'Front camera'};
const texts = ['', 'plain', 'a, b', '5', '02', 'true', 'null', '=x*2', '[1, 2]', '{"a": 1}', '"quoted"'];

const values: Record<string, unknown[]> = {
  int: [0, 5, -3, 1e21],
  float: [0, -0.5, 0.1 + 0.2, 1.23456789, 1e-7],
  number: [0, 5, 0.1 + 0.2, 1e21],
  string: [...texts, ' spaces ', 'two\nlines', 'tab\there', '[object Object]', 'é 🎈'],
  color: ['#ff0000', 'red', 'rgb(1, 2, 3)', 'hsla(120, 50%, 50%, 0.5)'],
  array: [
    [],
    [5],
    [1.23456789, 2],
    ['one'],
    ['a', 'b'],
    ...texts.map((text) => [text]),
    ['red, warm', 'blue'],
    ['rgb(1, 2, 3)', '#fff'],
    ['1', '02'],
    [1, '1'],
    [' a ', 'b'],
    ['two\nlines', 'b'],
    [null, true, false],
    [
      [1, 2],
      [3, 4],
    ],
    [[]],
    [object, {...object, value: 'b2'}],
    [{deep: {er: [1, 'a, b']}}],
  ],
  'array:f4': [
    [0, 0, 10, 20],
    [0.5, -1.25, 1e-7, 1e21],
  ],
  'data:melody': [
    'C4 D4 E4:2\nG4',
    {
      bpm: 90,
      phrases: [
        [
          {midi: 60, beats: 1.5},
          {midi: null, beats: 1},
        ],
      ],
    },
  ],
};

for (const [type, all] of Object.entries(values)) {
  test(`${type}: any value comes back the same from its text [port-edit]`, async ({h}) => {
    await h.mount('');
    const back = await h.page.evaluate(
      async ([type, all]) => {
        // By address, so that only the page loads them
        const [view, types, melody] = [
          '/src/view/values.ts',
          '/elements/lib/types.js',
          '/elements/lib/melody.js',
        ];
        const {editableValue} = await import(/* @vite-ignore */ view);
        const {coerce} = await import(/* @vite-ignore */ types);
        const {asMelody} = await import(/* @vite-ignore */ melody);
        // A melody stays text in the input; the nodes read it with this
        const read = (value: unknown) => (type === 'data:melody' ? asMelody(value) : value);
        return all.map((value) => {
          const text = editableValue(type, value);
          return {
            value,
            text,
            same: JSON.stringify(read(coerce(type, text))) === JSON.stringify(read(value)),
            back: coerce(type, text),
          };
        });
      },
      [type, all] as const
    );
    // Every value is looked at, so one run names all that are lost
    expect(back.filter((item) => !item.same)).toEqual([]);
  });
}

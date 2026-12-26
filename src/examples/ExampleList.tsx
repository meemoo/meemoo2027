import type {Example} from './index.ts';

export const ExampleList = ({examples}: {examples: Example[]}) => (
  <>
    <h1>Examples</h1>
    <ul class="apps">
      {examples.map(({key, about, old}) => (
        <li key={key}>
          <a href={`#example/${key}`}>{key}</a>{' '}
          <small>
            {about}
            {old && ' (2012)'}
          </small>
        </li>
      ))}
    </ul>
  </>
);

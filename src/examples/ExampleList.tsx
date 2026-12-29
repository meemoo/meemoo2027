import type {Example} from './index.ts';

export const ExampleList = ({examples, hrefOf}: {examples: Example[]; hrefOf: (key: string) => string}) => (
  <>
    <h1>Examples</h1>
    <ul class="apps">
      {examples.map(({key, about, old}) => (
        <li key={key}>
          <a href={hrefOf(key)}>{key}</a>{' '}
          <small>
            {about}
            {old && ' (2012)'}
          </small>
        </li>
      ))}
    </ul>
  </>
);

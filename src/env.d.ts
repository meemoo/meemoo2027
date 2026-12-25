/** The version of ELK in package.json. */
declare const __ELK_VERSION__: string;

/** What Pi Roam gives a widget; only there in the widget. */
declare const pi: {
  state: import('./collab/share.ts').SharedState;
  presence: import('./collab/people.ts').Presence;
  send(value: unknown): Promise<void>;
};

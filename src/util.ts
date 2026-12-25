/** Decodes what an address or an old app holds; text that isn't encoded stays as it is. */
export function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export const readAs = (file: Blob, how: 'readAsDataURL' | 'readAsText') =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader[how](file);
  });

/** Class names, leaving out the ones that don't apply. */
export const classes = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

export const stop = (event: Event) => event.stopPropagation();

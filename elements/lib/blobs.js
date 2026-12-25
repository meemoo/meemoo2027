// Object URLs hold their blob in memory until they are revoked.

// Moving a node takes it out of the page and puts it straight back, so let
// things go only if it stays out.
export function afterRemoval(element, release) {
  queueMicrotask(() => element.isConnected || release());
}

// Generated files as download links in `container`, the newest first.
export class DownloadList {
  constructor(container) {
    this.container = container;
    this.urls = [];
  }

  // Returns the URL of the blob
  add(blob, filename, text, note = '') {
    const url = URL.createObjectURL(blob);
    this.urls.push(url);
    const line = document.createElement('p');
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: filename,
      textContent: text,
    });
    line.append(link, note);
    this.container.prepend(line);
    return url;
  }

  clear() {
    this.urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
    this.container.replaceChildren();
  }
}

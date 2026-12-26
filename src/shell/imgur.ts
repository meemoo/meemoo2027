// Public images on Imgur, as in 2012. The list stays in this browser, where
// the old version kept it.
import {signal} from '@preact/signals';
import {say} from './frame.ts';

const clientId = '9877b5345adf3fc';
const api = 'https://api.imgur.com/3/image';
const headers = {Authorization: `Client-ID ${clientId}`};

export interface PublicImage {
  id: string;
  link: string;
  linkThumb: string;
  deletehash?: string;
}

const ids = () => (localStorage.getItem('GalleryImages') ?? '').split(',').filter(Boolean);
const readList = (): PublicImage[] =>
  ids()
    .flatMap((id) => {
      try {
        return [JSON.parse(localStorage.getItem(`GalleryImages-${id}`)!)];
      } catch {
        return [];
      }
    })
    .filter(Boolean);
export const publicImages = signal<PublicImage[]>(readList());

export async function upload(image: Blob) {
  if (!window.confirm('Put this image on Imgur? Anyone can see it there.')) return;
  say('Uploading…');
  try {
    const body = new FormData();
    body.append('image', image);
    body.append('title', 'made with meemoo.org');
    const response = await fetch(api, {method: 'POST', headers, body});
    const {data, success} = await response.json();
    if (!success) throw new Error(data?.error?.message ?? data?.error ?? response.status);
    const link = String(data.link).replace(/^http:/, 'https:');
    const kept: PublicImage = {
      id: data.id,
      link,
      deletehash: data.deletehash,
      linkThumb: link.replace(/(\.\w+)$/, 's$1'),
    };
    localStorage.setItem(`GalleryImages-${kept.id}`, JSON.stringify(kept));
    localStorage.setItem('GalleryImages', [...ids(), kept.id].join(','));
    publicImages.value = readList();
    say('Uploaded');
  } catch (error) {
    say(`Upload failed: ${(error as Error).message}. Save it to your computer instead.`);
  }
}

export async function deleteImage(image: PublicImage) {
  if (!window.confirm('Delete this public image?')) return;
  if (image.deletehash) {
    const response = await fetch(`${api}/${image.deletehash}`, {
      method: 'DELETE',
      headers,
    }).catch(() => null);
    if (!response?.ok) return say('Imgur did not delete it');
  }
  localStorage.removeItem(`GalleryImages-${image.id}`);
  localStorage.setItem(
    'GalleryImages',
    ids()
      .filter((id) => id !== image.id)
      .join(',')
  );
  publicImages.value = readList();
}

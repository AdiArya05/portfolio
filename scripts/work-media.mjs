import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const previewWidths = [768, 1280, 1920];
export const workImageSizes = '(max-width: 699px) calc(50vw - max(24px, 4vw) - 4.5px), (max-width: 1304px) calc((92vw - 24px) / 3), 392px';

export function workMedia(dist) {
  const output = '/media/work-previews';
  const cache = new Map();
  const directory = fs.mkdir(path.join(dist, output), {recursive: true});

  async function generate(src, widths) {
    const original = await fs.readFile(path.join(dist, src));
    const {width, height} = await sharp(original).metadata();
    const hash = createHash('sha256').update('lossless-webp-v1').update(original).digest('hex').slice(0, 12);
    const stem = path.basename(src, path.extname(src));
    await directory;
    const variants = [];
    for (const size of widths) {
      if (size >= width) break;
      const url = `${output}/${stem}-${hash}-${size}.webp`;
      const file = path.join(dist, url);
      const existing = await fs.stat(file).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (existing) {
        variants.push(`${url} ${size}w`);
        continue;
      }
      // Resize from the original without introducing a second lossy encode.
      const buffer = await sharp(original).resize({width: size}).webp({lossless: true}).toBuffer();
      if (buffer.length >= original.length) break;
      await fs.writeFile(file, buffer);
      variants.push(`${url} ${size}w`);
    }
    return {width, height, variants};
  }

  return async function responsive(src, widths = previewWidths) {
    const key = `${src}:${widths.join(',')}`;
    if (!cache.has(key)) cache.set(key, generate(src, widths));
    const {width, height, variants} = await cache.get(key);
    const candidates = [...variants];
    if (candidates.length && !candidates.at(-1).endsWith(` ${widths.at(-1)}w`)) candidates.push(`${src} ${width}w`);
    return {width, height, srcset: candidates.join(', '), variants};
  };
}

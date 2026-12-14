/**
 * Project screenshots ship in three sizes: `name-480.webp`, `name-960.webp` and the original
 * `name.webp` (see scripts/image-variants.sh). A phone then downloads ~15-40 KB per card
 * instead of the 100-250 KB original, and the 100px gallery thumbnails stop pulling
 * full-size pictures.
 */

const variant = (source: string, width: number) => source.replace(/\.webp$/, `-${width}.webp`);

/** The original is a little wider than 1600px for every screenshot; the label only has to be close. */
export const imageSrcSet = (source: string) =>
  source.endsWith('.webp')
    ? `${variant(source, 480)} 480w, ${variant(source, 960)} 960w, ${source} 1600w`
    : undefined;

/** The small version, for thumbnails. */
export const imageThumb = (source: string) =>
  source.endsWith('.webp') ? variant(source, 480) : source;

/** Card grid: two columns from tablet up, one on a phone. */
export const CARD_IMAGE_SIZES = '(min-width: 1280px) 600px, (min-width: 700px) 46vw, 92vw';

/** The project sheet's main picture. */
export const SHEET_IMAGE_SIZES = '(min-width: 1000px) 1100px, 100vw';

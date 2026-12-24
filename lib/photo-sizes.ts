/** Every photo is kept in S3 in these widths. next.config.ts offers browsers the same list. */
export const PHOTO_WIDTHS = [96, 192, 384, 640, 960, 1400];

/** Asks for the file as it was uploaded. Uploads are never wider than this. */
export const ORIGINAL_WIDTH = 2000;

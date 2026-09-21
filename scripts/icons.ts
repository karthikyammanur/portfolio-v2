import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const source = await readFile('public/favicon.svg');
const png = await sharp(source).resize(32, 32).png().toBuffer();
// One 32-bit PNG entry in the standard ICO directory. Sharp supplies the image;
// the 22-byte container needs no additional encoder dependency.
const directory = Buffer.alloc(22);
directory.writeUInt16LE(1, 2); // ICO, not cursor
directory.writeUInt16LE(1, 4); // one image
directory[6] = 32;
directory[7] = 32;
directory.writeUInt16LE(1, 10); // planes
directory.writeUInt16LE(32, 12); // bits per pixel
directory.writeUInt32LE(png.length, 14);
directory.writeUInt32LE(directory.length, 18);
await writeFile('public/favicon.ico', Buffer.concat([directory, png]));
await sharp(source).resize(180, 180).png().toFile('public/apple-touch-icon.png');

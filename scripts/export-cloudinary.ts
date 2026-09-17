/**
 * Photo archive export -- Cloudinary Admin API to content/gallery.json.
 *
 * MANUAL, not a build step. Cloudinary rate-limits the Admin API (500 calls an
 * hour on this plan) and this script spends one call per image to read EXIF.
 * The archive changes a few times a year. Run it when it does, commit the JSON,
 * and let every build read the committed file.
 * For one folder: pnpm export:cloudinary --location=cozumel-cruise.
 * A scoped refresh retains the other locations without rereading their EXIF.
 *
 * That is why this is NOT wired into prebuild, unlike scripts/extract-vault.ts.
 *
 * CREDENTIALS live in .env.local and nowhere else. They are read at runtime,
 * used for Basic auth against the Admin API, and never written to the output.
 * content/gallery.json contains public_ids and dimensions -- nothing secret. The
 * cloud name is public by construction: it appears in every delivery URL the
 * browser requests.
 *
 * What lands in gallery.json, per image:
 *   public_id    the Cloudinary id, the only thing the loader needs
 *   width        intrinsic pixels, from Cloudinary, never guessed
 *   height       intrinsic pixels
 *   location     the city, from the asset folder
 *   captured_at  EXIF DateTimeOriginal as an ISO date, or null
 *   blur         a ~120-byte base64 WebP placeholder, fetched here
 *
 * Width and height are the point of this file. The site's CLS budget is 0.01,
 * and an image without intrinsic dimensions is the most common way to blow it.
 * An asset that reports a zero or missing dimension fails this script rather
 * than reaching the JSON, and tests/gallery-dimensions.test.ts asserts the same
 * thing again on the committed output.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { slugify } from './schema.ts';

const ROOT = resolve(process.cwd());
const OUT = join(ROOT, 'content', 'gallery.json');
const ENV_FILE = join(ROOT, '.env.local');

/** The archive lives under this Cloudinary folder. Everything else is ignored. */
const ARCHIVE_FOLDER = 'gallery';
/** Optional scoped refresh; preserves other locations' existing export records. */
const LOCATION = process.argv.find((arg) => arg.startsWith('--location='))?.slice('--location='.length);
if (LOCATION !== undefined && (!LOCATION || slugify(LOCATION) !== LOCATION)) {
  throw new Error('--location must be a nonempty location slug.');
}

/**
 * Cloudinary seeds every new account with these demo assets. They sit at the
 * account root with no folder, so they have no location, and they are not
 * photographs from the archive. Excluded by the folder filter already; named
 * here so the exclusion is legible rather than incidental.
 */
const DEMO_ASSETS: readonly string[] = [
  'sample',
  'cld-sample',
  'cld-sample-2',
  'cld-sample-3',
  'cld-sample-4',
  'cld-sample-5',
  'main-sample',
];

/** Read .env.local without a dotenv dependency. */
function readEnv(): Record<string, string> {
  if (!existsSync(ENV_FILE)) {
    console.error('export:cloudinary: .env.local not found.');
    console.error('  Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.');
    process.exit(1);
  }
  const env: Record<string, string> = {};
  for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return env;
}

const env = readEnv();
const CLOUD = env['CLOUDINARY_CLOUD_NAME'] ?? '';
const KEY = env['CLOUDINARY_API_KEY'] ?? '';
const SECRET = env['CLOUDINARY_API_SECRET'] ?? '';

if (CLOUD === '' || KEY === '' || SECRET === '') {
  console.error('export:cloudinary: .env.local is missing one of');
  console.error('  CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET');
  process.exit(1);
}

const API = `https://api.cloudinary.com/v1_1/${CLOUD}`;
const AUTH = `Basic ${Buffer.from(`${KEY}:${SECRET}`).toString('base64')}`;

interface CloudinaryResource {
  readonly public_id: string;
  readonly width?: number;
  readonly height?: number;
  readonly bytes?: number;
  readonly format?: string;
  readonly asset_folder?: string;
  readonly tags?: readonly string[];
  readonly image_metadata?: Readonly<Record<string, string>>;
}

interface GalleryImage {
  readonly public_id: string;
  readonly width: number;
  readonly height: number;
  readonly location: string;
  readonly captured_at: string | null;
  readonly blur: string;
}

const errors: string[] = [];

async function api<T>(path: string): Promise<T> {
  const response = await fetch(`${API}${path}`, { headers: { Authorization: AUTH } });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} for ${path.split('?')[0] ?? path}`);
  }
  return (await response.json()) as T;
}

/* ------------------------------------------------------------------ *
 * 1. List every image, following the cursor
 * ------------------------------------------------------------------ */

async function listAll(): Promise<CloudinaryResource[]> {
  const all: CloudinaryResource[] = [];
  let cursor: string | undefined;

  do {
    const params = new URLSearchParams({
      type: 'upload',
      max_results: '500',
      tags: 'true',
    });
    if (cursor !== undefined) params.set('next_cursor', cursor);

    const page = await api<{ resources?: CloudinaryResource[]; next_cursor?: string }>(
      `/resources/image?${params.toString()}`,
    );
    all.push(...(page.resources ?? []));
    cursor = page.next_cursor;
  } while (cursor !== undefined);

  return all;
}

/* ------------------------------------------------------------------ *
 * 2. Location
 * ------------------------------------------------------------------ */

/**
 * Location comes from the asset folder ("gallery/san-antonio" -> "san-antonio"),
 * falling back to a `location:` tag if one is ever added. Today no asset carries
 * tags, but the fallback costs nothing and the brief allows either source.
 *
 * Normalize folder names for routes, including names containing spaces such as
 * "cozumel cruise". The gallery page title-cases the resulting slug for display.
 */
function locationOf(resource: CloudinaryResource): string | null {
  const folder = resource.asset_folder ?? '';
  if (folder.startsWith(`${ARCHIVE_FOLDER}/`)) {
    const segment = folder.slice(ARCHIVE_FOLDER.length + 1).split('/')[0] ?? '';
    if (segment !== '') return slugify(segment) || null;
  }
  for (const tag of resource.tags ?? []) {
    if (tag.startsWith('location:')) {
      const value = tag.slice('location:'.length).trim();
      if (value !== '') return slugify(value) || null;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * 3. captured_at, from EXIF
 * ------------------------------------------------------------------ */

/**
 * EXIF writes "2023:05:20 20:20:47". Convert the date half to ISO and keep the
 * time, treating it as naive local time -- EXIF DateTimeOriginal carries no
 * timezone, so appending a Z would assert a UTC offset the camera never
 * recorded.
 *
 * Anything unparseable becomes null rather than a guess. A wrong date on an
 * archive photograph is worse than no date.
 */
function parseExifDate(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(raw.trim());
  if (match === null) return null;
  const [, year, month, day, hour, minute, second] = match;
  if (year === undefined || month === undefined || day === undefined) return null;
  if (year === '0000' || month === '00' || day === '00') return null;
  return `${year}-${month}-${day}T${hour ?? '00'}:${minute ?? '00'}:${second ?? '00'}`;
}

/**
 * The list endpoint does not return image_metadata -- verified, it comes back
 * absent for every resource even with image_metadata=true. EXIF needs one call
 * per asset against the single-resource endpoint.
 *
 * That is the expensive part of this script and the reason it is manual.
 */
async function fetchExifDate(publicId: string): Promise<string | null> {
  const encoded = publicId.split('/').map(encodeURIComponent).join('/');
  const resource = await api<CloudinaryResource>(
    `/resources/image/upload/${encoded}?image_metadata=true`,
  );
  return parseExifDate(resource.image_metadata?.['DateTimeOriginal']);
}

/* ------------------------------------------------------------------ *
 * 4. Blur placeholder
 * ------------------------------------------------------------------ */

/**
 * A 20px-wide blurred WebP, inlined as base64. Around 90 bytes on this archive,
 * which is small enough to sit in the JSON and be rendered as a background
 * behind the real image without a network request of its own.
 *
 * Generated here rather than at build time so the build stays offline and fast,
 * and so the placeholder is committed alongside the dimensions it belongs to.
 */
const BLUR_TRANSFORM = 'w_20,c_fill,e_blur:400,q_30,f_webp';

async function fetchBlur(publicId: string): Promise<string | null> {
  const encoded = publicId.split('/').map(encodeURIComponent).join('/');
  const url = `https://res.cloudinary.com/${CLOUD}/image/upload/${BLUR_TRANSFORM}/${encoded}`;
  const response = await fetch(url);
  if (!response.ok) return null;
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0) return null;
  return `data:image/webp;base64,${buffer.toString('base64')}`;
}

/* ------------------------------------------------------------------ *
 * Main
 * ------------------------------------------------------------------ */

console.log('');
console.log(`export:cloudinary  cloud "${CLOUD}"`);
console.log('---------------------------------------------');

const resources = await listAll();
console.log(`  ${resources.length} image(s) in the account`);

const archive = resources.filter((resource) => {
  const folder = resource.asset_folder ?? '';
  return (folder === ARCHIVE_FOLDER || folder.startsWith(`${ARCHIVE_FOLDER}/`))
    && (LOCATION === undefined || locationOf(resource) === LOCATION);
});

const skipped = resources.length - archive.length;
if (skipped > 0) {
  const demo = resources.filter((r) => DEMO_ASSETS.includes(r.public_id)).length;
  console.log(`  ${skipped} outside selected archive scope (${demo} Cloudinary demo asset(s)), skipped`);
}

if (archive.length === 0) {
  console.error(`export:cloudinary: no images found under ${ARCHIVE_FOLDER}/${LOCATION ?? ''}.`);
  process.exit(1);
}

// Deterministic order: by location, then public_id. Cloudinary's listing order
// is not guaranteed stable, and gallery.json is committed -- an unstable order
// would show up as a spurious diff on every run.
archive.sort((a, b) => {
  const locationA = locationOf(a) ?? '';
  const locationB = locationOf(b) ?? '';
  if (locationA !== locationB) return locationA < locationB ? -1 : 1;
  return a.public_id < b.public_id ? -1 : a.public_id > b.public_id ? 1 : 0;
});

console.log(`  reading EXIF and placeholders for ${archive.length} image(s)...`);

const images: GalleryImage[] = [];
let withExif = 0;
let done = 0;

for (const resource of archive) {
  const id = resource.public_id;

  // Dimensions are non-negotiable. An asset without them fails the export
  // rather than reaching the JSON with a zero that would blow the CLS budget.
  const width = resource.width ?? 0;
  const height = resource.height ?? 0;
  if (width <= 0 || height <= 0) {
    errors.push(`${id}: Cloudinary reports width=${width} height=${height}`);
    continue;
  }

  const location = locationOf(resource);
  if (location === null) {
    errors.push(`${id}: no location -- not under ${ARCHIVE_FOLDER}/<city>/ and no location: tag`);
    continue;
  }

  let capturedAt: string | null;
  try {
    capturedAt = await fetchExifDate(id);
  } catch (error) {
    errors.push(`${id}: EXIF read failed: ${(error as Error).message}`);
    continue;
  }
  if (capturedAt !== null) withExif += 1;

  const blur = await fetchBlur(id);
  if (blur === null) {
    errors.push(`${id}: blur placeholder could not be generated`);
    continue;
  }

  images.push({ public_id: id, width, height, location, captured_at: capturedAt, blur });

  done += 1;
  if (done % 25 === 0) console.log(`    ${done}/${archive.length}`);
}

if (errors.length > 0) {
  console.error('');
  console.error('export:cloudinary: the archive did not export cleanly.');
  console.error('');
  for (const error of errors) console.error(`  ${error}`);
  console.error('');
  console.error(`${errors.length} problem(s). No file written.`);
  process.exit(1);
}

const byLocation = new Map<string, number>();
for (const image of images) byLocation.set(image.location, (byLocation.get(image.location) ?? 0) + 1);

const totalBytes = archive.reduce((sum, resource) => sum + (resource.bytes ?? 0), 0);

const retained = LOCATION !== undefined && existsSync(OUT)
  ? (JSON.parse(readFileSync(OUT, 'utf8')) as { images: GalleryImage[] }).images
    .filter((image) => image.location !== LOCATION)
  : [];
const output = [...retained, ...images].sort((a, b) => {
  const keyA = `${a.location}/${a.public_id}`;
  const keyB = `${b.location}/${b.public_id}`;
  return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
});
if (new Set(output.map((image) => image.public_id)).size !== output.length) {
  throw new Error('Duplicate image across locations; run a full export to reconcile moved assets.');
}
writeFileSync(OUT, `${JSON.stringify({ images: output }, null, 2)}\n`, 'utf8');

console.log('---------------------------------------------');
for (const [location, count] of [...byLocation].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(count).padStart(4)}  ${location}`);
}
console.log('---------------------------------------------');
console.log(`  images:       ${images.length}`);
console.log(`  locations:    ${byLocation.size}`);
console.log(`  captured_at:  ${withExif} from EXIF, ${images.length - withExif} null`);
console.log(`  archive size: ${(totalBytes / 1048576).toFixed(2)} MB`);
console.log(`  wrote content/gallery.json`);
if (LOCATION !== undefined) console.log(`  retained ${retained.length} images; total ${output.length}`);
console.log('');

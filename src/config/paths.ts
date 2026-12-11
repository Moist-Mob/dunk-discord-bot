import { isAbsolute, relative, resolve, sep } from 'node:path';

/**
 * `name` resolved against `base`, which must be absolute. Throws unless the result is inside
 * `base`: not `base` itself, and not outside it. The check is on the path as written; symlinks
 * are not followed.
 */
export const within = (base: string, name: string): string => {
  if (!isAbsolute(base)) throw new Error(`not an absolute path: ${base}`);
  const path = resolve(base, name);
  const rel = relative(base, path);
  if (rel === '' || isAbsolute(rel) || rel.split(sep)[0] === '..') {
    throw new Error(`${JSON.stringify(name)} is not inside ${base}`);
  }
  return path;
};

// The project root: the directory holding package.json. Absolute.
const projectDir = resolve(__dirname, '..', '..');

// A path from the environment, or the default, resolved against the project root. Absolute;
// may be outside the project root (in the image, the data directory is /data).
const fromEnv = (name: string, fallback: string) => resolve(projectDir, process.env[name] || fallback);

// Where the bot's files are. All absolute.
export const paths = {
  /** CONFIG_FILE: config.json, what to watch and where to announce it. Read only. */
  config: fromEnv('CONFIG_FILE', 'config.json'),
  /** SECRETS_FILE: secrets.json, credentials. Rewritten when the Twitch token refreshes. */
  secrets: fromEnv('SECRETS_FILE', 'secrets.json'),
  /** DATA_DIR: state the bot keeps (the last YouTube video announced). */
  data: fromEnv('DATA_DIR', 'data'),
};

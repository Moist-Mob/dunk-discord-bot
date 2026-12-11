import { resolve } from 'node:path';

// Where the bot's files are. Each can be set in the environment; the defaults are the
// repository's own layout, for running from a checkout.
//   CONFIG_FILE   config.json: what to watch and where to announce it. Read only.
//   SECRETS_FILE  secrets.json: credentials. Rewritten when the Twitch token refreshes.
//   DATA_DIR      state the bot keeps: the last YouTube video announced, the heartbeat.
const root = resolve(__dirname, '..', '..');
const fromEnv = (name: string, fallback: string) => resolve(process.env[name] || fallback);

export const paths = {
  config: fromEnv('CONFIG_FILE', resolve(root, 'config.json')),
  secrets: fromEnv('SECRETS_FILE', resolve(root, 'secrets.json')),
  data: fromEnv('DATA_DIR', resolve(root, 'data')),
};

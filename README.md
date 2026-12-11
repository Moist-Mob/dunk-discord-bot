# dunk-discord-bot

Simple bot to implement a couple Discord features for [DunkOrSlam](https://twitch.tv/DunkOrSlam)'s Twitch stream.

# Configuration

Create a file, `config.json`, in the project root, with the following structure:

```json
{
  "twitch": {
    "channel": "twitch login",
    "botId": "twitch user id of the chat bot whose messages announce bets and unlocks"
  },
  "discord": {
    "server": "server snowflake id",
    "pings": {
      "channel": "notification channel snowflake id",
      "roles": {
        "online": "role NAME to ping when the stream goes live",
        "bet": "role NAME to ping for bets",
        "unlock": "role NAME to ping for unlocks",
        "youtube": "role NAME to ping for new videos"
      }
    },
    "reacjiRoles": {
      "messageSnowflake": "message snowflake id to watch for reactions",
      "bindings": {
        "reacji NAME": "role NAME"
      }
    }
  },
  "youtube": {
    "channelId": "youtube channel id",
    "pollInterval": 900000,
    "stateFile": "file name in the data directory"
  }
}
```

Create a file, `secrets.json`, in the project root, with the following structure:

```json
{
  "twitch": {
    "app": {
      "clientId": "twitch app client id",
      "clientSecret": "twitch app client secret"
    },
    "user": {
      "accessToken": "oauth user access token",
      "refreshToken": "oauth user refresh token",
      "scope": [],
      "obtainmentTimestamp": 0,
      "expiresIn": 0
    }
  },
  "discord": {
    "token": "discord app api token"
  }
}
```

The secrets file will need to be persisted, since it will be updated as the user access token expires and gets refreshed. So, if you're running in Docker, mount it writable.

## YouTube setup

`youtube.channelId` is the channel's id (it starts with `UC`). `pollInterval` is how often the channel's feed is checked, in milliseconds. `stateFile` is a file name in the data directory, where the last video announced is kept.

Each video newer than the last one announced is announced, oldest first, as long as it was published within the last day. Older videos are never announced, so a lost state file costs at most a day's videos.

## Twitch setup

You'll need to create a Twitch app, and use it to fetch an initial [User access token](https://dev.twitch.tv/docs/authentication/#user-access-tokens). Use the "Authorization code grant flow". No scopes are required, and no access is required; this is currently only used for EventSub subscriptions and stream status checking, neither of which require permission from the target streamer.

The user of the access token does not need to be the same user as the target streamer, but can be.

Add the login (e.g. the name in the URL) of the stream to watch in `config.json`'s `twitch.channel` property.

## Discord setup

You'll need to create a Discord app, generate an API token for it, and invite it to the target server. It should have at least the permissions "View Channels", "Manage Roles", and "View Message History".

Identify the server snowflake and the channel snowflake for the online notification channel (e.g. from the url when viewing the channel, the url should be something like `https://discord.com/channels/<server snowflake>/<channel snowflake>`)

Add the server snowflake to `config.json`'s `discord.server` property. Add the notification channel's snowflake to `discord.pings.channel`.

Decide the role names to ping with each kind of notification and add them to `discord.pings.roles`.

Create a post for reacji roles in some channel, and identify the message snowflake. You can get these via "copy message url" on the target message, it should be something like `https://discord.com/channels/<server snowflake>/<channel snowflake>/<message snowflake>`.

Add or assign emojis to trigger role add/remove, and add them to `config.json`'s `discord.reacjiRoles.bindings` property as an object with the emoji name as the key and the target role as the value.

## Files and state

Where the bot looks for its files, each overridable in the environment:

| Variable       | Default                            |                                            |
| -------------- | ---------------------------------- | ------------------------------------------ |
| `CONFIG_FILE`  | `config.json` in the project root  | Read only.                                 |
| `SECRETS_FILE` | `secrets.json` in the project root | Rewritten when the Twitch token refreshes. |
| `DATA_DIR`     | `data/` in the project root        | The YouTube state file.                    |

`GET /healthz` on `PORT` (default 3000) answers 200 while the bot is connected to Discord, and 503 otherwise. The Docker image's health check uses it.

# Running

From a checkout: `pnpm install`, then `pnpm dev` (runs the TypeScript directly), or `pnpm build` and `pnpm start`.

`pnpm typecheck` and `pnpm format:check` are what CI checks.

# Docker

CI publishes the image to `ghcr.io/moist-mob/dunk-discord-bot`. To build and run it yourself:

```sh
docker build -t dunk-discord-bot .
docker run --init --rm \
  -v "$PWD/config.json:/app/config.json:ro" \
  -v "$PWD/secrets.json:/app/secrets.json" \
  -v "$PWD/data:/data" \
  -p 127.0.0.1:3000:3000 \
  dunk-discord-bot
```

The container runs as `node` (uid 1000) unless given another user; whichever it is must be able to write `secrets.json` and `data/`.

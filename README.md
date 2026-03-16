# Next.js Dual Avatar Conversation

A Next.js application that connects two [Runway](https://runwayml.com/) AI avatars and lets them converse with each other in real time. Each avatar runs in its own LiveKit WebRTC room; audio from one is routed into the other using the Web Audio API so the avatars hear and respond to each other without any microphone input from the user.

## How It Works

1. The user picks two avatars (from 9 presets or by entering custom avatar IDs) and clicks **Start Conversation**.
2. The server creates two Runway realtime sessions in parallel via the `/api/avatar/connect` endpoint, polling each until the session status is `READY`.
3. The client consumes both sessions with `@runwayml/avatars-react`, which returns LiveKit connection credentials (URL + token) for each.
4. Two LiveKit `Room` instances connect. A Web Audio routing graph cross-wires them:

```
Room 1 audio ────────────────────────► Room 2 (Avatar 2 hears Avatar 1)
Room 2 audio ──► [gain gate] ────────► Room 1 (Avatar 1 hears Avatar 2)
```

5. Avatar 1 speaks first. A 5-second gain gate keeps Avatar 2's audio muted in Room 1 so the greeting plays uninterrupted.
6. Once Avatar 1 is detected as an active speaker, the client publishes audio into Room 2 and unmutes Avatar 2's playback. From that point the two avatars take turns conversing.

## Tech Stack

- **Framework** — Next.js 15 (App Router, Turbopack) with React 19 and TypeScript
- **Avatar API** — [Runway ML SDK](https://www.npmjs.com/package/@runwayml/sdk) (`@runwayml/sdk`) and [`@runwayml/avatars-react`](https://github.com/runwayml/avatars-sdk-react)
- **Real-time transport** — [LiveKit Client SDK](https://www.npmjs.com/package/livekit-client) for WebRTC audio/video streaming
- **Audio routing** — Web Audio API (`AudioContext`, `MediaStreamDestination`, `GainNode`)
- **Styling** — Plain CSS with custom properties, responsive down to mobile (breakpoint at 700 px), `prefers-reduced-motion` support

## Project Structure

```
app/
├── layout.tsx                   # Root layout (metadata, global CSS)
├── page.tsx                     # Main client component — avatar selection, audio routing, UI
├── globals.css                  # All styles (dark theme, responsive)
└── api/avatar/
    ├── connect/route.ts         # POST — creates a Runway realtime session, polls until READY
    └── has-key/route.ts         # GET  — checks if RUNWAYML_API_SECRET is set in the environment
```

## Preset Avatars

| Name  | ID                  | Persona           |
| ----- | ------------------- | ----------------- |
| Mochi | `cat-character`     | Animal Character  |
| Mina  | `music-superstar`   | Music Superstar   |
| Sofia | `fashion-designer`  | Fashion Designer  |
| Marco | `cooking-teacher`   | Cooking Teacher   |
| Kai   | `game-character`    | Game Character    |
| Rex   | `game-character-man`| Game Character    |
| Jade  | `influencer`        | Influencer        |
| Ace   | `tennis-coach`      | Tennis Coach       |
| Dana  | `human-resource`    | Human Resources   |

You can also enter a custom avatar ID created in the [Runway Developer Portal](https://dev.runwayml.com/).

## Getting Started

### Prerequisites

- Node.js 18+
- A Runway API key from [dev.runwayml.com](https://dev.runwayml.com/)

### Install

```bash
npm install
```

### Configure

Copy the example environment file and add your API key:

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```
RUNWAYML_API_SECRET=key_xxxxxxxxxxxx
```

Alternatively, you can paste the key directly into the API Key input on the page at runtime — the client sends it to the server on each request.

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Select two avatars and click **Start Conversation**.

### Build for Production

```bash
npm run build
npm start
```

## API Routes

### `POST /api/avatar/connect`

Creates a Runway realtime avatar session.

**Request body:**

| Field           | Type   | Required | Description                                      |
| --------------- | ------ | -------- | ------------------------------------------------ |
| `avatarId`      | string | *        | Preset avatar ID (e.g. `cat-character`)          |
| `customAvatarId`| string | *        | Custom avatar ID (mutually exclusive with above) |
| `apiKey`        | string | No       | Runway API key; falls back to `RUNWAYML_API_SECRET` env var |

\* Exactly one of `avatarId` or `customAvatarId` must be provided.

**Response (200):**

```json
{
  "sessionId": "...",
  "sessionKey": "..."
}
```

The route creates the session, then polls every 1 second (up to 30 seconds) until the session status is `READY`. If the session reaches `COMPLETED`, `FAILED`, or `CANCELLED` before becoming ready, or if polling times out, the route returns a 500 error.

### `GET /api/avatar/has-key`

Returns whether the server has `RUNWAYML_API_SECRET` set.

**Response (200):**

```json
{
  "hasKey": true
}
```

## Audio Routing Details

The app never requests microphone access. Instead it builds a Web Audio graph that cross-connects the two LiveKit rooms:

1. **Room 1 audio** (Avatar 1 speaking) is captured via `createMediaStreamSource` and connected to a `MediaStreamDestination` whose stream is published as a `LocalAudioTrack` into Room 2.
2. **Room 2 audio** (Avatar 2 speaking) follows the same pattern in reverse, but passes through a `GainNode` set to 0 for the first 5 seconds after Avatar 1's video track arrives. This lets Avatar 1 deliver its greeting without interruption.
3. The Room 2 audio track is not published into Room 2 until Avatar 1 is first detected as an active speaker (`RoomEvent.ActiveSpeakersChanged`), which triggers the cross-talk mode.
4. Avatar 2's audio is also attached to a hidden `<audio>` element so the user hears both sides of the conversation through their speakers.

## Deployment

The app is configured for [Vercel](https://vercel.com/). Set `RUNWAYML_API_SECRET` as an environment variable in your Vercel project settings, then deploy:

```bash
vercel
```

Or connect the repository for automatic deployments on push.

## Learn More

- [Runway Avatar SDK (React)](https://github.com/runwayml/avatars-sdk-react)
- [Runway ML SDK](https://www.npmjs.com/package/@runwayml/sdk)
- [LiveKit Client SDK](https://docs.livekit.io/client-sdk-js/)
- [Next.js Documentation](https://nextjs.org/docs)

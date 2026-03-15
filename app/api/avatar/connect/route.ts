import Runway from '@runwayml/sdk';

export async function POST(req: Request) {
  try {
    const { avatarId, customAvatarId, apiKey } = await req.json();

    // Use client-provided key, fall back to env var
    const resolvedKey = apiKey || process.env.RUNWAYML_API_SECRET;
    if (!resolvedKey) {
      return Response.json(
        { error: 'No API key provided and RUNWAYML_API_SECRET is not set' },
        { status: 400 },
      );
    }

    const client = new Runway({ apiKey: resolvedKey });

    const avatar = customAvatarId
      ? { type: 'custom' as const, avatarId: customAvatarId }
      : { type: 'runway-preset' as const, presetId: avatarId };

    const { id: sessionId } = await client.realtimeSessions.create({
      model: 'gwm1_avatars',
      avatar,
    });

    const session = await pollSessionUntilReady(client, sessionId);

    return Response.json({ sessionId, sessionKey: session.sessionKey });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('Avatar connect error:', message);
    return Response.json({ error: message }, { status: 500 });
  }
}

async function pollSessionUntilReady(client: Runway, sessionId: string) {
  const TIMEOUT_MS = 30_000;
  const POLL_INTERVAL_MS = 1_000;
  const deadline = Date.now() + TIMEOUT_MS;

  while (Date.now() < deadline) {
    const session = await client.realtimeSessions.retrieve(sessionId);

    if (session.status === 'READY') return session;

    if (session.status === 'COMPLETED' || session.status === 'FAILED' || session.status === 'CANCELLED') {
      throw new Error(`Session ${session.status.toLowerCase()} before becoming ready`);
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  throw new Error('Session creation timed out');
}

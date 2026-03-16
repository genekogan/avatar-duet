'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { consumeSession } from '@runwayml/avatars-react/api';
import {
  Room,
  RoomEvent,
  Track,
  LocalAudioTrack,
  RemoteTrack,
} from 'livekit-client';

const PRESETS = [
  {
    id: 'cat-character',
    name: 'Mochi',
    subtitle: 'Animal Character',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/InApp_Avatar_4_input.png',
  },
  {
    id: 'music-superstar',
    name: 'Mina',
    subtitle: 'Music Superstar',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/InApp_Avatar_2.png',
  },
  {
    id: 'fashion-designer',
    name: 'Sofia',
    subtitle: 'Fashion Designer',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/Dev-Avatar-3_input.png',
  },
  {
    id: 'cooking-teacher',
    name: 'Marco',
    subtitle: 'Cooking Teacher',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/Dev-Avatar-4.png',
  },
  {
    id: 'game-character',
    name: 'Kai',
    subtitle: 'Game Character',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/InApp_Avatar_1.png',
  },
  {
    id: 'game-character-man',
    name: 'Rex',
    subtitle: 'Game Character',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/InApp_Avatar_3.png',
  },
  {
    id: 'influencer',
    name: 'Jade',
    subtitle: 'Influencer',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/InApp_Avatar_5.png',
  },
  {
    id: 'tennis-coach',
    name: 'Ace',
    subtitle: 'Tennis Coach',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/InApp_Avatar_6.png',
  },
  {
    id: 'human-resource',
    name: 'Dana',
    subtitle: 'Human Resources',
    imageUrl:
      'https://runway-static-assets.s3.us-east-1.amazonaws.com/calliope-demo/presets-3-3/InApp_Avatar_7.png',
  },
];

const CUSTOM_OPTION = '__custom__';

type Phase = 'idle' | 'creating' | 'connecting' | 'active' | 'error';

interface SessionInfo {
  sessionId: string;
  sessionKey: string;
}

export default function DualAvatarPage() {
  // Avatar selection — dropdown value is either a preset id or CUSTOM_OPTION
  const [sel1, setSel1] = useState(PRESETS[0].id);
  const [sel2, setSel2] = useState(PRESETS[3].id);
  const [custom1, setCustom1] = useState('');
  const [custom2, setCustom2] = useState('');

  // API key
  const [apiKey, setApiKey] = useState('');
  const [hasEnvKey, setHasEnvKey] = useState<boolean | null>(null); // null = loading

  const [phase, setPhase] = useState<Phase>('idle');
  const [statusText, setStatusText] = useState('');

  const room1Ref = useRef<Room | null>(null);
  const room2Ref = useRef<Room | null>(null);
  const video1Ref = useRef<HTMLVideoElement>(null);
  const video2Ref = useRef<HTMLVideoElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioElementsRef = useRef<HTMLAudioElement[]>([]);

  // Check if server has an env key on mount
  useEffect(() => {
    fetch('/api/avatar/has-key')
      .then((r) => r.json())
      .then((d) => setHasEnvKey(d.hasKey))
      .catch(() => setHasEnvKey(false));
  }, []);

  const hasKey = apiKey.trim().length > 0 || hasEnvKey === true;

  // Resolve which avatar id + whether custom for each slot
  function resolveAvatar(sel: string, custom: string) {
    if (sel === CUSTOM_OPTION) {
      return { avatarId: custom.trim(), isCustom: true };
    }
    return { avatarId: sel, isCustom: false };
  }

  const cleanup = useCallback(() => {
    room1Ref.current?.disconnect();
    room2Ref.current?.disconnect();
    room1Ref.current = null;
    room2Ref.current = null;
    audioContextRef.current?.close();
    audioContextRef.current = null;
    audioElementsRef.current.forEach((el) => el.remove());
    audioElementsRef.current = [];
  }, []);

  useEffect(() => {
    return () => cleanup();
  }, [cleanup]);

  const endConversation = useCallback(() => {
    cleanup();
    setPhase('idle');
    setStatusText('');
  }, [cleanup]);

  async function startConversation() {
    const a1 = resolveAvatar(sel1, custom1);
    const a2 = resolveAvatar(sel2, custom2);

    if (a1.isCustom && !a1.avatarId) {
      setPhase('error');
      setStatusText('Avatar 1 custom ID is empty');
      return;
    }
    if (a2.isCustom && !a2.avatarId) {
      setPhase('error');
      setStatusText('Avatar 2 custom ID is empty');
      return;
    }

    try {
      setPhase('creating');
      setStatusText('Creating avatar sessions (this may take up to 30s)...');

      const keyToSend = apiKey.trim() || undefined;

      async function createSession(
        avatarId: string,
        isCustom: boolean,
      ): Promise<SessionInfo> {
        const body: Record<string, string | undefined> = { apiKey: keyToSend };
        if (isCustom) {
          body.customAvatarId = avatarId;
        } else {
          body.avatarId = avatarId;
        }
        const res = await fetch('/api/avatar/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `API error ${res.status}`);
        return data;
      }

      const [session1, session2] = await Promise.all([
        createSession(a1.avatarId, a1.isCustom),
        createSession(a2.avatarId, a2.isCustom),
      ]);

      setStatusText('Establishing connections...');
      const [creds1, creds2] = await Promise.all([
        consumeSession({
          sessionId: session1.sessionId,
          sessionKey: session1.sessionKey,
        }),
        consumeSession({
          sessionId: session2.sessionId,
          sessionKey: session2.sessionKey,
        }),
      ]);

      // Audio routing graph (no mic):
      //
      //  Room 2 audio --[avatar2Gain]--> room1Dest --> Room 1 (Avatar 1)
      //  Room 1 audio -----------------> room2Dest --> Room 2 (Avatar 2)
      //
      //  avatar2Gain starts at 0 and opens after a 5-second delay
      //  so avatar 1 can greet uninterrupted. room2Track is not
      //  published until avatar 1 first speaks.

      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;

      const room1Dest = audioContext.createMediaStreamDestination();
      const room2Dest = audioContext.createMediaStreamDestination();

      // Gate avatar 2's audio into room 1 — closed for the first 5s
      const avatar2Gain = audioContext.createGain();
      avatar2Gain.gain.value = 0;

      setPhase('connecting');
      setStatusText('Connecting to avatars...');

      const room1 = new Room();
      const room2 = new Room();
      room1Ref.current = room1;
      room2Ref.current = room2;

      const room2Track = new LocalAudioTrack(
        room2Dest.stream.getAudioTracks()[0],
        undefined,
        true,
      );
      let room2TrackPublished = false;
      let crossModeActivated = false;
      let avatar2RemoteAudioTrack: RemoteTrack | null = null;

      // Room 1: Avatar 1's tracks
      room1.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Video && video1Ref.current) {
          track.attach(video1Ref.current);

          // Avatar 1 video just arrived — it's actually streaming now.
          // Start the 5-second silence window from THIS moment so
          // avatar 1 can greet uninterrupted.
          setTimeout(() => {
            avatar2Gain.gain.setValueAtTime(1, audioContext.currentTime);
          }, 5000);
        }
        if (track.kind === Track.Kind.Audio) {
          const audioEl = track.attach();
          audioEl.style.display = 'none';
          document.body.appendChild(audioEl);
          audioElementsRef.current.push(audioEl);

          // Route avatar 1 audio -> room2Dest
          const src = audioContext.createMediaStreamSource(
            new MediaStream([track.mediaStreamTrack]),
          );
          src.connect(room2Dest);
        }
      });

      // Room 2: Avatar 2's tracks
      room2.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Video && video2Ref.current) {
          track.attach(video2Ref.current);
        }
        if (track.kind === Track.Kind.Audio) {
          avatar2RemoteAudioTrack = track;

          // Route avatar 2 audio -> room1Dest (gated by avatar2Gain)
          const src = audioContext.createMediaStreamSource(
            new MediaStream([track.mediaStreamTrack]),
          );
          src.connect(avatar2Gain);
          avatar2Gain.connect(room1Dest);
        }
      });

      // When avatar 1 first speaks, publish audio to room 2
      room1.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (
          !crossModeActivated &&
          speakers.some((s) => s.sid !== room1.localParticipant.sid)
        ) {
          crossModeActivated = true;

          if (!room2TrackPublished) {
            room2TrackPublished = true;
            room2.localParticipant.publishTrack(room2Track).catch(console.error);
          }

          // Start playing avatar 2 through speakers
          if (avatar2RemoteAudioTrack) {
            const audioEl = avatar2RemoteAudioTrack.attach();
            audioEl.style.display = 'none';
            document.body.appendChild(audioEl);
            audioElementsRef.current.push(audioEl);
          }

          setStatusText('Avatars are now conversing with each other');
        }
      });

      // Connect both rooms
      await Promise.all([
        room1.connect(creds1.url, creds1.token),
        room2.connect(creds2.url, creds2.token),
      ]);

      // Publish silent track to room 1 so the avatar activates
      const room1Track = new LocalAudioTrack(
        room1Dest.stream.getAudioTracks()[0],
        undefined,
        true,
      );
      await room1.localParticipant.publishTrack(room1Track);

      setPhase('active');
      setStatusText('Waiting for avatars to start...');
    } catch (err) {
      console.error(err);
      cleanup();
      setPhase('error');
      setStatusText(
        `Error: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    }
  }

  const preset1 = PRESETS.find((p) => p.id === sel1);
  const preset2 = PRESETS.find((p) => p.id === sel2);
  const label1 = sel1 === CUSTOM_OPTION ? 'Custom Avatar 1' : preset1?.name ?? sel1;
  const label2 = sel2 === CUSTOM_OPTION ? 'Custom Avatar 2' : preset2?.name ?? sel2;
  const poster1 = preset1?.imageUrl;
  const poster2 = preset2?.imageUrl;

  const isActive = phase === 'active';
  const isBusy = phase === 'creating' || phase === 'connecting';
  const showSelectors = phase === 'idle' || phase === 'error';

  const canStart =
    hasKey &&
    (sel1 !== CUSTOM_OPTION || custom1.trim().length > 0) &&
    (sel2 !== CUSTOM_OPTION || custom2.trim().length > 0);

  return (
    <main className="page">
      <header className="header">
        <h1 className="title">Runway Live Avatar Duet</h1>
        <p className="description">
          Pick two avatars and watch them converse.
        </p>
      </header>

      {/* API Key input */}
      {showSelectors && (
        <div className="api-key-box">
          <div className="api-key-header">
            <span className="api-key-title">API Key</span>
            {!hasKey && <span className="api-key-badge">Required</span>}
            {hasKey && apiKey.trim() === '' && hasEnvKey && (
              <span className="api-key-badge ok">From env</span>
            )}
            {hasKey && apiKey.trim() !== '' && (
              <span className="api-key-badge ok">Saved</span>
            )}
          </div>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="key_xxxxxxxxxxxx"
            className="api-key-input"
          />
          <p className="api-key-hint">
            Get your API key from the{' '}
            <a
              href="https://dev.runwayml.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              Runway Dashboard
            </a>
          </p>
        </div>
      )}

      <div className="stage">
        <div className="avatar-panel">
          {showSelectors ? (
            <div className="avatar-selector">
              <select
                value={sel1}
                onChange={(e) => setSel1(e.target.value)}
                className="selector-dropdown"
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.subtitle}
                  </option>
                ))}
                <option value={CUSTOM_OPTION}>Custom avatar ID...</option>
              </select>
              {sel1 === CUSTOM_OPTION && (
                <input
                  type="text"
                  value={custom1}
                  onChange={(e) => setCustom1(e.target.value)}
                  placeholder="Enter custom avatar ID"
                  className="custom-id-input"
                />
              )}
            </div>
          ) : (
            <div className="avatar-label">{label1}</div>
          )}
          <div className="avatar-video-wrapper">
            <video
              ref={video1Ref}
              autoPlay
              playsInline
              muted
              className="avatar-video"
            />
            {poster1 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={poster1}
                alt={label1}
                className="avatar-poster"
                style={{ opacity: isActive ? 0 : 1 }}
              />
            )}
          </div>
        </div>

        <div className="avatar-panel">
          {showSelectors ? (
            <div className="avatar-selector">
              <select
                value={sel2}
                onChange={(e) => setSel2(e.target.value)}
                className="selector-dropdown"
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.subtitle}
                  </option>
                ))}
                <option value={CUSTOM_OPTION}>Custom avatar ID...</option>
              </select>
              {sel2 === CUSTOM_OPTION && (
                <input
                  type="text"
                  value={custom2}
                  onChange={(e) => setCustom2(e.target.value)}
                  placeholder="Enter custom avatar ID"
                  className="custom-id-input"
                />
              )}
            </div>
          ) : (
            <div className="avatar-label">{label2}</div>
          )}
          <div className="avatar-video-wrapper">
            <video
              ref={video2Ref}
              autoPlay
              playsInline
              muted
              className="avatar-video"
            />
            {poster2 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={poster2}
                alt={label2}
                className="avatar-poster"
                style={{ opacity: isActive ? 0 : 1 }}
              />
            )}
          </div>
        </div>
      </div>

      <div className="controls">
        {phase === 'idle' && (
          <button
            onClick={startConversation}
            disabled={!canStart}
            className="start-btn"
          >
            Start Conversation
          </button>
        )}
        {isBusy && <div className="status loading">{statusText}</div>}
        {isActive && (
          <>
            <div className="status live">{statusText}</div>
            <button onClick={endConversation} className="end-btn">
              End Conversation
            </button>
          </>
        )}
        {phase === 'error' && (
          <>
            <div className="status error">{statusText}</div>
            <button onClick={() => setPhase('idle')} className="start-btn">
              Try Again
            </button>
          </>
        )}
      </div>

      <footer className="credit">
        <a href="https://github.com/genekogan/avatar-duet" target="_blank" rel="noopener noreferrer">
          code
        </a>
        <a href="https://x.com/genekogan" target="_blank" rel="noopener noreferrer" aria-hidden="true" tabIndex={-1} style={{ position: 'absolute', opacity: 0, pointerEvents: 'auto', width: 1, height: 1, overflow: 'hidden' }}>@genekogan</a>
      </footer>
    </main>
  );
}

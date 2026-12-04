import {
  AccessToken,
  RoomServiceClient,
  TrackSource,
  TokenVerifier,
  WebhookReceiver,
} from 'livekit-server-sdk';

const number = (env, key, fallback, min, max) => {
  const value = Number(env[key] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max)
    throw Error('Invalid ' + key);
  return value;
};
function endpoint(value, protocols) {
  const url = new URL(value);
  if (
    !protocols.includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    throw Error('Invalid Meet service origin');
  return url.origin;
}
export function configFrom(env) {
  const production = env.NODE_ENV === 'production';
  const origin = env.MEET_PUBLIC_ORIGIN
    ? endpoint(
        env.MEET_PUBLIC_ORIGIN,
        production ? ['https:'] : ['https:', 'http:'],
      )
    : null;
  const key = env.MEET_LIVEKIT_KEY;
  const secret = env.MEET_LIVEKIT_SECRET;
  const media = env.MEET_LIVEKIT_URL;
  const internal = env.MEET_LIVEKIT_INTERNAL || media?.replace(/^ws/, 'http');
  const configured = [key, secret, media].some(Boolean);
  if (
    configured &&
    (!key ||
      !secret ||
      !media ||
      !internal ||
      (production && (!origin || secret.length < 32)))
  )
    throw Error('Incomplete Meet LiveKit configuration');
  return {
    origin,
    internal: configured ? endpoint(internal, ['http:', 'https:']) : null,
    media: configured
      ? endpoint(media, production ? ['wss:'] : ['wss:', 'ws:'])
      : null,
    key,
    secret,
    maxPeople: number(env, 'MEET_MAX_PARTICIPANTS', 25, 2, 100),
    maxHours: number(env, 'MEET_MAX_HOURS', 6, 1, 24),
    maxActive: number(env, 'MEET_MAX_ACTIVE_PER_HOST', 5, 1, 50),
    maxRooms: number(env, 'MEET_MAX_ACTIVE_ROOMS', 100, 1, 2000),
    monthlyMinutes: number(
      env,
      'MEET_MONTHLY_PARTICIPANT_MINUTES',
      0,
      0,
      10_000_000,
    ),
    retention: number(env, 'MEET_RETENTION_DAYS', 30, 1, 365),
    admins: new Set(
      (env.MEET_ADMIN_USER_IDS || '')
        .split(',')
        .map(Number)
        .filter((id) => Number.isSafeInteger(id) && id > 0),
    ),
    production,
  };
}
export const TOKEN_SECONDS = 45;
async function roomExists(client, name, id) {
  const roomName = name(id);
  return (await client.listRooms([roomName])).some(
    (room) => room.name === roomName,
  );
}
export function publication(room, member) {
  const config = JSON.parse(room.config);
  const sources = [];
  if (config.camera) sources.push(TrackSource.CAMERA);
  if (config.microphone && member.mic) sources.push(TrackSource.MICROPHONE);
  if (room.presenter === member.id && allowedToShare(room, member))
    sources.push(TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO);
  return {
    canPublish: sources.length > 0,
    canPublishSources: sources,
    canSubscribe: true,
    canPublishData: false,
    canUpdateMetadata: false,
  };
}
export function allowedToShare(room, member) {
  if (member.share === 0) return false;
  const policy = JSON.parse(room.config).sharing;
  return (
    policy === 'all' ||
    member.role === 'host' ||
    (policy === 'moderators' && member.role === 'moderator') ||
    (policy === 'individual' && member.share === 1)
  );
}
export function mediaService(config, clientOverride) {
  if (!config.media) return null;
  const client =
    clientOverride ??
    new RoomServiceClient(config.internal, config.key, config.secret, {
      requestTimeout: 5_000,
    });
  const verifier = new TokenVerifier(config.key, config.secret);
  const receiver = new WebhookReceiver(config.key, config.secret);
  const name = (id) => 'tb-meet-' + id;
  return {
    name,
    health: () => client.listRooms(),
    exists: (id) => roomExists(client, name, id),
    grants: (token) => verifier.verify(token),
    verify: (body, auth) => receiver.receive(body, auth),
    list: (id) => client.listParticipants(name(id)),
    remove: (id, participant) =>
      client.removeParticipant(name(id), participant),
    end: (id) => client.deleteRoom(name(id)),
    async prepare(room) {
      await client.createRoom({
        name: name(room.id),
        emptyTimeout: 120,
        departureTimeout: 25,
        maxParticipants: JSON.parse(room.config).maxParticipants,
      });
    },
    async token(room, member) {
      const token = new AccessToken(config.key, config.secret, {
        identity: member.id,
        name: member.name,
        ttl: TOKEN_SECONDS,
      });
      const permission = publication({ ...room, presenter: null }, member);
      token.addGrant({
        room: name(room.id),
        roomJoin: true,
        ...permission,
        canUpdateOwnMetadata: false,
      });
      return token.toJwt();
    },
    permissions: (room, member) =>
      client.updateParticipant(name(room.id), member.id, {
        permission: publication(room, member),
      }),
    async mute(id, target) {
      const info = await client.getParticipant(name(id), target);
      const track = info.tracks.find(
        (track) => track.source === TrackSource.MICROPHONE,
      );
      if (track)
        await client.mutePublishedTrack(name(id), target, track.sid, true);
    },
  };
}

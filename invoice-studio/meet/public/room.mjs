import {
  Room,
  RoomEvent,
  Track,
  ConnectionState,
  ParticipantEvent,
  DefaultReconnectPolicy,
} from 'livekit-client';
import {
  $,
  app,
  el,
  button,
  link,
  field,
  input,
  check,
  api,
  act,
  status,
  heading,
  invitation,
  login,
} from './common.mjs';

const source = Track.Source;
const viewQuality = {
  document: { width: 1920, height: 1080, frameRate: 15 },
  low: { width: 1280, height: 720, frameRate: 10 },
  motion: { width: 1920, height: 1080, frameRate: 30 },
  high: { width: 2560, height: 1440, frameRate: 30 },
};
const manager = (p) => ['moderator', 'host'].includes(p?.role);
const time = (milliseconds) => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return (
    String(Math.floor(seconds / 3600)).padStart(2, '0') +
    ':' +
    String(Math.floor(seconds / 60) % 60).padStart(2, '0') +
    ':' +
    String(seconds % 60).padStart(2, '0')
  );
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function chatParts(body) {
  return body.split(/(https?:\/\/[^\s<>"']+)/g).map((part, index) => {
    if (index % 2 === 0) return part;
    try {
      const url = new URL(part);
      if (url.username || url.password) return part;
      return el(
        'a',
        { href: url.href, target: '_blank', rel: 'noopener noreferrer' },
        part,
      );
    } catch {
      return part;
    }
  });
}
export async function startRoom(id, account) {
  const endpoint = '/meetings/' + id;
  const action = (action, target, value) =>
    api(endpoint + '/actions', { action, target, value });
  let detail = await api(endpoint);
  let state = detail,
    room,
    sse,
    capture,
    released = false,
    connecting = false,
    connectedOnce = false,
    restarting = false;
  let layout = 'auto',
    pinned = null,
    panel = 'people',
    quality = 'document',
    unread = 0,
    newest = null,
    playing = false,
    captureStarted = 0;
  let selectedCamera = '',
    selectedMic = '',
    selectedSpeaker = '',
    startMic = false,
    startCam = false,
    preview,
    audioContext,
    audioInput,
    meterFrame;
  let chatArea,
    rosterArea,
    outgoing,
    controls,
    stage,
    roomInfo,
    connectionInfo,
    sidebar,
    chatForm,
    presentationInfo,
    clock,
    controlsTimer,
    previewMeter;
  let lastState = '',
    lastMessages = '',
    lastRoster = '',
    lastStage = '',
    reconnectButton,
    roomStarted = Date.now();
  const tracks = new Map();
  const mediaReady = Boolean(
    navigator.mediaDevices && globalThis.RTCPeerConnection && isSecureContext,
  );
  const message = (message) => status(message, 'error');
  const logoutPrompt = () =>
    link('Sign in with TitanByte', login(location.pathname));
  const disposePreview = () => {
    preview?.getTracks().forEach((track) => track.stop());
    preview = null;
    audioInput?.getTracks().forEach((track) => track.stop());
    audioInput = null;
    if (audioContext) void audioContext.close().catch(() => {});
    audioContext = null;
    cancelAnimationFrame(meterFrame);
  };
  const roster = () => state.participants || [];
  const shared = () =>
    [...tracks.values()].find((item) => item.source === source.ScreenShare);
  const isConnected = () => room?.state === ConnectionState.Connected;
  const local = () => room?.localParticipant;
  function refreshControls() {
    if (!controls || !room || released) return;
    connectionInfo.textContent =
      connectedOnce && isConnected()
        ? 'Connected'
        : room.state === ConnectionState.Reconnecting
          ? 'Reconnecting'
          : 'Connecting';
    const mic = controls.querySelector('[data-control=mic]'),
      camera = controls.querySelector('[data-control=camera]'),
      screen = controls.querySelector('[data-control=screen]');
    const micOn = Boolean(local().isMicrophoneEnabled),
      cameraOn = Boolean(local().isCameraEnabled);
    for (const [control, on, noun] of [
      [mic, micOn, 'microphone'],
      [camera, cameraOn, 'camera'],
      [screen, Boolean(capture), 'screen'],
    ]) {
      control.setAttribute('aria-pressed', String(on));
      control.textContent =
        noun === 'screen'
          ? on
            ? 'Stop sharing'
            : 'Share screen'
          : on
            ? 'Turn ' + noun + ' off'
            : 'Turn ' + noun + ' on';
    }
    mic.disabled =
      !isConnected() || !state.meeting.config.microphone || !state.member?.mic;
    camera.disabled = !isConnected() || !state.meeting.config.camera;
    screen.disabled =
      !capture &&
      (!isConnected() ||
        !navigator.mediaDevices?.getDisplayMedia ||
        !state.member?.share ||
        Boolean(state.presenter && state.presenter !== state.member.id));
    screen.title = !navigator.mediaDevices?.getDisplayMedia
      ? 'Screen capture is unavailable in this browser.'
      : !state.member?.share
        ? 'The host controls presentation permissions.'
        : state.presenter && state.presenter !== state.member.id
          ? 'Someone else is presenting.'
          : 'Share a screen, window or browser tab';
    const hand = controls.querySelector('[data-control=hand]');
    const raised = Boolean(
      roster().find((item) => item.id === state.member?.id)?.raised,
    );
    hand.textContent = raised ? 'Lower hand' : 'Raise hand';
    hand.setAttribute('aria-pressed', String(raised));
    const chat = controls.querySelector('[data-control=chat]');
    chat.hidden = !state.meeting.config.chat;
    chat.textContent = unread ? 'Chat (' + unread + ')' : 'Chat';
    const end = controls.querySelector('[data-control=end]');
    end.hidden = state.member?.role !== 'host';
    if (presentationInfo) {
      const sharing = shared();
      presentationInfo.hidden = !sharing && !capture;
      presentationInfo.textContent = capture
        ? 'You are sharing your screen · ' + time(Date.now() - captureStarted)
        : sharing
          ? sharing.person.name + ' is presenting'
          : '';
    }
  }
  function removeTrack(sid) {
    const item = tracks.get(sid);
    if (!item) return;
    item.track.detach(item.element);
    item.element.remove();
    tracks.delete(sid);
  }
  function attach(track, pub, person) {
    if (
      !track ||
      !pub.trackSid ||
      tracks.has(pub.trackSid) ||
      (person === local() && track.kind === 'audio')
    )
      return;
    const element = track.attach();
    element.dataset.source = pub.source;
    element.dataset.identity = person.identity;
    if (track.kind === 'video') {
      element.playsInline = true;
      element.autoplay = true;
      element.muted = true;
    } else {
      $('#meet-audio')?.append(element);
    }
    tracks.set(pub.trackSid, {
      track,
      pub,
      person,
      element,
      source: pub.source,
    });
    renderStage();
  }
  function renderStage() {
    if (!stage || !room) return;
    const screen = shared();
    const ids = [local(), ...room.remoteParticipants.values()];
    const selected = pinned || room.activeSpeakers[0]?.identity;
    const spotlight = layout === 'speaker' && selected;
    const isPresenting = screen && layout !== 'gallery';
    const marker = JSON.stringify([
      layout,
      pinned,
      spotlight,
      screen?.pub.trackSid,
      ids.map((item) => [
        item.identity,
        item.isSpeaking,
        item.connectionQuality,
        [...item.trackPublications.values()].map((p) => [
          p.trackSid,
          p.isMuted,
          tracks.has(p.trackSid),
        ]),
      ]),
    ]);
    if (marker === lastStage) return;
    lastStage = marker;
    const grid = el('div', {
      class: 'meet-tiles' + (isPresenting ? ' meet-tiles-strip' : ''),
    });
    for (const user of ids) {
      if (spotlight && user.identity !== selected && !isPresenting) continue;
      const name = user.name || 'Participant';
      const camera = [...tracks.values()].find(
        (t) =>
          t.person.identity === user.identity &&
          t.source === source.Camera &&
          !t.pub.isMuted,
      );
      const tile = el(
        'article',
        { class: 'meet-tile' + (user.isSpeaking ? ' meet-speaking' : '') },
        camera?.element ||
          el(
            'div',
            { class: 'meet-avatar', 'aria-hidden': 'true' },
            name.trim().slice(0, 2).toUpperCase(),
          ),
        el(
          'div',
          { class: 'meet-tile-label' },
          el(
            'span',
            {},
            name +
              (user === local() ? ' (you)' : '') +
              (user.isSpeaking ? ' · Speaking' : ''),
          ),
          button(
            user.identity === pinned ? 'Unpin' : 'Pin',
            () => {
              pinned = pinned === user.identity ? null : user.identity;
              layout = pinned ? 'speaker' : 'auto';
              renderStage();
            },
            'meet-pin',
            { 'aria-label': 'Pin or unpin ' + name },
          ),
          el(
            'small',
            {},
            user.connectionQuality && user.connectionQuality !== 'unknown'
              ? user.connectionQuality
              : '',
          ),
        ),
      );
      grid.append(tile);
    }
    if (isPresenting) {
      const presentation = el(
        'div',
        { class: 'meet-presentation' },
        screen.element,
      );
      const bar = el(
        'div',
        { class: 'meet-present-actions' },
        button('Fit / actual size', () =>
          presentation.classList.toggle('meet-actual'),
        ),
        button(
          document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen',
          () =>
            act(async () => {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await $('#meet-app').requestFullscreen();
            }),
        ),
      );
      stage.replaceChildren(
        el(
          'section',
          {
            class: 'meet-presentation-shell',
            'aria-label': screen.person.name + ' presentation',
          },
          presentation,
          bar,
        ),
        grid,
      );
    } else stage.replaceChildren(grid);
    refreshControls();
  }
  function renderChat() {
    if (!chatArea || !chatForm) return;
    const messages = state.messages || [];
    const signature = JSON.stringify(messages.map((item) => item.id));
    if (signature === lastMessages) return;
    if (messages.length && newest && panel !== 'chat') {
      const index = messages.findIndex((item) => item.id === newest);
      unread += messages
        .slice(index + 1)
        .filter((item) => item.author !== state.member.id).length;
    }
    newest = messages.at(-1)?.id || null;
    lastMessages = signature;
    const priorScroll = chatArea.scrollTop,
      atBottom =
        chatArea.scrollHeight - priorScroll - chatArea.clientHeight < 68;
    chatArea.replaceChildren(
      ...messages.map((item) =>
        el(
          'article',
          { class: 'meet-message' },
          el(
            'div',
            {},
            el('strong', {}, item.name),
            el(
              'time',
              { datetime: new Date(item.created).toISOString() },
              new Date(item.created).toLocaleTimeString('en-ZA', {
                hour: '2-digit',
                minute: '2-digit',
              }),
            ),
            manager(state.member) &&
              button(
                'Delete',
                () => act(() => action('delete-chat', item.id)),
                'meet-subtle',
                { 'aria-label': 'Delete message from ' + item.name },
              ),
          ),
          el('p', {}, ...chatParts(item.body)),
        ),
      ),
    );
    chatArea.scrollTop = atBottom ? chatArea.scrollHeight : priorScroll;
  }
  function renderPeople() {
    if (!rosterArea) return;
    const signature = JSON.stringify([
      roster(),
      state.waiting,
      state.member?.role,
      state.meeting.locked,
      state.presenter,
    ]);
    if (signature === lastRoster) return;
    lastRoster = signature;
    const rows = roster().map((item) => {
      const editable =
        manager(state.member) &&
        item.id !== state.member.id &&
        item.role !== 'host' &&
        (item.role !== 'moderator' || state.member.role === 'host');
      const operations = editable
        ? el(
            'details',
            {},
            el('summary', {}, 'Manage ' + item.name),
            el(
              'div',
              { class: 'meet-actions' },
              button('Mute', () => act(() => action('mute', item.id))),
              button('Ask to unmute', () =>
                act(() => action('unmute-request', item.id)),
              ),
              button('Allow screen sharing', () =>
                act(() => action('sharing', item.id, true)),
              ),
              button('Revoke screen sharing', () =>
                act(() => action('sharing', item.id, false)),
              ),
              state.member.role === 'host' &&
                button('Disable microphone publishing', () =>
                  act(() => action('microphone', item.id, false)),
                ),
              state.member.role === 'host' &&
                button('Enable microphone publishing', () =>
                  act(() => action('microphone', item.id, true)),
                ),
              state.member.role === 'host' &&
                button(
                  item.role === 'moderator'
                    ? 'Revoke moderator'
                    : 'Make moderator',
                  () =>
                    act(() =>
                      action('promote', item.id, item.role !== 'moderator'),
                    ),
                ),
              state.member.role === 'host' &&
                item.role !== 'guest' &&
                button('Transfer host', () =>
                  act(() => action('transfer', item.id)),
                ),
              button(
                'Remove participant',
                () => act(() => action('remove', item.id)),
                'meet-danger',
              ),
            ),
          )
        : null;
      return el(
        'li',
        {},
        el('strong', {}, item.name),
        el(
          'span',
          {},
          ' · ' + item.role + (item.raised ? ' · Hand raised' : ''),
        ),
        operations,
      );
    });
    const waiting = (state.waiting || []).map((item) =>
      el(
        'li',
        {},
        el('strong', {}, item.name),
        el(
          'div',
          { class: 'meet-actions' },
          button('Admit ' + item.name, () =>
            act(() => action('admit', item.id)),
          ),
          button('Reject ' + item.name, () =>
            act(() => action('reject', item.id)),
          ),
        ),
      ),
    );
    rosterArea.replaceChildren(
      ...[
        state.member.role === 'host' &&
          button(state.meeting.locked ? 'Unlock room' : 'Lock room', () =>
            act(() => action('lock', null, !state.meeting.locked)),
          ),
        waiting.length
          ? el(
              'section',
              {},
              el('h3', {}, 'Waiting room'),
              el('ul', { class: 'meet-roster' }, waiting),
            )
          : null,
        el('h3', {}, 'In the meeting'),
        el('ul', { class: 'meet-roster' }, rows),
      ].filter(Boolean),
    );
  }
  function selectPanel(value) {
    panel = value;
    if (value === 'chat') unread = 0;
    for (const region of sidebar.querySelectorAll('[data-panel]'))
      region.hidden = region.dataset.panel !== value;
    sidebar.hidden = value === 'none';
    for (const control of controls.querySelectorAll('[data-panel-toggle]'))
      control.setAttribute(
        'aria-expanded',
        String(value === control.dataset.panelToggle),
      );
    if (value === 'chat') chatArea.scrollTop = chatArea.scrollHeight;
    refreshControls();
  }
  async function deviceOptions(container) {
    let devices = [];
    try {
      devices = await navigator.mediaDevices.enumerateDevices();
    } catch {}
    const controls = [
      [
        'audioinput',
        'Microphone',
        selectedMic,
        (value) => {
          selectedMic = value;
          return room?.switchActiveDevice('audioinput', value);
        },
      ],
      [
        'videoinput',
        'Camera',
        selectedCamera,
        (value) => {
          selectedCamera = value;
          return room?.switchActiveDevice('videoinput', value);
        },
      ],
      [
        'audiooutput',
        'Speaker',
        selectedSpeaker,
        (value) => {
          selectedSpeaker = value;
          return room?.switchActiveDevice('audiooutput', value);
        },
      ],
    ];
    container.replaceChildren(
      ...controls
        .filter(
          ([kind]) =>
            kind !== 'audiooutput' ||
            typeof HTMLMediaElement.prototype.setSinkId === 'function',
        )
        .map(([kind, label, chosen, change]) => {
          const entries = devices.filter((d) => d.kind === kind && d.deviceId);
          const control = el(
            'select',
            {
              onchange: (event) =>
                act(async () => {
                  await change(event.target.value);
                }),
            },
            el('option', { value: 'default' }, 'System default'),
            entries.map((d, i) =>
              el(
                'option',
                { value: d.deviceId },
                d.label || label + ' ' + (i + 1),
              ),
            ),
          );
          if (
            chosen &&
            [...control.options].some((option) => option.value === chosen)
          )
            control.value = chosen;
          return field(label, control);
        }),
    );
  }
  async function playAudio() {
    await room.startAudio();
    playing = true;
    $('#meet-audio-enable').hidden = true;
  }
  async function toggleCapture() {
    if (capture) {
      await stopCapture();
      return;
    }
    if (
      !isConnected() ||
      !state.member.share ||
      (state.presenter && state.presenter !== state.member.id)
    )
      throw Error('Screen sharing is not available right now.');
    if (!navigator.mediaDevices.getDisplayMedia)
      throw Error(
        'This browser can view a presentation but cannot capture a screen.',
      );
    const settings = viewQuality[quality];
    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: settings.width },
          height: { ideal: settings.height },
          frameRate: { ideal: settings.frameRate },
        },
        audio: true,
      });
    } catch (error) {
      throw new Error(
        error.name === 'NotAllowedError'
          ? 'Screen sharing was cancelled or permission was denied.'
          : 'The browser could not capture this display.',
        { cause: error },
      );
    }
    capture = stream;
    captureStarted = Date.now();
    const video = stream.getVideoTracks()[0];
    if (!video) {
      await stopCapture();
      throw Error('The browser did not provide a display track.');
    }
    video.contentHint = quality === 'motion' ? 'motion' : 'detail';
    video.addEventListener('ended', () => void stopCapture(), { once: true });
    try {
      await api(endpoint + '/share', { active: true });
      for (
        let count = 0;
        count < 24 &&
        capture &&
        !local().permissions?.canPublishSources?.includes(3);
        count++
      )
        await pause(50);
      if (capture !== stream || video.readyState !== 'live' || !isConnected())
        throw Error('The presentation stopped before it could start.');
      await local().publishTrack(video, {
        source: source.ScreenShare,
        simulcast: true,
        screenShareEncoding: {
          maxBitrate:
            quality === 'high'
              ? 4800000
              : quality === 'low'
                ? 1250000
                : 3000000,
          maxFramerate: settings.frameRate,
        },
      });
      const audio = stream.getAudioTracks()[0];
      if (audio && audio.readyState === 'live')
        await local().publishTrack(audio, { source: source.ScreenShareAudio });
      refreshControls();
    } catch (error) {
      await stopCapture();
      throw error;
    }
  }
  async function stopCapture() {
    const stream = capture;
    capture = null;
    if (!stream) return;
    for (const track of stream.getTracks()) {
      track.stop();
      await local()
        ?.unpublishTrack(track, true)
        .catch(() => {});
    }
    refreshControls();
    await api(endpoint + '/share', { active: false }).catch(() => {});
  }
  function teardown() {
    clearInterval(controlsTimer);
    sse?.close();
    sse = null;
    disposePreview();
    const captured = capture;
    capture = null;
    captured?.getTracks().forEach((track) => track.stop());
    room?.disconnect(true).catch(() => {});
    for (const sid of tracks.keys()) removeTrack(sid);
  }
  function closeView(title, description) {
    if (released) return;
    released = true;
    teardown();
    app.classList.remove('meet-room-shell');
    app.replaceChildren(
      heading(title, description),
      el(
        'div',
        { class: 'meet-actions' },
        link('Return to Meet', '/meet/', 'meet-primary'),
        link('Dashboard', '/meet/dashboard'),
      ),
    );
    status('');
    app.focus();
  }
  async function leave(end) {
    if (end && !confirm('End this meeting for everyone?')) return;
    if (end) await action('end');
    else {
      await stopCapture();
      try {
        await api(endpoint + '/leave', {});
      } finally {
        closeView(
          'You left the meeting',
          'You can use the original invitation to rejoin when entry is open.',
        );
      }
    }
    if (end) closeView('Meeting ended', 'Everyone has been disconnected.');
  }
  function update(next) {
    const serial = JSON.stringify(next);
    if (serial === lastState || released) return;
    lastState = serial;
    state = next;
    if (next.meeting.ended || next.meeting.expires < Date.now())
      return closeView(
        'Meeting ended',
        'The host ended the meeting or the invitation expired.',
      );
    if (['removed', 'rejected'].includes(next.member.status))
      return closeView(
        'Entry declined',
        'The host removed you or did not admit you.',
      );
    if (next.member.status === 'waiting') return;
    if (next.member.status !== 'admitted') return;
    if (!room && !connecting) {
      void connect();
      return;
    }
    if (
      capture &&
      (!next.member.share ||
        (next.presenter && next.presenter !== next.member.id))
    )
      void stopCapture();
    if (!next.member.mic && local()?.isMicrophoneEnabled)
      void local().setMicrophoneEnabled(false);
    if (roomInfo)
      roomInfo.textContent =
        (next.meeting.locked ? 'Locked · ' : '') +
        roster().length +
        ' participants';
    renderPeople();
    renderChat();
    refreshControls();
  }
  function openEvents() {
    sse?.close();
    sse = new EventSource('/api/meet' + endpoint + '/events');
    sse.onmessage = (event) => update(JSON.parse(event.data));
    sse.addEventListener('notice', (event) => status(JSON.parse(event.data)));
    sse.onerror = () => {
      if (!released) status('Meeting controls are reconnecting…');
    };
    sse.onopen = () => {
      if (!released) status('');
    };
  }
  function makeRoom() {
    const client = new Room({
      adaptiveStream: true,
      dynacast: true,
      reconnectPolicy: new DefaultReconnectPolicy([
        0, 500, 1300, 2500, 5000, 8000,
      ]),
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        deviceId: selectedMic || undefined,
      },
      videoCaptureDefaults: { deviceId: selectedCamera || undefined },
    });
    client.on(RoomEvent.TrackSubscribed, attach);
    client.on(RoomEvent.TrackUnsubscribed, (_track, pub) => {
      removeTrack(pub.trackSid);
      renderStage();
    });
    client.on(RoomEvent.LocalTrackPublished, (pub, p) =>
      attach(pub.track, pub, p),
    );
    client.on(RoomEvent.LocalTrackUnpublished, (pub) => {
      removeTrack(pub.trackSid);
      renderStage();
      if (pub.source === source.ScreenShare && capture) void stopCapture();
    });
    for (const event of [
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.ActiveSpeakersChanged,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.ConnectionQualityChanged,
    ]) {
      client.on(event, () => {
        renderStage();
        refreshControls();
      });
    }
    client.on(RoomEvent.AudioPlaybackStatusChanged, () => {
      const enable = $('#meet-audio-enable');
      if (enable) enable.hidden = client.canPlaybackAudio;
    });
    client.on(RoomEvent.Reconnecting, () => {
      status('Connection interrupted. Reconnecting…');
      refreshControls();
    });
    client.on(RoomEvent.Reconnected, () => {
      status('Back in the meeting.');
      renderStage();
      refreshControls();
    });
    client.on(RoomEvent.Disconnected, () => {
      if (released || !connectedOnce || connecting || restarting) return;
      if (capture) void stopCapture();
      for (const sid of tracks.keys()) removeTrack(sid);
      lastStage = '';
      renderStage();
      refreshControls();
      status('Media connection lost. Trying a fresh connection…');
      void recover();
    });
    client.localParticipant.on(
      ParticipantEvent.ParticipantPermissionsChanged,
      refreshControls,
    );
    return client;
  }
  async function recover() {
    if (restarting || released) return;
    restarting = true;
    try {
      for (const delay of [700, 1600, 3500]) {
        await pause(delay);
        if (released) return;
        try {
          const fresh = await api(endpoint);
          if (fresh.meeting.ended || fresh.member?.status !== 'admitted') {
            closeView(
              'Meeting connection ended',
              'You are no longer admitted to this room.',
            );
            return;
          }
          const token = await api(endpoint + '/token', {});
          await room.connect(token.serverUrl, token.token);
          if (playing) await room.startAudio().catch(() => {});
          status('Back in the meeting. Turn on your devices when ready.');
          lastStage = '';
          renderStage();
          refreshControls();
          return;
        } catch {}
      }
      status('Could not reconnect. Try again or leave the meeting.', 'error');
      if (reconnectButton) reconnectButton.hidden = false;
    } finally {
      restarting = false;
    }
  }
  function meetingLayout() {
    stage = el('section', {
      class: 'meet-stage',
      'aria-label': 'Participant video',
    });
    roomInfo = el(
      'span',
      { class: 'meet-room-info' },
      roster().length + ' participants',
    );
    connectionInfo = el(
      'span',
      { class: 'meet-connection', role: 'status' },
      'Connecting',
    );
    clock = el('time', { class: 'meet-clock' }, '00:00:00');
    presentationInfo = el('p', {
      class: 'meet-present-indicator',
      hidden: true,
      role: 'status',
    });
    rosterArea = el('div', { 'data-panel': 'people', class: 'meet-panel' });
    chatArea = el('div', {
      class: 'meet-chat-log',
      role: 'log',
      'aria-label': 'Meeting messages',
    });
    outgoing = el('input', {
      name: 'message',
      maxlength: 1500,
      required: true,
      autocomplete: 'off',
    });
    chatForm = el(
      'form',
      { class: 'meet-chat-form' },
      field('Message', outgoing),
      el('button', { class: 'meet-primary' }, 'Send'),
    );
    chatForm.onsubmit = (event) => {
      event.preventDefault();
      const body = outgoing.value.trim();
      if (body)
        void act(async () => {
          await api(endpoint + '/chat', { text: body });
          outgoing.value = '';
          outgoing.focus();
        }, chatForm.querySelector('button'));
    };
    const devices = el('div', { class: 'meet-device-fields' });
    const config = el(
      'div',
      { class: 'meet-panel', 'data-panel': 'devices', hidden: true },
      el('h3', {}, 'Devices and display'),
      devices,
      el(
        'div',
        { class: 'meet-actions' },
        button('Refresh devices', () => act(() => deviceOptions(devices))),
      ),
      el(
        'label',
        {},
        el('span', {}, 'Presentation quality'),
        el(
          'select',
          {
            onchange: (event) => {
              quality = event.target.value;
            },
          },
          el('option', { value: 'document' }, '1080p · document'),
          el('option', { value: 'low' }, '720p · low bandwidth'),
          el('option', { value: 'motion' }, '1080p · motion'),
          el('option', { value: 'high' }, '1440p · high quality'),
        ),
      ),
      el(
        'label',
        {},
        el('span', {}, 'Layout'),
        el(
          'select',
          {
            onchange: (event) => {
              layout = event.target.value;
              renderStage();
            },
          },
          el('option', { value: 'auto' }, 'Auto presentation'),
          el('option', { value: 'gallery' }, 'Gallery'),
          el('option', { value: 'speaker' }, 'Speaker / pinned'),
        ),
      ),
    );
    sidebar = el(
      'aside',
      { class: 'meet-side', 'aria-label': 'Meeting sidebar' },
      rosterArea,
      el(
        'div',
        { class: 'meet-panel', 'data-panel': 'chat', hidden: true },
        el('h3', {}, 'Meeting chat'),
        chatArea,
        chatForm,
      ),
      el(
        'div',
        { class: 'meet-panel', 'data-panel': 'info', hidden: true },
        el('h3', {}, 'Meeting information'),
        invitation(state.meeting),
        link('Privacy', '/meet/privacy'),
      ),
      config,
    );
    const control = (name, label, fn, cls = '') =>
      button(
        label,
        async (event) => {
          await act(fn, event.currentTarget);
          refreshControls();
        },
        cls,
        { 'data-control': name },
      );
    const openPanel = (value, label) =>
      button(
        label,
        () => {
          selectPanel(panel === value ? 'none' : value);
          if (value === 'devices' && panel === value)
            void deviceOptions(devices);
        },
        '',
        {
          'data-panel-toggle': value,
          'data-control': value,
          'aria-expanded': 'false',
        },
      );
    reconnectButton = button('Retry connection', () => void recover(), '', {
      hidden: true,
    });
    controls = el(
      'div',
      { class: 'meet-toolbar', 'aria-label': 'Meeting controls' },
      control('mic', 'Turn microphone on', () =>
        local().setMicrophoneEnabled(!local().isMicrophoneEnabled),
      ),
      control('camera', 'Turn camera on', () =>
        local().setCameraEnabled(!local().isCameraEnabled),
      ),
      control('screen', 'Share screen', toggleCapture, 'meet-primary'),
      openPanel('people', 'Participants'),
      openPanel('chat', 'Chat'),
      openPanel('info', 'Invitation'),
      openPanel('devices', 'Settings'),
      control('hand', 'Raise hand', () =>
        action(
          'hand',
          null,
          !roster().find((item) => item.id === state.member.id)?.raised,
        ),
      ),
      control('leave', 'Leave', () => leave(false), 'meet-danger'),
      control('end', 'End for everyone', () => leave(true), 'meet-danger'),
      reconnectButton,
    );
    app.classList.add('meet-room-shell');
    app.replaceChildren(
      el(
        'header',
        { class: 'meet-room-header' },
        el('h1', {}, state.meeting.title),
        clock,
        roomInfo,
        connectionInfo,
      ),
      presentationInfo,
      el('div', { class: 'meet-stage-layout' }, stage, sidebar),
      el('div', { id: 'meet-audio', 'aria-hidden': 'true' }),
      button('Enable audio playback', () => act(playAudio), 'meet-primary', {
        id: 'meet-audio-enable',
        hidden: true,
      }),
      controls,
    );
    selectPanel(panel);
    lastStage = '';
    lastRoster = '';
    lastMessages = '';
    renderStage();
    renderPeople();
    renderChat();
    clearInterval(controlsTimer);
    controlsTimer = setInterval(() => {
      clock.textContent = time(
        Date.now() - (state.meeting.started || roomStarted),
      );
      refreshControls();
    }, 1000);
    app.focus();
  }
  async function connect() {
    if (connecting || released) return;
    connecting = true;
    try {
      if (!mediaReady)
        throw Error(
          'This browser needs a secure context and WebRTC support to connect.',
        );
      if (!state.ready)
        throw Error('The self-hosted LiveKit server is not configured.');
      status('Connecting to the meeting…');
      const token = await api(endpoint + '/token', {});
      if (released) return;
      room = makeRoom();
      meetingLayout();
      await room.connect(token.serverUrl, token.token);
      if (released) return;
      connectedOnce = true;
      renderStage();
      status('');
      if (startMic && state.meeting.config.microphone && state.member.mic)
        await local()
          .setMicrophoneEnabled(true)
          .catch(() =>
            message(
              'Microphone permission was unavailable. You can stay in the meeting.',
            ),
          );
      if (startCam && state.meeting.config.camera)
        await local()
          .setCameraEnabled(true)
          .catch(() =>
            message(
              'Camera permission was unavailable. You can stay in the meeting.',
            ),
          );
      if (selectedSpeaker)
        await room
          .switchActiveDevice('audiooutput', selectedSpeaker)
          .catch(() => {});
      $('#meet-audio-enable').hidden = room.canPlaybackAudio;
      refreshControls();
    } catch (error) {
      await room?.disconnect(true).catch(() => {});
      room = null;
      if (released) return;
      app.classList.remove('meet-room-shell');
      app.replaceChildren(
        heading('Could not connect to the meeting', error.message),
        button('Retry connection', () => void connect(), 'meet-primary'),
        link('Return to Meet', '/meet/'),
      );
      status(error.message, 'error');
    } finally {
      connecting = false;
    }
  }
  async function microphonePreview() {
    if (!startMic) {
      audioInput?.getTracks().forEach((track) => track.stop());
      audioInput = null;
      cancelAnimationFrame(meterFrame);
      previewMeter.value = 0;
      return;
    }
    audioInput?.getTracks().forEach((track) => track.stop());
    audioInput = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: selectedMic || undefined,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    if (!audioContext) audioContext = new AudioContext();
    await audioContext.resume();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    audioContext.createMediaStreamSource(audioInput).connect(analyser);
    const wave = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(wave);
      previewMeter.value = Math.min(
        1,
        Math.sqrt(
          wave.reduce((sum, n) => sum + ((n - 128) / 128) ** 2, 0) /
            wave.length,
        ) * 6,
      );
      meterFrame = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(meterFrame);
    tick();
  }
  async function prejoin() {
    const r = detail.meeting,
      at = Date.now();
    if (r.ended)
      return closeView('Meeting ended', 'This invitation is closed.');
    if (r.expires <= at)
      return closeView(
        'Invitation expired',
        'Ask the host for a new invitation.',
      );
    if (['removed', 'rejected'].includes(detail.member?.status))
      return closeView(
        'Entry declined',
        'Ask the host for help with this invitation.',
      );
    const dateLabel = new Date(r.scheduled).toLocaleString('en-ZA', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const cameraPreview = el('video', {
      autoplay: true,
      muted: true,
      playsinline: true,
      class: 'meet-preview-video',
      hidden: true,
    });
    cameraPreview.muted = true;
    const placeholder = el('p', {}, 'Camera is off');
    previewMeter = el('meter', {
      min: 0,
      max: 1,
      value: 0,
      'aria-label': 'Microphone input level',
    });
    const devices = el('div', { class: 'meet-device-fields' });
    const camToggle = check('Enable camera when joining', 'camera');
    const micToggle = check('Enable microphone when joining', 'microphone');
    const cameraControl = camToggle.querySelector('input'),
      micControl = micToggle.querySelector('input');
    cameraControl.onchange = () =>
      void act(async () => {
        startCam = cameraControl.checked;
        if (preview) preview.getTracks().forEach((track) => track.stop());
        preview = null;
        cameraPreview.hidden = true;
        placeholder.hidden = false;
        if (startCam) {
          try {
            preview = await navigator.mediaDevices.getUserMedia({
              video: { deviceId: selectedCamera || undefined },
            });
          } catch {
            cameraControl.checked = false;
            startCam = false;
            throw Error(
              'Camera permission was unavailable. You can join without it.',
            );
          }
          cameraPreview.srcObject = preview;
          cameraPreview.hidden = false;
          placeholder.hidden = true;
          await deviceOptions(devices);
        }
      });
    micControl.onchange = () =>
      void act(async () => {
        startMic = micControl.checked;
        try {
          await microphonePreview();
        } catch {
          startMic = false;
          micControl.checked = false;
          throw Error(
            'Microphone permission was unavailable. You can join without it.',
          );
        }
        await deviceOptions(devices);
      });
    devices.addEventListener('change', (event) => {
      if (
        event.target.closest('label')?.textContent.startsWith('Camera') &&
        startCam
      )
        cameraControl.onchange();
      if (
        event.target.closest('label')?.textContent.startsWith('Microphone') &&
        startMic
      )
        micControl.onchange();
    });
    const form = el(
      'form',
      { class: 'meet-form meet-prejoin-form' },
      input('Display name', 'name', 'text', {
        maxlength: 60,
        required: true,
        value: detail.member?.name || account.username,
        autocomplete: 'nickname',
      }),
      r.password &&
        !detail.owner &&
        !detail.member &&
        input('Meeting password', 'password', 'password', {
          maxlength: 128,
          required: true,
        }),
      el(
        'button',
        { class: 'meet-primary', disabled: !mediaReady || !detail.ready },
        detail.member?.status === 'admitted'
          ? 'Rejoin meeting'
          : 'Join meeting',
      ),
      !account.username && logoutPrompt(),
      link('Meeting privacy', '/meet/privacy'),
    );
    form.onsubmit = (event) => {
      event.preventDefault();
      void act(async () => {
        const next = await api(
          endpoint + '/join',
          Object.fromEntries(new FormData(form)),
        );
        disposePreview();
        if (next.member.status === 'waiting') {
          app.replaceChildren(
            heading(
              'Waiting for the host',
              'You’ll enter after the host admits you.',
            ),
            button('Cancel request', () => void act(() => leave(false))),
          );
        }
        openEvents();
        update(next);
      }, form.querySelector('button'));
    };
    const upcoming = r.scheduled > at,
      restricted = !r.config.guest && !account.username;
    app.replaceChildren(
      ...[
        heading(r.title, r.description),
        upcoming
          ? el('p', {}, 'This meeting opens ' + dateLabel + '.')
          : restricted
            ? el('p', {}, 'This meeting requires a TitanByte account.')
            : null,
        upcoming || restricted
          ? restricted && logoutPrompt()
          : el(
              'div',
              { class: 'meet-prejoin' },
              el(
                'section',
                {
                  class: 'meet-prejoin-devices',
                  'aria-label': 'Camera and microphone check',
                },
                el(
                  'div',
                  { class: 'meet-preview' },
                  cameraPreview,
                  placeholder,
                ),
                el(
                  'div',
                  { class: 'meet-flags' },
                  r.config.camera && mediaReady && camToggle,
                  r.config.microphone && mediaReady && micToggle,
                ),
                el(
                  'div',
                  { class: 'meet-meter' },
                  'Microphone level',
                  previewMeter,
                ),
                devices,
              ),
              form,
            ),
      ].filter(Boolean),
    );
    if (!mediaReady)
      message('Use a supported browser over HTTPS or localhost to join.');
    else if (!detail.ready)
      message('Calling requires a configured LiveKit server.');
    else if (upcoming)
      setTimeout(
        () => window.location.reload(),
        Math.min(3600000, r.scheduled - at + 100),
      );
    if (!upcoming && !restricted && mediaReady) await deviceOptions(devices);
  }
  window.addEventListener('pagehide', teardown, { once: true });
  await prejoin();
}

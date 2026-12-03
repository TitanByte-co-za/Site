import {
  app,
  el,
  button,
  link,
  input,
  field,
  select,
  check,
  api,
  act,
  status,
  heading,
  login,
  invitation,
  date,
} from './common.mjs';
const locationPath = location.pathname.replace(/\/$/, '');
const signed = await api('/account').catch((error) => {
  status(error.message, 'error');
  return {};
});
const access = [
  ['link', 'Invitation link'],
  ['private', 'Private · approval required'],
];
const policies = [
  ['all', 'Everyone'],
  ['host', 'Host only'],
  ['moderators', 'Host and moderators'],
  ['individual', 'Individually approved'],
];
function settings(account, meeting) {
  const prefs = meeting?.config || {};
  const groups = el(
    'div',
    { class: 'meet-fields' },
    input('Meeting title', 'title', 'text', {
      required: true,
      maxlength: 100,
      value: meeting?.title,
    }),
    field(
      'Description (optional)',
      el(
        'textarea',
        { name: 'description', maxlength: 1000 },
        meeting?.description || '',
      ),
    ),
    select('Access', 'access', access, prefs.private ? 'private' : 'link'),
    input('Meeting password (optional)', 'password', 'password', {
      minlength: 6,
      maxlength: 128,
      autocomplete: 'new-password',
    }),
    input('Participant limit', 'maxParticipants', 'number', {
      min: 2,
      max: account.maxParticipants,
      value: prefs.maxParticipants ?? account.maxParticipants,
      required: true,
    }),
    select('Who can share', 'sharing', policies, prefs.sharing),
  );
  if (!meeting || meeting.scheduled > Date.now()) {
    const local = (value) =>
      value
        ? new Date(value - new Date(value).getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16)
        : undefined;
    groups.append(
      input(
        'Scheduled start (optional, local time)',
        'scheduled',
        'datetime-local',
        { value: local(meeting?.scheduled) },
      ),
      input('Expires (optional, local time)', 'expires', 'datetime-local', {
        value: local(meeting?.expires),
      }),
    );
  }
  groups.append(
    el(
      'div',
      { class: 'meet-flags' },
      check('Allow guests', 'guest', prefs.guest ?? true),
      check('Use waiting room', 'waiting', prefs.waiting),
      check('Allow cameras', 'camera', prefs.camera ?? true),
      check('Allow microphones', 'microphone', prefs.microphone ?? true),
      check('Enable meeting chat', 'chat', prefs.chat ?? true),
      check('Retain chat after the meeting', 'retainChat', prefs.retainChat),
    ),
  );
  return groups;
}
const signIn = () =>
  app.replaceChildren(
    heading(
      'Sign in to TitanByte Meet',
      'Use your TitanByte account to host and manage meetings.',
    ),
    link(
      'Log in or create an account',
      login(locationPath === '/meet/new' ? locationPath : '/meet/dashboard'),
      'meet-primary',
    ),
  );
async function create(meeting) {
  if (!signed.username) return signIn();
  const form = el(
    'form',
    { class: 'meet-form' },
    settings(signed, meeting),
    el(
      'button',
      { class: 'meet-primary' },
      meeting ? 'Save meeting settings' : 'Create meeting',
    ),
  );
  const idempotency = crypto.randomUUID();
  form.onsubmit = (event) => {
    event.preventDefault();
    void act(async () => {
      const fields = Object.fromEntries(new FormData(form));
      for (const item of form.querySelectorAll('[type=checkbox]'))
        fields[item.name] = item.checked;
      for (const name of ['scheduled', 'expires'])
        if (fields[name]) fields[name] = new Date(fields[name]).toISOString();
      if (meeting) {
        if (!fields.password) delete fields.password;
        await api('/meetings/' + meeting.id + '/actions', {
          action: 'save-settings',
          ...fields,
        });
        status('Meeting settings saved.');
        return dashboard();
      }
      const created = await api('/meetings', fields, {
        'Idempotency-Key': idempotency,
      });
      const { meeting: record } = await api('/meetings/' + created.id);
      app.replaceChildren(
        heading('Your invitation is ready', record.title),
        invitation({ ...record, invite: created.invite }),
        el(
          'div',
          { class: 'meet-actions' },
          link('Open meeting', created.invite, 'meet-primary'),
          link('Go to dashboard', '/meet/dashboard'),
        ),
      );
    }, form.querySelector('button'));
  };
  app.replaceChildren(
    heading(
      meeting ? 'Meeting settings' : 'Start a meeting',
      'Create an invitation for now, or schedule a time.',
    ),
    form,
  );
  if (!signed.ready)
    status(
      'You can create invitations. Calling requires a configured LiveKit server.',
    );
}
function join() {
  const form = el(
    'form',
    { class: 'meet-form' },
    input('Invitation link or meeting ID', 'invite', 'text', {
      required: true,
      autocomplete: 'off',
    }),
    el('button', { class: 'meet-primary' }, 'Find meeting'),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    const value = form.elements.invite.value.trim().replace(/\/$/, '');
    const id = value.match(/(?:^|\/meet\/room\/)([\w-]{24})$/)?.[1];
    if (!id) {
      status('Enter a valid TitanByte meeting link or ID.', 'error');
      return;
    }
    location.assign('/meet/room/' + id);
  };
  app.replaceChildren(
    heading(
      'Join a meeting',
      'Use the link or meeting ID shared by your host.',
    ),
    form,
  );
}
async function dashboard() {
  if (!signed.username) return signIn();
  const { meetings, minutes, limits, hosting } = await api('/meetings');
  const history = locationPath === '/meet/history';
  const existing = history
    ? meetings.filter((room) => room.ended || room.expires < Date.now())
    : meetings.filter((room) => !room.ended && room.expires > Date.now());
  const rows = existing.map((room) => {
    const buttons = [link('Open invitation', room.invite)];
    if (!history)
      buttons.push(
        button('Meeting settings', () => act(() => create(room))),
        button('Cancel or end', () =>
          act(async () => {
            if (!confirm('End this meeting for everyone?')) return;
            await api('/meetings/' + room.id + '/actions', {
              action: 'cancel-scheduled',
            });
            await dashboard();
          }),
        ),
      );
    if (history)
      buttons.push(
        button('Delete history', () =>
          act(async () => {
            if (!confirm('Delete this meeting record and its saved chat?'))
              return;
            await api('/meetings/' + room.id + '/actions', {
              action: 'delete-history',
            });
            await dashboard();
          }),
        ),
      );
    return el(
      'article',
      { class: 'meet-list-item' },
      el(
        'div',
        {},
        el('h2', {}, room.title),
        el('p', {}, date(room.scheduled)),
      ),
      el('div', { class: 'meet-actions' }, buttons),
    );
  });
  app.replaceChildren(
    heading(
      history ? 'Meeting history' : 'Your meetings',
      history
        ? 'Ended and expired meetings you hosted.'
        : minutes +
            ' participant minutes this month · Up to ' +
            limits.participants +
            ' people per meeting',
    ),
    el(
      'p',
      {},
      Math.ceil(hosting.remainingMs / 60000) +
        ' of ' +
        hosting.minutes +
        ' hosting minutes available today. Resets at midnight SAST.',
    ),
    el(
      'div',
      { class: 'meet-actions' },
      link('Start a meeting', '/meet/new', 'meet-primary'),
      link('Join a meeting', '/meet/join'),
      link(
        history ? 'Upcoming meetings' : 'Meeting history',
        history ? '/meet/dashboard' : '/meet/history',
      ),
      signed.admin && link('Administration', '/meet/admin'),
      link('Privacy', '/meet/privacy'),
    ),
    el(
      'section',
      { class: 'meet-list' },
      rows.length
        ? rows
        : el(
            'p',
            {},
            history
              ? 'No previous meetings.'
              : 'No upcoming or active meetings.',
          ),
    ),
  );
}
async function admin() {
  const data = await api('/admin');
  const measures = [
    ['Active meetings', data.active],
    ['Connected participants', data.participants],
    ['Meeting history', data.history],
    ['Participant minutes', data.minutes],
    ['Media service', data.media ? 'Available' : 'Unavailable'],
    ['API errors since start', data.apiErrors],
    ['Application memory', Math.round(data.rss / 1048576) + ' MB'],
    ['Uptime', Math.floor(data.uptime / 60) + ' min'],
  ];
  const form = el(
    'form',
    { class: 'meet-form' },
    input('TitanByte username', 'username', 'text', {
      required: true,
      maxlength: 40,
    }),
    select('Meet access', 'action', [
      ['disable', 'Disable'],
      ['enable', 'Enable'],
    ]),
    el('button', { class: 'meet-primary' }, 'Apply account access'),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    void act(async () => {
      await api('/admin', Object.fromEntries(new FormData(form)));
      status('Account access updated.');
    });
  };
  app.replaceChildren(
    heading(
      'Meet administration',
      'Service health and moderation for authorised TitanByte operators.',
    ),
    el(
      'div',
      { class: 'meet-metrics' },
      measures.map(([label, value]) =>
        el('article', {}, el('h2', {}, label), el('strong', {}, String(value))),
      ),
    ),
    form,
    el('h2', {}, 'Active meetings'),
    ...data.rooms.map((room) =>
      el(
        'article',
        { class: 'meet-list-item' },
        el('code', {}, room.id),
        button('End meeting', () =>
          act(async () => {
            if (confirm('End this meeting for everyone?')) {
              await api('/admin', { id: room.id, action: 'end' });
              await admin();
            }
          }),
        ),
      ),
    ),
    el('h2', {}, 'Recent audit events'),
    el(
      'ul',
      {},
      data.audit.map((item) =>
        el('li', {}, date(item.created) + ' · ' + item.action),
      ),
    ),
  );
}
function privacy() {
  app.replaceChildren(
    heading(
      'Privacy in TitanByte Meet',
      'Review what is shared before joining a meeting.',
    ),
    el(
      'ul',
      { class: 'meet-privacy' },
      el(
        'li',
        {},
        'Your display name is visible to people in the room. Your devices remain off until you turn them on.',
      ),
      el(
        'li',
        {},
        'Only the display surface you choose in your browser is shared. TitanByte Meet does not record media.',
      ),
      el(
        'li',
        {},
        'Chat is temporary by default. The meeting host may explicitly enable retention.',
      ),
      el(
        'li',
        {},
        'Meeting records are retained for a configurable period. Hosts can delete ended meeting history.',
      ),
    ),
    el(
      'div',
      { class: 'meet-actions' },
      link('TitanByte privacy policy', '/legal/privacy/'),
      link('Contact TitanByte about your data', '/contact/'),
    ),
  );
}
try {
  if (locationPath.startsWith('/meet/room/'))
    await (
      await import('./room.bundle.mjs')
    ).startRoom(locationPath.split('/').pop(), signed);
  else if (locationPath === '/meet/new') await create();
  else if (locationPath === '/meet/join') join();
  else if (locationPath === '/meet/privacy') privacy();
  else if (locationPath === '/meet/admin') await admin();
  else await dashboard();
} catch (error) {
  app.replaceChildren(
    heading('Meet is unavailable', error.message),
    link('Return to TitanByte Meet', '/meet/', 'meet-primary'),
  );
}

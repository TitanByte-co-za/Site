import { $ } from './common.mjs';
const presentation = $('#demo-view');
const screen = $('#demo-screen');
const extra = $('#demo-extra');
presentation.addEventListener('click', () => {
  screen.hidden = !screen.hidden;
  presentation.setAttribute('aria-pressed', String(!screen.hidden));
  $('.meet-demo-body').classList.toggle('meet-demo-gallery', screen.hidden);
});
for (const [selector, example] of [
  ['#demo-chat', 'Alex M. · I’ve opened the project handover.'],
  [
    '#demo-invite',
    'In a meeting, copy the unique invitation URL from the Invitation panel.',
  ],
]) {
  const trigger = $(selector);
  trigger.addEventListener('click', () => {
    const expanded = trigger.getAttribute('aria-expanded') !== 'true';
    for (const other of ['#demo-chat', '#demo-invite'])
      $(other).setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-expanded', String(expanded));
    extra.textContent = expanded ? example : '';
    extra.hidden = !expanded;
  });
}
const metadata = document.createElement('script');
metadata.type = 'application/ld+json';
metadata.textContent = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'TitanByte Meet',
  applicationCategory: 'CommunicationApplication',
  operatingSystem: 'Web browser',
  url: 'https://titanbyte.co.za/meet/',
  publisher: { '@type': 'Organization', name: 'TitanByte' },
});
document.head.append(metadata);

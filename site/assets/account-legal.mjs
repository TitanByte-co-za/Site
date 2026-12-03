const escapeText = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

const records = document.querySelector('#accepted-terms');
const requests = document.querySelector('#privacy-requests');
const form = document.querySelector('#privacy-request-form');
const status = document.querySelector('#legal-status');
const labels = {
  access: 'Access personal information',
  correction: 'Correct personal information',
  deletion: 'Delete personal information',
  objection: 'Object to processing',
  'withdraw-consent': 'Withdraw consent',
  'direct-marketing': 'Object to direct marketing',
  export: 'Export personal information',
  'retention-restriction': 'Restrict retention',
  complaint: 'Submit a privacy complaint',
};

async function api(path, data) {
  const response = await fetch(
    '/api/legal/' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : undefined,
  );
  if (response.status === 401)
    throw Error('Sign in to access your legal and privacy records.');
  if (!response.ok)
    throw Error(
      'The request could not be completed. Try again or contact TitanByte.',
    );
  return response.json();
}

async function refreshRequests() {
  const data = await api('privacy-requests');
  requests.innerHTML = data.requests.length
    ? '<ul>' +
      data.requests
        .map(
          (item) =>
            '<li>' +
            escapeText(labels[item.category]) +
            ' · ' +
            escapeText(item.stage || 'submitted') +
            ' · Reference <code>' +
            escapeText(item.id) +
            '</code></li>',
        )
        .join('') +
      '</ul>'
    : '<p>No privacy requests submitted.</p>';
  return data.categories;
}
try {
  const [data, categories] = await Promise.all([
    api('acceptances'),
    refreshRequests(),
  ]);
  records.innerHTML = data.records.length
    ? '<ul>' +
      data.records
        .map(
          (record) =>
            '<li><a href="/api/legal/accepted-document/' +
            encodeURIComponent(record.id) +
            '">' +
            escapeText(record.document_id) +
            ' v' +
            escapeText(record.document_version) +
            '</a> · ' +
            escapeText(new Date(record.accepted_at).toLocaleString('en-ZA')) +
            (record.transaction_ref
              ? ' · ' + escapeText(record.transaction_ref)
              : '') +
            '</li>',
        )
        .join('') +
      '</ul>'
    : '<p>No contractual acceptance records.</p>';
  for (const category of categories)
    form.elements.category.add(new Option(labels[category], category));
  form.hidden = false;
} catch (error) {
  status.textContent = error.message;
}
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const submitted = await api('privacy-requests', {
      category: form.elements.category.value,
    });
    status.textContent =
      'Request reference ' +
      submitted.id +
      '. Contact TitanByte with this reference to arrange verification.';
    await refreshRequests();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

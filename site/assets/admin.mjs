import { formatMinorCurrency } from './currency.mjs';

const status = document.querySelector('#admin-status');
const summary = document.querySelector('#admin-summary');
const list = document.querySelector('#enquiry-list');
let canManageQuoteDrafts = false;
let quoteRenderSequence = 0;
let customerRenderSequence = 0;
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ],
  );

async function request(path, options = {}) {
  const response = await fetch('/api/company/admin' + path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(Error(data.error || 'Request failed.'), {
      status: response.status,
    });
  return data;
}

function showMessage(node, message) {
  node.textContent = message;
}

function customerContactField(labelText, name, type, maximum, value = '') {
  const label = document.createElement('label'),
    input = document.createElement('input');
  label.append(document.createTextNode(labelText));
  input.name = name;
  input.type = type;
  input.maxLength = maximum;
  input.value = value;
  label.append(input);
  return { label, input };
}

function buildCustomerContacts(customerId) {
  const details = document.createElement('details'),
    summaryLabel = document.createElement('summary'),
    form = document.createElement('form'),
    list = document.createElement('div'),
    formStatus = document.createElement('p'),
    name = customerContactField('Name', 'name', 'text', 100),
    title = customerContactField('Job title', 'contactTitle', 'text', 100),
    email = customerContactField('Email', 'email', 'email', 254),
    phone = customerContactField('Phone', 'phone', 'tel', 32),
    submit = document.createElement('button');
  details.dataset.customerContacts = '';
  summaryLabel.textContent = 'Customer contacts';
  form.dataset.contactForm = '';
  name.input.required = true;
  formStatus.setAttribute('role', 'status');
  submit.type = 'submit';
  submit.className = 'btn';
  submit.textContent = 'Add contact';
  form.append(
    name.label,
    title.label,
    email.label,
    phone.label,
    submit,
    formStatus,
  );
  list.dataset.contactList = '';
  details.append(summaryLabel, form, list);

  const makeContactCard = (contact, reload) => {
    const card = document.createElement('article'),
      heading = document.createElement('h4'),
      contactName = customerContactField(
        'Name',
        'name',
        'text',
        100,
        contact.name,
      ),
      contactTitle = customerContactField(
        'Job title',
        'contactTitle',
        'text',
        100,
        contact.contactTitle,
      ),
      contactEmail = customerContactField(
        'Email',
        'email',
        'email',
        254,
        contact.email,
      ),
      contactPhone = customerContactField(
        'Phone',
        'phone',
        'tel',
        32,
        contact.phone,
      ),
      save = document.createElement('button'),
      remove = document.createElement('button'),
      message = document.createElement('p');
    card.className = 'feature';
    heading.textContent = contact.name;
    contactName.input.required = true;
    save.type = 'button';
    save.className = 'btn secondary';
    save.textContent = 'Save contact';
    remove.type = 'button';
    remove.className = 'btn secondary';
    remove.textContent = 'Remove contact';
    message.setAttribute('role', 'status');
    card.append(
      heading,
      contactName.label,
      contactTitle.label,
      contactEmail.label,
      contactPhone.label,
      save,
      remove,
      message,
    );
    save.addEventListener('click', async () => {
      if (
        !contactEmail.input.value.trim() &&
        !contactPhone.input.value.trim()
      ) {
        showMessage(message, 'Enter an email address or phone number.');
        return;
      }
      save.disabled = true;
      try {
        await request('/customer-contacts/' + contact.id, {
          method: 'PATCH',
          body: JSON.stringify({
            name: contactName.input.value,
            contactTitle: contactTitle.input.value,
            email: contactEmail.input.value,
            phone: contactPhone.input.value,
          }),
        });
        showMessage(message, 'Contact updated.');
        await reload();
      } catch (error) {
        showMessage(message, error.message);
      } finally {
        save.disabled = false;
      }
    });
    remove.addEventListener('click', async () => {
      if (!window.confirm('Remove this customer contact?')) return;
      remove.disabled = true;
      try {
        await request('/customer-contacts/' + contact.id, {
          method: 'DELETE',
          body: JSON.stringify({}),
        });
        await reload();
      } catch (error) {
        showMessage(message, error.message);
        remove.disabled = false;
      }
    });
    return card;
  };

  const load = async () => {
    const profile = await request('/customers/' + customerId);
    if (!profile.contacts.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No additional contacts are recorded.';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(
      ...profile.contacts.map((contact) => makeContactCard(contact, load)),
    );
  };
  details.addEventListener('toggle', () => {
    if (details.open)
      void load().catch((error) => showMessage(status, error.message));
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!email.input.value.trim() && !phone.input.value.trim()) {
      showMessage(formStatus, 'Enter an email address or phone number.');
      return;
    }
    submit.disabled = true;
    try {
      await request('/customers/' + customerId + '/contacts', {
        method: 'POST',
        body: JSON.stringify({
          name: name.input.value,
          contactTitle: title.input.value,
          email: email.input.value,
          phone: phone.input.value,
        }),
      });
      form.reset();
      showMessage(formStatus, 'Contact added.');
      await load();
    } catch (error) {
      showMessage(formStatus, error.message);
    } finally {
      submit.disabled = false;
    }
  });
  return details;
}

function drawEnquiries(
  enquiries,
  assignees = [],
  emptyMessage = 'No matching enquiries.',
) {
  if (!enquiries.length) {
    list.innerHTML = `<p>${esc(emptyMessage)}</p>`;
    return;
  }
  list.replaceChildren(
    ...enquiries.map((item) => {
      const card = document.createElement('article');
      card.className = 'feature';
      card.innerHTML = `<h3>${esc(item.reference)} · ${esc(item.name)}</h3><p>${esc(item.service)} · ${esc(item.goal)} · ${esc(item.status)}${item.archivedAt ? ' · archived' : ''}</p><p>${esc(item.email)} ${item.phone ? `· ${esc(item.phone)}` : ''}</p>${assignees.length ? `<label>Assign to <select aria-label="Assignee for ${esc(item.reference)}"><option value="">Unassigned</option>${assignees.map((user) => `<option value="${user.id}">${esc(user.username)}</option>`).join('')}</select></label> ` : ''}<label>Status <select aria-label="Status for ${esc(item.reference)}"><option value="new">New</option><option value="in_progress">In progress</option><option value="waiting">Waiting</option><option value="converted">Converted</option><option value="closed">Closed</option></select></label> <label>Internal note <input maxlength="2000" aria-label="Internal note for ${esc(item.reference)}"></label> <button class="btn" type="button">Save update</button>${assignees.length ? ` <button class="btn secondary" data-archive type="button">${item.archivedAt ? 'Restore from archive' : 'Archive'}</button>` : ''}<p role="status"></p>`;
      const select = card.querySelector('select[aria-label^="Status"]');
      select.value = item.status;
      const assignee = card.querySelector('select[aria-label^="Assignee"]');
      if (assignee) assignee.value = item.assignedTo ?? '';
      card.querySelector('button').addEventListener('click', async (event) => {
        const button = event.currentTarget,
          note = card.querySelector('input').value.trim(),
          message = card.querySelector('[role="status"]');
        button.disabled = true;
        try {
          await request('/enquiries/' + item.id, {
            method: 'PATCH',
            body: JSON.stringify({
              status: select.value,
              ...(assignee
                ? { assignedTo: assignee.value ? Number(assignee.value) : null }
                : {}),
              ...(note ? { note } : {}),
            }),
          });
          showMessage(
            message,
            select.value === 'converted'
              ? 'Enquiry converted to a CRM prospect.'
              : 'Update saved.',
          );
          card.querySelector('input').value = '';
          await load();
        } catch (error) {
          showMessage(message, error.message);
        } finally {
          button.disabled = false;
        }
      });
      card
        .querySelector('[data-archive]')
        ?.addEventListener('click', async (event) => {
          const button = event.currentTarget;
          button.disabled = true;
          try {
            await request('/enquiries/' + item.id, {
              method: 'PATCH',
              body: JSON.stringify({ archived: !item.archivedAt }),
            });
            await load();
          } catch (error) {
            showMessage(card.querySelector('[role="status"]'), error.message);
            button.disabled = false;
          }
        });
      return card;
    }),
  );
}

function draftForm(customer, quote = null, onCancel = null) {
  const form = document.createElement('form');
  form.className = 'feature';
  form.innerHTML = `<h4>${quote ? 'Edit draft ' + esc(quote.reference) : 'Create an unapproved quote draft'}</h4>
    <label>Draft title <input name="title" maxlength="160" required value="${esc(quote?.title || '')}" placeholder="Describe the work"></label>
    <fieldset><legend>Optional draft calculations</legend><label>Currency code (optional) <input name="currency" maxlength="3" pattern="[A-Z]{3}" value="${esc(quote?.currency || '')}" autocomplete="off"></label><label>VAT rate in basis points (optional) <input name="vatRateBps" type="number" min="0" max="10000" step="1" value="${quote?.vat_rate_bps ?? ''}"></label><label>Discount amount in minor units (optional) <input name="discountCents" type="number" min="0" step="1" value="${quote?.discount_cents ?? ''}"></label><label>Draft expiry (optional) <input name="expiresOn" type="date" value="${esc(quote?.expires_on || '')}"></label><p>Choose the currency before entering prices. Currency sets how each integer minor-unit amount is displayed; changing it reinterprets existing amounts. A manually entered fixed discount reduces the subtotal before the optional VAT calculation. These figures are internal draft arithmetic only and require review.</p></fieldset>
    <div data-lines></div><button class="btn secondary" type="button" data-add>Add line item</button>
    <p>Drafts cannot be sent as commercial offers. The internal review PDF is clearly marked not an offer. Currency, VAT, discount and expiry stay unset by default; manually entered values remain unapproved draft data.</p>
    <button class="btn" type="submit">Save draft</button><button class="btn secondary" type="button" data-cancel>Cancel</button><p role="status"></p>`;
  const lineHost = form.querySelector('[data-lines]');
  const addLine = (line) => {
    const section = document.createElement('fieldset');
    section.innerHTML = `<legend>Line item</legend><label>Description <input name="description" maxlength="300" required value="${esc(line?.description || '')}"></label><label>Quantity <input name="quantity" type="number" min="0.001" max="1000" step="0.001" required value="${line?.quantityMilli ? line.quantityMilli / 1000 : 1}"></label><label>Unit price in minor units (optional) <input name="price" type="number" min="0" step="1" value="${line?.unitPriceCents ?? ''}"></label><button type="button" class="btn secondary" data-remove>Remove line</button>`;
    section.querySelector('[data-remove]').addEventListener('click', () => {
      if (lineHost.children.length > 1) section.remove();
    });
    lineHost.append(section);
  };
  for (const line of quote?.lines || [null]) addLine(line);
  form
    .querySelector('[data-add]')
    .addEventListener('click', () => addLine(null));
  form.querySelector('[data-cancel]').addEventListener('click', () => {
    form.remove();
    onCancel?.();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]'),
      message = form.querySelector('[role="status"]');
    button.disabled = true;
    const lineItems = Array.from(lineHost.children, (section) => {
      const quantityMilli = Math.round(
          Number(section.querySelector('[name="quantity"]').value) * 1000,
        ),
        price = section.querySelector('[name="price"]').value.trim();
      return {
        description: section.querySelector('[name="description"]').value,
        quantityMilli,
        unitPriceCents: price === '' ? null : Number(price),
      };
    });
    const currency = form.elements.currency.value.trim(),
      vatRate = form.elements.vatRateBps.value.trim(),
      discount = form.elements.discountCents.value.trim(),
      expiresOn = form.elements.expiresOn.value;
    if (!currency && lineItems.some((line) => line.unitPriceCents !== null)) {
      showMessage(message, 'Choose a currency before entering line prices.');
      button.disabled = false;
      return;
    }
    const payload = {
      title: form.elements.title.value,
      lineItems,
      currency: currency || null,
      vatRateBps: vatRate === '' ? null : Number(vatRate),
      discountCents: discount === '' ? null : Number(discount),
      expiresOn: expiresOn || null,
    };
    try {
      if (quote)
        await request('/quotes/' + quote.id, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      else
        await request('/customers/' + customer.id + '/quotes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      await load();
    } catch (error) {
      showMessage(message, error.message);
      button.disabled = false;
    }
  });
  return form;
}

async function drawQuotes() {
  const host = document.querySelector('#quote-list');
  if (!host) return;
  const sequence = ++quoteRenderSequence;
  const query = document.querySelector('#quote-search')?.value.trim() || '',
    state = document.querySelector('#quote-status')?.value || '',
    params = new URLSearchParams();
  if (query) params.set('q', query);
  if (state) params.set('status', state);
  const queryString = params.toString(),
    path = '/quotes' + (queryString ? '?' + queryString : '');
  let data;
  try {
    data = await request(path);
  } catch (error) {
    if (sequence !== quoteRenderSequence) return;
    throw error;
  }
  if (sequence !== quoteRenderSequence) return;
  const { quotes } = data;
  if (!quotes.length) {
    host.innerHTML =
      query || state
        ? '<p>No quote drafts match these filters.</p>'
        : '<p>No quote drafts yet.</p>';
    return;
  }
  host.replaceChildren(
    ...quotes.map((quote) => {
      const card = document.createElement('article');
      card.className = 'feature';
      const amount =
        quote.subtotalCents === null
          ? 'Unpriced'
          : quote.currency
            ? formatMinorCurrency(
                quote.totalCents ??
                  quote.subtotalCents - (quote.discountCents ?? 0),
                quote.currency,
              ) + (quote.discountCents ? ' after entered draft discount' : '')
            : 'Calculated amount · currency unset';
      card.innerHTML = `<h3>${esc(quote.reference)} · ${esc(quote.title)}</h3><p>${esc(quote.customerName)} · ${esc(quote.status)} · ${esc(amount)}</p><p>Internal quote record. It is not approved and cannot be sent as a commercial offer.</p>${quote.status === 'draft' ? '<button class="btn secondary" type="button" data-edit>Edit draft</button> <button class="btn secondary" type="button" data-pdf>Download internal draft PDF</button> ' : ''}<button class="btn secondary" type="button" data-history>Version history</button><p role="status"></p><div></div><div data-version-history></div>`;
      if (canManageQuoteDrafts) {
        const review = document.createElement('button');
        review.type = 'button';
        review.className = 'btn secondary';
        review.textContent =
          quote.status === 'draft'
            ? 'Mark ready for internal review'
            : 'Return to draft';
        review.addEventListener('click', async () => {
          review.disabled = true;
          const nextStatus = quote.status === 'draft' ? 'review' : 'draft';
          try {
            await request(`/quotes/${quote.id}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: nextStatus }),
            });
            await load();
            showMessage(
              status,
              nextStatus === 'review'
                ? 'Quote marked ready for internal review. It is not approved or sent.'
                : 'Quote returned to draft for editing.',
            );
          } catch (error) {
            showMessage(card.querySelector('[role="status"]'), error.message);
            review.disabled = false;
          }
        });
        card.insertBefore(review, card.querySelector('[role="status"]'));
      }
      card
        .querySelector('[data-history]')
        .addEventListener('click', async (event) => {
          const button = event.currentTarget,
            history = card.querySelector('[data-version-history]'),
            message = card.querySelector('[role="status"]');
          button.disabled = true;
          try {
            const loadVersions = async (before = null) => {
              const query = new URLSearchParams({ limit: '10' });
              if (before !== null) query.set('before', String(before));
              const page = await request(
                `/quotes/${quote.id}/versions?${query}`,
              );
              for (const version of page.versions) {
                const snapshot = version.snapshot,
                  details = document.createElement('details'),
                  summary = document.createElement('summary'),
                  body = document.createElement('div'),
                  heading = document.createElement('p'),
                  lineList = document.createElement('ul');
                summary.textContent = `Saved ${new Date(version.createdAt).toLocaleString()}`;
                heading.textContent = `Title: ${snapshot.title}; currency: ${snapshot.currency || 'unset'}; VAT rate: ${snapshot.vat_rate_bps === null ? 'unset' : `${snapshot.vat_rate_bps} basis points`}; subtotal (minor units): ${snapshot.subtotal_cents ?? 'unset'}; draft discount (minor units): ${snapshot.discount_cents ?? 'unset'}; VAT (minor units): ${snapshot.vat_cents ?? 'unset'}; total (minor units): ${snapshot.total_cents ?? 'unset'}; expiry: ${snapshot.expires_on || 'unset'}`;
                for (const line of snapshot.lines || []) {
                  const item = document.createElement('li');
                  item.textContent = `${line.description} · quantity ${line.quantityMilli / 1000} · unit price (minor units): ${line.unitPriceCents ?? 'unset'}`;
                  lineList.append(item);
                }
                body.append(heading, lineList);
                if (canManageQuoteDrafts && quote.status === 'draft') {
                  const restore = document.createElement('button');
                  restore.type = 'button';
                  restore.className = 'btn secondary';
                  restore.textContent = 'Restore as current draft';
                  restore.addEventListener('click', async () => {
                    if (
                      !window.confirm(
                        'Replace the current unapproved draft values with this saved version? A new version and audit event will be recorded.',
                      )
                    )
                      return;
                    restore.disabled = true;
                    try {
                      await request(
                        `/quotes/${quote.id}/versions/${version.id}/restore`,
                        { method: 'POST', body: JSON.stringify({}) },
                      );
                      await load();
                      showMessage(
                        status,
                        'Saved version restored as a new draft version.',
                      );
                    } catch (error) {
                      showMessage(message, error.message);
                      restore.disabled = false;
                    }
                  });
                  body.append(restore);
                }
                details.append(summary, body);
                history.append(details);
              }
              if (page.nextBefore !== null) {
                const more = document.createElement('button');
                more.type = 'button';
                more.className = 'btn secondary';
                more.textContent = 'Load earlier versions';
                more.addEventListener('click', async () => {
                  more.disabled = true;
                  try {
                    more.remove();
                    await loadVersions(page.nextBefore);
                  } catch (error) {
                    showMessage(message, error.message);
                    more.disabled = false;
                    history.append(more);
                  }
                });
                history.append(more);
              }
            };
            history.replaceChildren();
            await loadVersions();
            showMessage(message, 'Saved draft versions loaded.');
          } catch (error) {
            showMessage(message, error.message);
          } finally {
            button.disabled = false;
          }
        });
      card
        .querySelector('[data-edit]')
        ?.addEventListener('click', async (event) => {
          const button = event.currentTarget;
          button.disabled = true;
          try {
            const full = await request('/quotes/' + quote.id);
            card.querySelector('div').replaceChildren(draftForm(null, full));
          } catch (error) {
            status.textContent = error.message;
          } finally {
            button.disabled = false;
          }
        });
      card
        .querySelector('[data-pdf]')
        ?.addEventListener('click', async (event) => {
          const button = event.currentTarget,
            message = card.querySelector('[role="status"]');
          button.disabled = true;
          try {
            const response = await fetch(
              '/api/company/admin/quotes/' + quote.id + '/draft.pdf',
            );
            if (!response.ok) {
              const data = await response.json().catch(() => ({}));
              throw Error(data.error || 'PDF download failed.');
            }
            const url = URL.createObjectURL(await response.blob()),
              link = document.createElement('a');
            link.href = url;
            link.download = quote.reference + '.pdf';
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showMessage(
              message,
              'Internal draft PDF downloaded. It is not an offer.',
            );
          } catch (error) {
            showMessage(message, error.message);
          } finally {
            button.disabled = false;
          }
        });
      return card;
    }),
  );
}

function drawOverview(data, stats) {
  if (data.role === 'technical') {
    summary.innerHTML = `<p><strong>${stats.total || 0}</strong> assigned enquiries · <strong>${data.assignedEnquiries}</strong> outstanding actions</p><p>Staff role: ${esc(data.role)}</p>`;
    return;
  }
  const quoteCounts = Object.fromEntries(
    data.quotes.map((item) => [item.status, item.count]),
  );
  const recent = data.recentActivity?.length
    ? data.recentActivity
        .slice(0, 8)
        .map(
          (item) =>
            `<li>${esc(item.action)} · ${esc(item.entityType)} #${esc(item.entityId)} · ${esc(item.createdAt)}</li>`,
        )
        .join('')
    : '<li>No activity recorded.</li>';
  const canRetryNotifications = ['admin', 'super_admin'].includes(data.role);
  const notifications = data.pendingNotificationRows?.length
    ? data.pendingNotificationRows
        .map((item) => {
          const uncertain = item.status === 'uncertain',
            retryable =
              canRetryNotifications && (uncertain || item.status === 'failed');
          const detail = uncertain
            ? ' · delivery may have reached the recipient; retry can create a duplicate'
            : item.status === 'pending'
              ? ' · waiting for SMTP delivery'
              : '';
          return `<li>${esc(item.reference)} · ${esc(item.status)} · ${esc(item.createdAt)}${detail}${retryable ? ` <button class="btn secondary" type="button" data-notification-retry="${esc(item.id)}" data-duplicate-risk="${uncertain}">${uncertain ? 'Review and queue retry' : 'Queue retry'}</button>` : ''}<span role="status" data-notification-retry-status></span></li>`;
        })
        .join('')
    : '<li>No queued notification records.</li>';
  summary.innerHTML = `<p><strong>${stats.total || 0}</strong> enquiries · <strong>${stats.new || 0}</strong> new · <strong>${stats.inProgress || 0}</strong> in progress · <strong>${stats.waiting || 0}</strong> waiting · <strong>${stats.converted || 0}</strong> converted · <strong>${stats.closed || 0}</strong> closed</p><p><strong>${data.customerCount}</strong> CRM prospects/customers · <strong>${quoteCounts.draft || 0}</strong> quote drafts · <strong>${quoteCounts.review || 0}</strong> ready for internal review · <strong>${data.pendingNotifications}</strong> queued/sending notices · <strong>${data.failedNotifications}</strong> failed · <strong>${data.uncertainNotifications}</strong> uncertain · <strong>${data.outstandingActions}</strong> outstanding actions</p><p>Staff role: ${esc(data.role)}</p>${data.role === 'management_readonly' ? '' : `<h2>Notification queue</h2><ul>${notifications}</ul><h2>Recent activity</h2><ul>${recent}</ul>`}`;
  for (const button of summary.querySelectorAll('[data-notification-retry]'))
    button.addEventListener('click', async (event) => {
      const control = event.currentTarget,
        uncertain = control.dataset.duplicateRisk === 'true';
      if (
        uncertain &&
        !window.confirm(
          'The alert may already have reached the recipient. Queueing it again can send a duplicate. Continue?',
        )
      )
        return;
      control.disabled = true;
      try {
        await request(
          '/notifications/' +
            encodeURIComponent(control.dataset.notificationRetry) +
            '/retry',
          {
            method: 'POST',
            body: JSON.stringify(
              uncertain ? { acknowledgePossibleDuplicate: true } : {},
            ),
          },
        );
        await load();
      } catch (error) {
        showMessage(
          control.parentElement.querySelector(
            '[data-notification-retry-status]',
          ),
          error.message,
        );
        control.disabled = false;
      }
    });
}

async function drawCustomers(query = '', state = '') {
  const host = document.querySelector('#customer-list');
  if (!host) return;
  const sequence = ++customerRenderSequence,
    params = new URLSearchParams();
  if (query) params.set('q', query);
  if (state) params.set('status', state);
  const queryString = params.toString();
  let data;
  try {
    data = await request('/customers' + (queryString ? '?' + queryString : ''));
  } catch (error) {
    if (sequence !== customerRenderSequence) return;
    throw error;
  }
  if (sequence !== customerRenderSequence) return;
  if (!data.customers.length) {
    host.innerHTML =
      query || state
        ? '<p>No CRM records match these filters.</p>'
        : '<p>No CRM records yet. Convert an enquiry to create a prospect.</p>';
    return;
  }
  host.replaceChildren(
    ...data.customers.map((customer) => {
      const row = document.createElement('article');
      row.className = 'feature';
      row.innerHTML = `<h3>${esc(customer.name)}</h3><p>${esc(customer.business)} · ${esc(customer.status)} · from ${esc(customer.enquiryReference)}</p><p>${esc(customer.email)} ${customer.phone ? `· ${esc(customer.phone)}` : ''}</p><details><summary>Customer profile and internal notes</summary><p>${esc(customer.service)}</p><label>Internal note <input maxlength="2000" aria-label="Note for ${esc(customer.name)}"></label> <button type="button" class="btn" data-note-save>Save note</button><p role="status" data-note-status></p><fieldset data-customer-edit><legend>Customer details</legend><label>Name <input name="name" maxlength="100" value="${esc(customer.name)}" required></label><label>Email <input name="email" type="email" maxlength="254" value="${esc(customer.email)}" required></label><label>Phone <input name="phone" maxlength="32" value="${esc(customer.phone)}"></label><label>Business <input name="business" maxlength="150" value="${esc(customer.business)}"></label><label>Customer status <select name="status"><option value="prospect">Prospect</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label><button type="button" class="btn secondary" data-customer-save>Save customer details</button><p role="status" data-customer-status></p></fieldset></details><details data-customer-communications><summary>Communication history</summary><p>Log a brief business summary only. This does not send email.</p><form data-communication-form><label>Channel <select name="channel"><option value="email">Email</option><option value="phone">Phone</option><option value="meeting">Meeting</option><option value="other">Other</option></select></label><label>Direction <select name="direction"><option value="inbound">Inbound</option><option value="outbound">Outbound</option><option value="internal">Internal</option></select></label><label>Brief summary <textarea name="summary" maxlength="1000" rows="3" required></textarea></label><button type="submit" class="btn">Log communication</button><p role="status" data-communication-status></p></form><div data-communication-list><p>Open Communication history to load entries.</p></div></details><details data-projects><summary>Projects</summary><button type="button" class="btn secondary" data-project-refresh>Refresh projects</button> <button type="button" class="btn secondary" data-project-new>New project</button><div data-project-list><p>Open Projects to load this customer's project list.</p></div><form data-project-form hidden><label>Project title <input name="title" maxlength="120" required></label><label>Description <textarea name="description" maxlength="2000" rows="3"></textarea></label><button type="submit" class="btn">Create project</button><p role="status"></p></form></details><details data-customer-quotes><summary>Quotes</summary><div data-customer-quote-list><p>Open Quotes to load this customer's quote list.</p></div></details><details data-customer-activity><summary>Recorded activity</summary><div data-customer-activity-list><p>Open Recorded activity to load this customer's audited changes.</p></div></details><button type="button" class="btn secondary" data-quote-new>New quote draft</button><div data-quote-form></div>`;
      row
        .querySelector('[data-customer-communications]')
        .after(buildCustomerContacts(customer.id));
      const detailFields = row.querySelector('[data-customer-edit]');
      detailFields.elements.status.value = customer.status;
      row
        .querySelector('[data-note-save]')
        .addEventListener('click', async (event) => {
          const button = event.currentTarget,
            note = row.querySelector('[aria-label^="Note for"]').value.trim(),
            message = row.querySelector('[data-note-status]');
          button.disabled = true;
          try {
            await request('/customers/' + customer.id, {
              method: 'PATCH',
              body: JSON.stringify({ note }),
            });
            showMessage(message, 'Note saved.');
            row.querySelector('[aria-label^="Note for"]').value = '';
          } catch (error) {
            showMessage(message, error.message);
          } finally {
            button.disabled = false;
          }
        });
      row
        .querySelector('[data-customer-save]')
        .addEventListener('click', async (event) => {
          const button = event.currentTarget,
            message = row.querySelector('[data-customer-status]');
          button.disabled = true;
          try {
            await request('/customers/' + customer.id, {
              method: 'PATCH',
              body: JSON.stringify(
                Object.fromEntries(
                  ['name', 'email', 'phone', 'business', 'status'].map(
                    (key) => [key, detailFields.elements[key].value],
                  ),
                ),
              ),
            });
            showMessage(message, 'Customer details saved and audited.');
          } catch (error) {
            showMessage(message, error.message);
          } finally {
            button.disabled = false;
          }
        });
      const communicationDetails = row.querySelector(
          '[data-customer-communications]',
        ),
        communicationList = row.querySelector('[data-communication-list]'),
        communicationForm = row.querySelector('[data-communication-form]');
      const loadCommunications = async () => {
        const details = await request('/customers/' + customer.id);
        if (!details.communications.length) {
          communicationList.innerHTML =
            '<p>No communication history is recorded.</p>';
          return;
        }
        const list = document.createElement('ul');
        list.append(
          ...details.communications.map((entry) => {
            const item = document.createElement('li');
            item.textContent = `${entry.createdAt} · ${entry.direction} ${entry.channel} · ${entry.author} · ${entry.summary}`;
            return item;
          }),
        );
        communicationList.replaceChildren(list);
      };
      communicationDetails.addEventListener('toggle', () => {
        if (communicationDetails.open)
          void loadCommunications().catch((error) =>
            showMessage(status, error.message),
          );
      });
      communicationForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = communicationForm.querySelector('[type="submit"]'),
          message = row.querySelector('[data-communication-status]');
        button.disabled = true;
        try {
          await request('/customers/' + customer.id + '/communications', {
            method: 'POST',
            body: JSON.stringify({
              channel: communicationForm.elements.channel.value,
              direction: communicationForm.elements.direction.value,
              summary: communicationForm.elements.summary.value,
            }),
          });
          communicationForm.reset();
          showMessage(message, 'Communication logged. No email was sent.');
          await loadCommunications();
        } catch (error) {
          showMessage(message, error.message);
        } finally {
          button.disabled = false;
        }
      });
      const projectDetails = row.querySelector('[data-projects]'),
        projectList = row.querySelector('[data-project-list]'),
        projectForm = row.querySelector('[data-project-form]');
      const loadProjects = async () => {
        const details = await request('/customers/' + customer.id);
        if (!details.projects.length) {
          projectList.innerHTML =
            '<p>No projects are recorded for this customer.</p>';
          return;
        }
        projectList.replaceChildren(
          ...details.projects.map((project) => {
            const card = document.createElement('article');
            card.className = 'feature';
            card.innerHTML = `<h4>${esc(project.reference)}</h4><label>Project title <input name="title" maxlength="120" value="${esc(project.title)}" aria-label="Project title for ${esc(project.reference)}"></label><label>Description <textarea name="description" maxlength="2000" aria-label="Project description for ${esc(project.reference)}">${esc(project.description)}</textarea></label><label>Status <select aria-label="Project status for ${esc(project.reference)}"><option value="planning">Planning</option><option value="active">Active</option><option value="on_hold">On hold</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label> <button type="button" class="btn secondary">Save project</button><p role="status"></p>`;
            const select = card.querySelector('select');
            select.value = project.status;
            card
              .querySelector('button')
              .addEventListener('click', async (event) => {
                const button = event.currentTarget,
                  message = card.querySelector('[role="status"]');
                button.disabled = true;
                try {
                  await request('/projects/' + project.id, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      title: card.querySelector('[name="title"]').value,
                      description: card.querySelector('[name="description"]')
                        .value,
                      status: select.value,
                    }),
                  });
                  showMessage(message, 'Project updated.');
                } catch (error) {
                  showMessage(message, error.message);
                } finally {
                  button.disabled = false;
                }
              });
            return card;
          }),
        );
      };
      row
        .querySelector('[data-project-refresh]')
        .addEventListener('click', async (event) => {
          const button = event.currentTarget;
          button.disabled = true;
          try {
            await loadProjects();
          } catch (error) {
            showMessage(status, error.message);
          } finally {
            button.disabled = false;
          }
        });
      projectDetails.addEventListener('toggle', () => {
        if (projectDetails.open)
          void loadProjects().catch((error) =>
            showMessage(status, error.message),
          );
      });
      row.querySelector('[data-project-new]').addEventListener('click', () => {
        projectForm.hidden = !projectForm.hidden;
      });
      projectForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = projectForm.querySelector('[type="submit"]'),
          message = projectForm.querySelector('[role="status"]');
        button.disabled = true;
        try {
          await request('/customers/' + customer.id + '/projects', {
            method: 'POST',
            body: JSON.stringify({
              title: projectForm.elements.title.value,
              description: projectForm.elements.description.value,
            }),
          });
          projectForm.reset();
          projectForm.hidden = true;
          await loadProjects();
        } catch (error) {
          showMessage(message, error.message);
        } finally {
          button.disabled = false;
        }
      });
      const quoteDetails = row.querySelector('[data-customer-quotes]'),
        quoteList = row.querySelector('[data-customer-quote-list]');
      quoteDetails.addEventListener('toggle', () => {
        if (!quoteDetails.open) return;
        void request('/customers/' + customer.id)
          .then((details) => {
            if (!details.quotes.length) {
              quoteList.innerHTML =
                '<p>No quotes are recorded for this customer.</p>';
              return;
            }
            quoteList.replaceChildren(
              ...details.quotes.map((quote) => {
                const item = document.createElement('p');
                item.textContent = `${quote.reference} · ${quote.title} · ${quote.status}`;
                return item;
              }),
            );
          })
          .catch((error) => showMessage(status, error.message));
      });
      const activityDetails = row.querySelector('[data-customer-activity]'),
        activityList = row.querySelector('[data-customer-activity-list]');
      activityDetails.addEventListener('toggle', () => {
        if (!activityDetails.open) return;
        void request('/customers/' + customer.id)
          .then((details) => {
            if (!details.activity.length) {
              activityList.innerHTML =
                '<p>No audited activity is recorded for this customer.</p>';
              return;
            }
            const items = details.activity.map((entry) => {
                const item = document.createElement('li');
                item.textContent = `${entry.action} · ${entry.actor || 'Former staff account'} · ${entry.createdAt}`;
                return item;
              }),
              list = document.createElement('ul');
            list.append(...items);
            activityList.replaceChildren(list);
          })
          .catch((error) => showMessage(status, error.message));
      });
      row
        .querySelector('[data-quote-new]')
        .addEventListener('click', (event) => {
          const button = event.currentTarget;
          button.disabled = true;
          row.querySelector('[data-quote-form]').replaceChildren(
            draftForm(customer, null, () => {
              button.disabled = false;
            }),
          );
        });
      return row;
    }),
  );
}

async function drawStaff() {
  const section = document.querySelector('#staff-section'),
    host = document.querySelector('#staff-list');
  section.hidden = false;
  const data = await request('/staff');
  host.replaceChildren(
    ...data.staff.map((member) => {
      const card = document.createElement('article');
      card.className = 'feature';
      card.innerHTML = `<h3>${esc(member.username)} · ${esc(member.role)} · ${esc(member.status)}</h3>${data.canChangeRoles ? `<label>Role <select aria-label="Role for ${esc(member.username)}"><option value="super_admin">Super administrator</option><option value="admin">Administrator</option><option value="project_manager">Project manager</option><option value="sales">Sales / Enquiries</option><option value="technical">Technical staff</option><option value="management_readonly">Read-only management</option></select></label> <button class="btn secondary" type="button" data-role>Save role</button>` : ''} <button class="btn secondary" type="button" data-status ${member.id === data.actorId ? 'disabled' : ''}>${member.status === 'active' ? 'Suspend account' : 'Reactivate account'}</button> <button class="btn secondary" type="button" data-revoke ${member.id === data.actorId || member.status === 'suspended' ? 'disabled' : ''}>Revoke sessions</button><p role="status"></p>`;
      if (data.canChangeRoles) {
        const select = card.querySelector('select');
        select.value = member.role;
        card
          .querySelector('[data-role]')
          .addEventListener('click', async (event) => {
            const button = event.currentTarget,
              message = card.querySelector('[role="status"]');
            button.disabled = true;
            try {
              await request('/staff/' + member.id + '/role', {
                method: 'PUT',
                body: JSON.stringify({ role: select.value }),
              });
              showMessage(message, 'Staff role saved and audited.');
            } catch (error) {
              showMessage(message, error.message);
            } finally {
              button.disabled = false;
            }
          });
      }
      card
        .querySelector('[data-status]')
        .addEventListener('click', async (event) => {
          const button = event.currentTarget,
            message = card.querySelector('[role="status"]'),
            status = member.status === 'active' ? 'suspended' : 'active';
          button.disabled = true;
          try {
            const result = await request('/staff/' + member.id + '/status', {
              method: 'PUT',
              body: JSON.stringify({ status }),
            });
            showMessage(
              message,
              status === 'suspended'
                ? `Account suspended; revoked ${result.revokedSessions} session(s).`
                : 'Account reactivated.',
            );
            await drawStaff();
          } catch (error) {
            showMessage(message, error.message);
            button.disabled = false;
          }
        });
      card
        .querySelector('[data-revoke]')
        .addEventListener('click', async (event) => {
          const button = event.currentTarget,
            message = card.querySelector('[role="status"]');
          button.disabled = true;
          try {
            const result = await request(
              '/staff/' + member.id + '/sessions/revoke',
              { method: 'POST', body: JSON.stringify({}) },
            );
            showMessage(
              message,
              `Revoked ${result.revokedSessions} session(s).`,
            );
          } catch (error) {
            showMessage(message, error.message);
            button.disabled = false;
          }
        });
      return card;
    }),
  );
}

async function load() {
  try {
    const includeArchived =
      document.querySelector('#enquiry-archived')?.checked;
    const [data, overview] = await Promise.all([
      request(includeArchived ? '?includeArchived=true' : ''),
      request('/summary'),
    ]);
    drawOverview(overview, data.stats);
    if (data.restricted) {
      drawEnquiries(
        [],
        [],
        'Enquiry details are restricted for this role. The overview above contains aggregate counts.',
      );
      document.querySelector('#enquiry-search').closest('label').hidden = true;
      document.querySelector('#enquiry-status').closest('label').hidden = true;
      document.querySelector('#enquiry-archived').closest('label').hidden =
        true;
      document.querySelector('#customer-list').closest('.section').hidden =
        true;
      document.querySelector('#quote-list').closest('.section').hidden = true;
      status.textContent =
        'Read-only management summary. Personal customer and enquiry details are restricted.';
      return;
    }
    drawEnquiries(
      data.enquiries,
      data.assignees || [],
      data.role === 'technical'
        ? 'No enquiries are assigned to this account.'
        : data.stats.total === 0
          ? 'No enquiries have been received.'
          : 'No matching enquiries.',
    );
    if (data.role === 'technical') {
      canManageQuoteDrafts = false;
      document.querySelector('#enquiry-search').closest('label').hidden = true;
      document.querySelector('#enquiry-status').closest('label').hidden = true;
      document.querySelector('#enquiry-archived').closest('label').hidden =
        true;
      document.querySelector('#customer-list').closest('.section').hidden =
        true;
      document.querySelector('#quote-list').closest('.section').hidden = true;
      status.textContent =
        'Technical staff view is limited to enquiries assigned to this account.';
      return;
    }
    await drawCustomers(
      document.querySelector('#customer-search')?.value || '',
      document.querySelector('#customer-status')?.value || '',
    );
    canManageQuoteDrafts = [
      'super_admin',
      'admin',
      'project_manager',
      'sales',
    ].includes(overview.role);
    await drawQuotes();
    if (['admin', 'super_admin'].includes(data.role)) await drawStaff();
    status.textContent = 'Live data from the TitanByte database.';
  } catch (error) {
    if (error.status === 401) {
      location.assign('/account/?next=admin');
      return;
    }
    status.textContent =
      error.status === 403
        ? 'This account does not have a company staff role. Ask an authorised administrator to assign one.'
        : error.message;
  }
}

document
  .querySelector('#customer-search')
  ?.addEventListener('input', (event) => {
    void drawCustomers(
      event.currentTarget.value,
      document.querySelector('#customer-status')?.value || '',
    ).catch((error) => showMessage(status, error.message));
  });
document
  .querySelector('#customer-status')
  ?.addEventListener('change', (event) => {
    void drawCustomers(
      document.querySelector('#customer-search')?.value || '',
      event.currentTarget.value,
    ).catch((error) => showMessage(status, error.message));
  });
document
  .querySelector('#quote-search')
  ?.addEventListener(
    'input',
    () =>
      void drawQuotes().catch((error) => showMessage(status, error.message)),
  );
document
  .querySelector('#quote-status')
  ?.addEventListener(
    'change',
    () =>
      void drawQuotes().catch((error) => showMessage(status, error.message)),
  );
async function filterEnquiries() {
  const query = document.querySelector('#enquiry-search').value.trim(),
    state = document.querySelector('#enquiry-status').value,
    includeArchived = document.querySelector('#enquiry-archived').checked,
    params = new URLSearchParams();
  if (query) params.set('q', query);
  if (state) params.set('status', state);
  if (includeArchived) params.set('includeArchived', 'true');
  try {
    const data = await request('?' + params);
    drawEnquiries(data.enquiries, data.assignees || []);
  } catch (error) {
    showMessage(status, error.message);
  }
}
document
  .querySelector('#enquiry-search')
  ?.addEventListener('input', () => void filterEnquiries());
document
  .querySelector('#enquiry-status')
  ?.addEventListener('change', () => void filterEnquiries());
document
  .querySelector('#enquiry-archived')
  ?.addEventListener('change', () => void filterEnquiries());
void load();

import { esc } from './document.mjs';
import {
  get,
  send,
  bizPath,
  getActiveBusiness,
  setActiveBusiness,
  query,
  localDay,
} from './workspace-client.mjs';

const workspace = './workspace.html';
const params = new URLSearchParams(location.search);
export function editorLibrary(read, replace, status) {
  const root = document.getElementById('editor-library');
  let account, profiles, business, customerId, recordId;
  const isManaged =
    params.has('business') || params.has('document') || params.has('kind');
  const select = (label, key, rows, active = '') => {
    const options = rows.map(
      ([value, name]) =>
        '<option value="' +
        esc(value) +
        '"' +
        (String(value) === String(active) ? ' selected' : '') +
        '>' +
        esc(name) +
        '</option>',
    );
    return (
      '<label>' +
      esc(label) +
      '<select id="' +
      key +
      '">' +
      options.join('') +
      '</select></label>'
    );
  };
  function destination(section) {
    return workspace + query({ page: section });
  }
  function applyProfile(doc) {
    const profile = business.details;
    doc.from = business.name;
    doc.fromDetails = [
      profile.address,
      profile.registration && 'Registration ' + profile.registration,
      profile.email,
      profile.phone,
    ]
      .filter(Boolean)
      .join('\n');
    doc.logo = profile.logo;
    doc.accent = profile.accent;
    doc.brandUrl = profile.brandUrl;
    doc.vat = profile.vat;
    doc.vatId = profile.vatId;
    doc.rate = profile.rate;
    doc.taxMode = profile.tax;
    doc.currency = 'ZAR';
    doc.paymentInstructions = profile.paymentInstructions;
    for (const key of ['bank', 'holder', 'account', 'branch', 'swift'])
      doc[key] = profile[key];
    return doc;
  }
  async function search(key, field) {
    const data = await get(
      bizPath(business.id) + '/' + key + query({ q: field.value }),
    );
    return data.records;
  }
  async function setup() {
    account = await get('/account');
    if (!account.credit.plan.features.includes('manage')) {
      root.innerHTML =
        '<div><a href="' +
        destination('subscription') +
        '">Subscription</a><a href="' +
        destination('customers') +
        '">Customer management</a></div><div><button id="save-studio-draft">Save to workspace</button></div>';
      root.querySelector('button').onclick = () => {
        location.href = destination('invoices');
      };
      return;
    }
    profiles = account.businesses.slice(
      0,
      account.credit.plan.limits.businesses,
    );
    const active = Number(params.get('business')) || getActiveBusiness();
    const selected = profiles.find((row) => row.id === active) || profiles[0];
    if (!selected) {
      root.innerHTML =
        '<p class="hint">Create a business profile to save documents.</p><a href="' +
        destination('businesses') +
        '">Create business profile</a>';
      return;
    }
    if (
      isManaged &&
      params.has('business') &&
      selected.id !== Number(params.get('business'))
    )
      throw Error('This workspace is unavailable on the current subscription.');
    setActiveBusiness(selected.id);
    business = await get(bizPath(selected.id));
    if (params.has('document')) {
      const record = await get(
        bizPath(selected.id) + '/documents/' + params.get('document'),
      );
      if (record.lifecycle !== 'draft')
        throw Error(
          'Issued documents are immutable. Open it from the invoice workspace.',
        );
      recordId = record.id;
      customerId = record.customer_id;
      replace(record.document, true);
    } else if (isManaged) {
      const doc = applyProfile(read());
      Object.assign(doc, {
        number: 'Draft',
        type: params.get('kind') === 'Quote' ? 'Quote' : 'Invoice',
        to: '',
        toDetails: '',
        toVatId: '',
        due: '',
        issued: localDay(),
        notes: '',
        items: [{ description: '', quantity: 1, price: 0, tax: 'standard' }],
      });
      replace(doc, true);
    }
    root.innerHTML =
      '<a href="' +
      destination('overview') +
      '">Open workspace</a>' +
      select(
        'Business profile',
        'document-business',
        profiles.map((row) => [row.id, row.name]),
        business.id,
      ) +
      '<p class="hint">Workspace copies use the selected business’s identity and VAT settings.</p>' +
      '<label>Find customer<input type="search" id="find-customer" placeholder="Name or email"></label>' +
      '<div id="customer-picker"></div><label>Find a product or service<input type="search" id="find-catalogue" placeholder="Name or SKU"></label>' +
      '<div id="catalogue-picker"></div><div><button id="save-studio-draft">Save draft</button><button id="issue-studio-doc" class="primary">Issue document</button></div>';
    root.querySelector('#document-business').onchange = (event) => {
      if (
        recordId &&
        !confirm('Switching businesses opens a new draft. Continue?')
      ) {
        event.target.value = String(business.id);
        return;
      }
      setActiveBusiness(event.target.value);
      location.href =
        './' + query({ business: event.target.value, kind: read().type });
    };
    const customerInput = root.querySelector('#find-customer');
    const catalogueInput = root.querySelector('#find-catalogue');
    const customers = async () => {
      const list = await search('customers', customerInput);
      root.querySelector('#customer-picker').innerHTML = select(
        'Customer',
        'attach-customer',
        [
          ['', 'Manual customer details'],
          ...list.map((row) => [row.id, row.name]),
        ],
        customerId,
      );
      root.querySelector('#attach-customer').onchange = (event) => {
        const customer = list.find(
          (row) => row.id === Number(event.target.value),
        );
        customerId = customer?.id ?? null;
        if (!customer) return;
        const doc = applyProfile(read());
        const details = customer.details;
        doc.to = customer.name;
        doc.toVatId = details.vatId;
        doc.toDetails = [
          details.billing,
          details.contact,
          customer.email,
          details.phone,
        ]
          .filter(Boolean)
          .join('\n');
        if (!doc.due) {
          const due = new Date((doc.issued || localDay()) + 'T00:00:00Z');
          due.setUTCDate(due.getUTCDate() + details.terms);
          doc.due = due.toISOString().slice(0, 10);
        }
        replace(doc, isManaged || Boolean(recordId));
      };
    };
    const items = async () => {
      const list = await search('catalogue', catalogueInput);
      root.querySelector('#catalogue-picker').innerHTML = select(
        'Insert product or service',
        'insert-product',
        [['', 'Choose an item'], ...list.map((row) => [row.id, row.name])],
      );
      root.querySelector('#insert-product').onchange = (event) => {
        const item = list.find((row) => row.id === Number(event.target.value));
        if (!item) return;
        const doc = read();
        if (doc.items.length >= 500)
          return status('The document has reached its line-item limit.');
        const line = {
          description: item.details.description || item.name,
          quantity: 1,
          price: item.details.price,
          tax: item.details.tax,
        };
        if (doc.items.length === 1 && !doc.items[0].description)
          doc.items[0] = line;
        else doc.items.push(line);
        replace(doc, isManaged || Boolean(recordId));
        event.target.value = '';
      };
    };
    for (const [field, load] of [
      [customerInput, customers],
      [catalogueInput, items],
    ]) {
      let timer;
      field.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(
          () => load().catch((error) => status(error.message)),
          220,
        );
      };
    }
    const save = async (issue, event) => {
      const doc = read();
      if (
        issue &&
        !confirm(
          'Issue this document? The financial snapshot becomes immutable.',
        )
      )
        return;
      event.target.disabled = true;
      try {
        const endpoint =
          bizPath(business.id) +
          '/documents' +
          (recordId ? '/' + recordId : '');
        const row = await send(
          endpoint,
          { document: doc, customerId, issue, kind: doc.type },
          recordId ? 'PUT' : 'POST',
        );
        recordId = row.id;
        const workspacePage = doc.type === 'Quote' ? 'quotations' : 'invoices';
        if (issue) {
          location.href =
            destination(workspacePage) +
            query({ open: row.id }).replace('?', '&');
          return;
        }
        const newUrl =
          './' + query({ business: business.id, document: row.id });
        history.replaceState(null, '', newUrl);
        status('Draft saved.');
      } catch (error) {
        status(error.message);
      } finally {
        event.target.disabled = false;
      }
    };
    root.querySelector('#save-studio-draft').onclick = (event) =>
      save(false, event);
    root.querySelector('#issue-studio-doc').onclick = (event) =>
      save(true, event);
    await Promise.all([customers(), items()]);
  }
  return {
    managed: isManaged,
    start: () =>
      setup().catch((error) => {
        status(error.message);
        root.innerHTML =
          '<a href="' + destination('overview') + '">Open workspace</a>';
      }),
  };
}

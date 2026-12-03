const title = (key) => key[0].toUpperCase() + key.slice(1);
const duration = (minutes) =>
  minutes % 60
    ? minutes + ' minutes'
    : minutes / 60 + ' ' + (minutes === 60 ? 'hour' : 'hours');
const element = (tag, text) =>
  Object.assign(document.createElement(tag), { textContent: text });
export function installBundleOptions(
  container,
  plans,
  activeTier,
  active = {},
) {
  for (const card of container.querySelectorAll('[data-bundle-tier]')) {
    const plan = plans.find((tier) => tier.key === card.dataset.bundleTier);
    if (!plan?.addons) continue;
    const { meet, signature } = plan.addons;
    const flags = plan.key === activeTier ? active : {};
    const details = element('details', '');
    details.className = 'bundle-options';
    details.append(element('summary', 'Customize bundle'));
    const content = element('div', '');
    const list = element('ul', '');
    list.append(
      element(
        'li',
        'TitanByte Meet · R' +
          meet.monthly +
          '/month for ' +
          duration(meet.minutes) +
          ' of hosting per day.',
      ),
      element(
        'li',
        'Email Signature Studio · R' +
          signature.monthly +
          '/month for ' +
          signature.credits +
          ' extra official exports per month.',
      ),
    );
    const label = element('label', 'Optional add-ons');
    const picker = element('select', '');
    for (const [value, text] of [
      ['none', 'No add-ons'],
      ['meet', 'TitanByte Meet'],
      ['signature', 'Signature export pack'],
      ['both', 'Meet + Signature'],
    ]) {
      const option = element('option', text);
      option.value = value;
      picker.append(option);
    }
    picker.value =
      flags.meet && flags.signature
        ? 'both'
        : flags.meet
          ? 'meet'
          : flags.signature
            ? 'signature'
            : 'none';
    label.append(picker);
    const total = element('p', '');
    total.className = 'bundle-total';
    total.setAttribute('aria-live', 'polite');
    const enquiry = element('a', '');
    enquiry.className = 'bundle-enquiry';
    function update() {
      const selection = picker.value;
      const picksMeet = selection === 'meet' || selection === 'both';
      const picksSignature = selection === 'signature' || selection === 'both';
      const addOnPrice =
        (picksMeet ? meet.monthly : 0) +
        (picksSignature ? signature.monthly : 0);
      total.textContent =
        'R' +
        (plan.monthly + addOnPrice) +
        '/month with monthly billing' +
        (plan.yearly && addOnPrice
          ? ' · annual base option R' +
            plan.yearly +
            '/year + R' +
            addOnPrice +
            '/month'
          : '') +
        '.';
      enquiry.href =
        '/contact/?' +
        new URLSearchParams({
          product: 'studio-bundle',
          tier: plan.key,
          addons: selection,
        }) +
        '#quotation';
      enquiry.textContent =
        'Enquire about ' + title(plan.key) + (addOnPrice ? ' bundle' : ' plan');
    }
    picker.addEventListener('change', update);
    update();
    content.append(list, label, total, enquiry);
    details.append(content);
    const footer = card.querySelector('.subscription-action');
    if (footer) footer.before(details);
    else card.append(details);
  }
}
export function prefillBundleEnquiry(form, query) {
  const tier = query.get('tier'),
    addons = query.get('addons');
  if (
    query.get('product') !== 'studio-bundle' ||
    !['elite', 'pro', 'starter', 'free'].includes(tier) ||
    !['none', 'meet', 'signature', 'both'].includes(addons)
  )
    return;
  const service = form.elements.namedItem('Service');
  const requirements = form.elements.namedItem('Requirements');
  if (!service || !requirements || requirements.value) return;
  service.value = 'TitanByte Studio subscription';
  const names = {
    none: 'No add-ons',
    meet: 'TitanByte Meet',
    signature: 'Signature export pack',
    both: 'TitanByte Meet and the Signature export pack',
  };
  requirements.value =
    'I’m enquiring about the ' +
    title(tier) +
    ' Studio plan. Add-ons selected: ' +
    names[addons] +
    '.';
  requirements.closest('details')?.setAttribute('open', '');
}

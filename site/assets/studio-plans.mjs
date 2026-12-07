import { installBundleOptions } from './bundle-options.mjs';
const container = document.querySelector('[data-studio-plans]');
if (container) {
  function make(tag, value, className) {
    const element = document.createElement(tag);
    element.textContent = value;
    if (className) element.className = className;
    return element;
  }
  function showUnavailable() {
    const card = make('article', '', 'tile studio-plan');
    card.setAttribute('aria-live', 'polite');
    card.append(
      make('h3', 'Plan details are temporarily unavailable.'),
      make(
        'p',
        'We could not load current Invoice Studio plan details. Contact TitanByte for accurate information.',
      ),
    );
    const contact = make('a', 'Ask about Invoice Studio', 'link');
    contact.href = '/contact/?product=studio-bundle';
    card.append(contact);
    container.replaceChildren(card);
  }
  try {
    const response = await fetch('/api/plans');
    if (!response.ok) throw Error();
    const plans = await response.json();
    if (!Array.isArray(plans) || plans.length === 0) throw Error();
    const label = {
      elite: 'Elite',
      pro: 'Pro',
      starter: 'Starter',
      free: 'Free',
    };
    const offer = {
      elite:
        'Advanced analysis, VAT reports, audit history and five business profiles.',
      pro: 'Recurring invoices, payment reminders, analytics and watermark-free PDFs.',
      starter:
        'Saved invoices, customer and product records, and full-payment tracking.',
      free: 'Unlimited document editing, custom branding and a TitanByte watermark.',
    };
    container.replaceChildren(
      ...plans.map((plan) => {
        const card = make(
          'article',
          '',
          'tile studio-plan' +
            (plan.bestValue ? ' studio-plan-recommended' : ''),
        );
        card.dataset.bundleTier = plan.key;
        const details = make('a', 'View ' + label[plan.key], 'link');
        details.href = '/tools/invoice-studio/workspace.html?page=subscription';
        card.append(
          make('h3', label[plan.key] + (plan.bestValue ? ' · Best value' : '')),
          make(
            'strong',
            plan.monthly ? 'R' + plan.monthly + '/month' : 'R0 forever',
          ),
          make(
            'p',
            plan.yearly
              ? 'R' + plan.yearly + '/year billed annually'
              : 'No subscription required.',
          ),
          make(
            'p',
            'One shared daily export credit' +
              (plan.credits ? ' plus ' + plan.credits + ' per month.' : '.'),
          ),
          make('p', offer[plan.key]),
          make(
            'p',
            'Includes Invoice Studio and Email Signature Studio. ' +
              (plan.features.includes('watermarkRemoval')
                ? 'Watermark-free exports.'
                : 'TitanByte watermark.'),
          ),
          details,
        );
        return card;
      }),
    );
    installBundleOptions(container, plans);
  } catch {
    showUnavailable();
  }
}

const supportedCurrencyCodes = new Set(Intl.supportedValuesOf('currency'));

export function isSupportedCurrency(currency) {
  return (
    typeof currency === 'string' &&
    /^[A-Z]{3}$/.test(currency) &&
    supportedCurrencyCodes.has(currency)
  );
}

export function currencyFractionDigits(currency, locale = 'en-ZA') {
  if (!isSupportedCurrency(currency)) return 2;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).resolvedOptions().maximumFractionDigits;
}

export function decimalStringFromMinorUnits(value, currency) {
  const fractionDigits = currencyFractionDigits(currency),
    amount = BigInt(value),
    negative = amount < 0n,
    absolute = negative ? -amount : amount,
    scale = 10n ** BigInt(fractionDigits),
    major = absolute / scale,
    fraction = (absolute % scale).toString().padStart(fractionDigits, '0');
  return `${negative ? '-' : ''}${major}${fractionDigits ? `.${fraction}` : ''}`;
}

export function formatMinorCurrency(value, currency, locale = 'en-ZA') {
  if (!isSupportedCurrency(currency)) return 'Currency unavailable';
  const fractionDigits = currencyFractionDigits(currency, locale),
    amount = BigInt(value),
    negative = amount < 0n,
    absolute = negative ? -amount : amount,
    scale = 10n ** BigInt(fractionDigits),
    major = absolute / scale,
    fraction = (absolute % scale).toString().padStart(fractionDigits, '0'),
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }),
    parts = formatter.formatToParts(negative ? -major : major);
  if (!fractionDigits) return parts.map(({ value: part }) => part).join('');

  const decimal =
      new Intl.NumberFormat(locale)
        .formatToParts(1.1)
        .find(({ type }) => type === 'decimal')?.value ?? '.',
    digitFormatter = new Intl.NumberFormat(locale, { useGrouping: false }),
    localizedFraction = [...fraction]
      .map((digit) => digitFormatter.format(BigInt(digit)))
      .join('');
  const lastInteger = parts.findLastIndex(({ type }) => type === 'integer');
  parts.splice(lastInteger + 1, 0, { type: 'decimal', value: decimal });
  parts.splice(lastInteger + 2, 0, {
    type: 'fraction',
    value: localizedFraction,
  });
  return parts.map(({ value: part }) => part).join('');
}

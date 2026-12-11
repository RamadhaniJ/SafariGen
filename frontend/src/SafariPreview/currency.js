// The company's second currency for guests (client_info.company_currency = {code, rate}, 1 USD = rate).
// Quotes are priced in US dollars; this only shows an approximate amount next to them.

/** "€4,600" for $5,000 at 0.92, or "" when there is no second currency. */
export function approxText(usd, currency) {
  const rate = Number(currency?.rate);
  const value = Number(usd);
  if (!currency?.code || !(rate > 0) || !(value > 0)) return "";
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.code, maximumFractionDigits: 0 })
      .format(value * rate);
  } catch {
    return `${Math.round(value * rate).toLocaleString("en-US")} ${currency.code}`;
  }
}

/** "≈ €4,600" or "". */
export const approx = (usd, currency) => {
  const t = approxText(usd, currency);
  return t ? `≈ ${t}` : "";
};

/** "Amounts in EUR are approximate (1 USD = 0.92 EUR)." or "". */
export const approxNote = (currency) =>
  currency?.code && Number(currency?.rate) > 0
    ? `Amounts in ${currency.code} are approximate (1 USD = ${Number(currency.rate)} ${currency.code}); you pay in US dollars.`
    : "";

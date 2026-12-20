export type SupportConfig = { stripeConfigured: boolean; turnstileSiteKey: string | null };

/** Parse decimal dollars without accepting exponent notation or rounding fractions of a cent. */
export function tipCents(value: unknown): number {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/.test(value.trim()))
    throw new Error('Enter a USD amount with no more than two decimal places.');
  const [dollars, fraction = ''] = value.trim().split('.');
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents < 50 || cents > 99_999_999)
    throw new Error('Enter an amount from $0.50 to $999,999.99 USD.');
  return cents;
}

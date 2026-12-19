import { domesticTaxRate, tariffs } from './tariffs.ts';
import type { Meter, TaxStatus } from './tariffs.ts';

export type Activity = {
  id: string;
  accountId: string;
  occurredAt: string;
  status: 'posted' | 'void';
  kind: 'charge' | 'credit';
  meter: Meter;
  quantity: number;
  activeDays?: number;
};

export type InvoiceRequest = {
  accountId: string;
  period: string;
  taxStatus: TaxStatus;
  openingCreditCents?: number;
  entries: readonly Activity[];
};

export type InvoiceLine = {
  id: string;
  kind: Activity['kind'];
  meter: Meter;
  description: string;
  amountCents: number;
  taxCents: number;
};

export type Invoice = {
  accountId: string;
  period: string;
  lines: InvoiceLine[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  openingCreditCents: number;
  creditAppliedCents: number;
  amountDueCents: number;
  closingCreditCents: number;
};

function daysInPeriod(period: string): number {
  const date = new Date(`${period}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return date.getUTCDate();
}

export function buildInvoice(request: InvoiceRequest): Invoice {
  const monthDays = daysInPeriod(request.period);
  const lines: InvoiceLine[] = [];
  let subtotalCents = 0;
  let taxCents = 0;

  for (const entry of request.entries) {
    if (entry.accountId === request.accountId) {
      if (entry.occurredAt.slice(0, 7) === request.period) {
        if (entry.status === 'posted') {
          if (entry.kind === 'charge') {
            const tariff = tariffs[entry.meter];
            const fullAmount = tariff.centsPerUnit * entry.quantity;
            const activeDays = entry.activeDays ?? monthDays;
            const prorated = Math.round((fullAmount * activeDays) / monthDays);
            let lineTax = 0;
            if (request.taxStatus === 'domestic' && tariff.taxable) {
              lineTax = Math.round(prorated * domesticTaxRate);
            }

            lines.push({
              id: entry.id,
              kind: entry.kind,
              meter: entry.meter,
              description: tariff.description,
              amountCents: prorated,
              taxCents: lineTax,
            });
            subtotalCents += prorated;
            taxCents += lineTax;
          } else {
            const tariff = tariffs[entry.meter];
            const fullAmount = tariff.centsPerUnit * entry.quantity;
            const activeDays = entry.activeDays ?? monthDays;
            const prorated = Math.round((fullAmount * activeDays) / monthDays);
            let lineTax = 0;
            if (request.taxStatus === 'domestic' && tariff.taxable) {
              lineTax = Math.round(prorated * domesticTaxRate);
            }

            // Subtraction keeps zero-valued credit rows at positive zero.
            const creditAmount = 0 - prorated;
            const creditTax = 0 - lineTax;
            lines.push({
              id: entry.id,
              kind: entry.kind,
              meter: entry.meter,
              description: tariff.description + ' credit',
              amountCents: creditAmount,
              taxCents: creditTax,
            });
            subtotalCents += creditAmount;
            taxCents += creditTax;
          }
        }
      }
    }
  }

  const totalCents = subtotalCents + taxCents;
  const openingCreditCents = request.openingCreditCents ?? 0;
  let amountDueCents = 0;
  let creditAppliedCents = 0;
  let closingCreditCents = openingCreditCents;

  if (totalCents > 0) {
    if (openingCreditCents >= totalCents) {
      creditAppliedCents = totalCents;
      closingCreditCents = openingCreditCents - totalCents;
    } else {
      creditAppliedCents = openingCreditCents;
      amountDueCents = totalCents - openingCreditCents;
      closingCreditCents = 0;
    }
  } else if (totalCents < 0) {
    closingCreditCents += 0 - totalCents;
  }

  return {
    accountId: request.accountId,
    period: request.period,
    lines,
    subtotalCents,
    taxCents,
    totalCents,
    openingCreditCents,
    creditAppliedCents,
    amountDueCents,
    closingCreditCents,
  };
}

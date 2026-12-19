export type Meter = 'storage' | 'delivery';
export type TaxStatus = 'domestic' | 'exempt';

type Tariff = {
  description: string;
  centsPerUnit: number;
  taxable: boolean;
};

export const tariffs: Record<Meter, Tariff> = {
  storage: {
    description: 'Storage',
    centsPerUnit: 125,
    taxable: true,
  },
  delivery: {
    description: 'Delivery',
    centsPerUnit: 75,
    taxable: false,
  },
};

export const domesticTaxRate = 0.1;

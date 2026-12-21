export const PRODUCT_IDS = ['kakeibuddy', 'kakeibuddy-local'] as const;
export type ProductId = (typeof PRODUCT_IDS)[number];

export interface ProductInfo {
  id: ProductId;
  name: string;
  tagline: string;
  platforms: ('web' | 'mobile')[];
  status: 'available' | 'planned';
}

export const PRODUCTS: readonly ProductInfo[] = [
  {
    id: 'kakeibuddy',
    name: 'KakeiBuddy',
    tagline: 'Kakeibo budgeting, accounts and spending insights',
    platforms: ['web', 'mobile'],
    status: 'available',
  },
  {
    id: 'kakeibuddy-local',
    name: 'KakeiBuddy Local',
    tagline: 'Fully on-device ledger — no account required',
    platforms: ['mobile'],
    status: 'planned',
  },
];

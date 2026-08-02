const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '');

export const siteConfig = {
  name: process.env.NEXT_PUBLIC_BUSINESS_NAME || 'Sport Seven',
  legalName: process.env.NEXT_PUBLIC_BUSINESS_LEGAL_NAME || 'Sport Seven',
  taxId: process.env.NEXT_PUBLIC_BUSINESS_TAX_ID || null,
  address: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS || null,
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || null,
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || null,
  appUrl: configuredAppUrl || 'https://sport-seven-flame.vercel.app',
};

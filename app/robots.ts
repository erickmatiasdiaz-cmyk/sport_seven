import type { MetadataRoute } from 'next';
import { siteConfig } from '@/lib/site-config';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api', '/perfil', '/mis-reservas', '/reportes'],
    },
    sitemap: `${siteConfig.appUrl}/sitemap.xml`,
  };
}

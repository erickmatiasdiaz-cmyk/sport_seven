import type { MetadataRoute } from 'next';
import { siteConfig } from '@/lib/site-config';

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ['', '/login', '/registro', '/recuperar', '/terminos', '/privacidad', '/cancelaciones', '/contacto'];

  return routes.map((route) => ({
    url: `${siteConfig.appUrl}${route}`,
    lastModified: new Date('2026-08-01'),
    changeFrequency: route === '' ? 'weekly' : 'monthly',
    priority: route === '' ? 1 : 0.5,
  }));
}

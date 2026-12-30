import { resolve } from 'node:path';

export default {
  async redirects() {
    return [
      { source: '/app/:path*', destination: '/notebook/:path*', permanent: true },
      { source: '/download', destination: '/notebook', permanent: true },
    ];
  },
  poweredByHeader: false,
  turbopack: { root: resolve(import.meta.dirname, '../..') },
};

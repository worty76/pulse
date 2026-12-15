/** The browser only talks to Next.js; /api/* is proxied to the Go service. */
const API = process.env.API_ORIGIN || 'http://localhost:8080';
export default {
  reactStrictMode: true,
  output: "standalone",
  async rewrites() { return [{ source: '/api/:path*', destination: `${API}/:path*` }]; },
};

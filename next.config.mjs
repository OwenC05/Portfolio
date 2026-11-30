
/** @type {import('next').NextConfig} */
const nextConfig = {
  typedRoutes: true,
  async redirects() {
    return [{ source: '/studio', destination: '/', permanent: false }]
  },
}

export default nextConfig

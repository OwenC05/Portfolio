
import { execFileSync } from 'node:child_process'

function buildRevision() {
  const vercel = process.env.VERCEL_GIT_COMMIT_SHA
  if (vercel && /^[a-f\d]{7,64}$/i.test(vercel)) return vercel
  try {
    return execFileSync('git', ['rev-parse', '--verify', 'HEAD'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    }).trim()
  } catch {
    return 'LOCAL BUILD'
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    STUDIO_BUILD_REVISION: buildRevision(),
    STUDIO_BUILD_DATE: new Date().toISOString().slice(0, 10),
  },
  typedRoutes: true,
  async redirects() {
    return [
      { source: '/studio', destination: '/', permanent: false },
      { source: '/work/dissertation', destination: '/research', permanent: true },
    ]
  },
}

export default nextConfig

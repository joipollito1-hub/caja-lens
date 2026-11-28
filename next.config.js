/** @type {import('next').NextConfig} */
const extraOrigins = (process.env.SERVER_ACTIONS_ALLOWED_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)

const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  experimental: {
    serverActions: {
      allowedOrigins: [
        "localhost:3000",
        "127.0.0.1:3000",
        "localhost:3210",
        "127.0.0.1:3210",
        "caja-lens-web.fly.dev",
        ...extraOrigins,
      ],
    },
  },
}

module.exports = nextConfig

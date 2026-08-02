/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "http",
        hostname: "127.0.0.1",
      },
      {
        protocol: "https",
        hostname: "**", // Allows images from any external URL
      },
      {
        protocol: "http",
        hostname: "**", // Allows images from any external URL
      },
    ],
  },
};

module.exports = nextConfig;
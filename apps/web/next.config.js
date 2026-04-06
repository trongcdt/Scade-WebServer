/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@scada/shared-types"]
};

module.exports = nextConfig;

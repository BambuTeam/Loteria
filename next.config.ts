import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [384, 640, 750, 1080, 1200],
    imageSizes: [96, 160, 256, 384],
  },
  outputFileTracingExcludes: {
    "*": [
      "./public/**",
      "public/**",
      "./Brand/**",
      "Brand/**",
      "./elementos/**",
      "elementos/**",
    ],
  },
};

export default nextConfig;

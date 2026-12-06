import path from "node:path"
import { fileURLToPath } from "node:url"

const projectRoot = path.dirname(fileURLToPath(import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  turbopack: { root: projectRoot },
  experimental: { serverActions: { bodySizeLimit: "200mb" } },
}

export default nextConfig

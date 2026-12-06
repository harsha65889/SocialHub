import type { Metadata } from "next"
import type { ReactNode } from "react"
import { Toaster } from "sonner"
import { AppShell } from "@/components/app-shell"
import "./globals.css"

export const metadata: Metadata = {
  title: "SocialHub — manage your social media yourself",
  description: "Send wishes, publish posts, ride trends and track performance on Instagram, Facebook, WhatsApp and YouTube.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  )
}

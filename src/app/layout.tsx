import type { ReactNode } from "react";

export const metadata = {
  title: "Musicatalog",
  description: "Personal classical-music catalogue and listening journal",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

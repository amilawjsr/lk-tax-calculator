"use client";

import { Broke } from "@/components/Trouble";
import "./globals.css";

/** Takes the place of the whole page, so it brings its own frame */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="font-sans">
        <Broke {...props} />
      </body>
    </html>
  );
}

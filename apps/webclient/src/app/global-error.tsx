"use client";

import { useEffect } from "react";
import { containerClient } from "@/container.client";

export default function GlobalError({ error }: { error: Error }) {
  useEffect(() => {
    containerClient.logger.log(
      "app.error",
      { name: error.name, message: error.message.slice(0, 200) },
      "error",
    );
  }, [error]);
  return (
    <html lang="id">
      <body>
        <h1>Terjadi kesalahan</h1>
        <p>Muat ulang halaman.</p>
      </body>
    </html>
  );
}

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
    <html lang="en">
      <body>
        <h1>Something went wrong</h1>
        <p>Please reload the page.</p>
      </body>
    </html>
  );
}

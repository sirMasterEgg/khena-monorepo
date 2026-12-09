"use client";

import { useEffect } from "react";
import { containerClient } from "@/container.client";

export default function RouteError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    containerClient.logger.log(
      "app.error",
      { name: error.name, message: error.message.slice(0, 200) },
      "error",
    );
  }, [error]);
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-semibold">Terjadi kesalahan</h1>
      <p className="mt-2 text-stone-600">Halaman gagal ditampilkan.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded bg-stone-900 px-4 py-2 text-white"
      >
        Coba lagi
      </button>
    </div>
  );
}

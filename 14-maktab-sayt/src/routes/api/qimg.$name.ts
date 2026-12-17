import { createFileRoute } from "@tanstack/react-router";

// Serves question pictures uploaded from the panel. They are shown to every student, so no sign-in.
export const Route = createFileRoute("/api/qimg/$name")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!/^[a-f0-9-]{36}\.[a-z0-9]{2,5}$/.test(params.name)) return new Response("Not found", { status: 404 });
        const { db, IMAGE_BUCKET, shouldUseSupabase } = await import("@/lib/exam.server");
        if (shouldUseSupabase()) {
          try {
            const { data, error } = await db.storage.from(IMAGE_BUCKET).download(params.name);
            if (!error && data) {
              return new Response(await data.arrayBuffer(), {
                headers: { "Content-Type": data.type || "image/png", "Cache-Control": "public, max-age=31536000, immutable" },
              });
            }
          } catch {
            /* fall back to local image store */
          }
        }
        const { localReadImage } = await import("@/lib/local-store.server");
        const bytes = await localReadImage(params.name);
        if (!bytes) return new Response("Not found", { status: 404 });
        const ext = params.name.split(".").pop()?.toLowerCase();
        const mime =
          ext === "jpg" || ext === "jpeg"
            ? "image/jpeg"
            : ext === "webp"
              ? "image/webp"
              : ext === "gif"
                ? "image/gif"
                : "image/png";
        return new Response(new Uint8Array(bytes), {
          headers: { "Content-Type": mime, "Cache-Control": "public, max-age=31536000, immutable" },
        });
      },
    },
  },
});

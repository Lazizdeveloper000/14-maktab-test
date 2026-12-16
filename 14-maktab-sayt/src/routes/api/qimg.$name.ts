import { createFileRoute } from "@tanstack/react-router";

// Serves question pictures uploaded from the panel. They are shown to every student, so no sign-in.
export const Route = createFileRoute("/api/qimg/$name")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!/^[a-f0-9-]{36}\.[a-z0-9]{2,5}$/.test(params.name)) return new Response("Not found", { status: 404 });
        const { db, IMAGE_BUCKET } = await import("@/lib/exam.server");
        const { data, error } = await db.storage.from(IMAGE_BUCKET).download(params.name);
        if (error || !data) return new Response("Not found", { status: 404 });
        return new Response(await data.arrayBuffer(), {
          headers: { "Content-Type": data.type || "image/png", "Cache-Control": "public, max-age=31536000, immutable" },
        });
      },
    },
  },
});

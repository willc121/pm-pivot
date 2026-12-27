import { toSeattle } from "@/components/site/about/away";

export const dynamic = "force-dynamic";

/** Every visitor gets their own answer, so nothing may keep it: not the browser, and not Vercel. */
const KEEP_NOTHING = {
  "Cache-Control": "private, no-store, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
};

/**
 * How far away the visitor is, going by where Vercel thinks their IP address is. The page says this isn't saved, so don't log
 * it here, and don't send back anything about the place itself.
 */
export function GET(request: Request) {
  const [latitude, longitude] = ["latitude", "longitude"].map((name) =>
    Number(request.headers.get(`x-vercel-ip-${name}`)?.trim() || NaN),
  );
  return Response.json({ kilometers: toSeattle({ latitude, longitude }) }, { headers: KEEP_NOTHING });
}

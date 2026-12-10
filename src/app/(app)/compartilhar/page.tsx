import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function SharePage({
  searchParams,
}: {
  searchParams: Promise<{ title?: string; text?: string; url?: string }>;
}) {
  const params = await searchParams;
  const parts = [params.title, params.text, params.url]
    .filter((value): value is string => Boolean(value && value.trim()))
    .map((value) => value.trim());

  redirect(
    parts.length > 0
      ? `/captura?text=${encodeURIComponent(parts.join("\n"))}`
      : "/captura"
  );
}

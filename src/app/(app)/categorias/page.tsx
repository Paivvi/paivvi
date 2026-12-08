import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getLookups } from "@/lib/queries";
import { CategoriesClient } from "@/components/categories-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Categorias",
};

export default async function CategoriesPage() {
  const user = await requireUser();
  const { categories } = await getLookups(user.dataUserId);
  return <CategoriesClient categories={categories} />;
}

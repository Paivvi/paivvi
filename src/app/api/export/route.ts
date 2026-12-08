import { getCurrentUser } from "@/lib/auth";
import { getTransactions } from "@/lib/queries";
import { formatBR } from "@/lib/dates";

function csvCell(value: string | number): string {
  const s = String(value ?? "");
  if (/[";\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Não autenticado.", { status: 401 });

  const rows = await getTransactions(user.dataUserId, 100000);
  const header = [
    "Data",
    "Tipo",
    "Descrição",
    "Categoria",
    "Conta",
    "Forma",
    "Status",
    "Origem",
    "Valor",
  ];

  const lines = [header.join(";")];
  for (const t of rows) {
    lines.push(
      [
        formatBR(t.date),
        t.type === "receita" ? "Receita" : "Despesa",
        t.description,
        t.category_name ?? "",
        t.account_name ?? "",
        t.method_name ?? "",
        t.status === "confirmado" ? "Confirmado" : "Previsto",
        t.source,
        ((t.amount_cents || 0) / 100).toFixed(2).replace(".", ","),
      ]
        .map(csvCell)
        .join(";")
    );
  }

  const csv = `\uFEFF${lines.join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="paivvi.csv"',
    },
  });
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Loader2, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, Field, Modal } from "@/components/ui";
import { PALETTE } from "@/lib/defaults";
import type { Category, TxType } from "@/lib/types";

function CategorySection({
  type,
  title,
  subtitle,
  items,
}: {
  type: TxType;
  title: string;
  subtitle: string;
  items: Category[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [color, setColor] = useState(type === "despesa" ? PALETTE[0] : PALETTE[9]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Category | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(PALETTE[0]);
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type, color }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível criar.");
        return;
      }
      setName("");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit() {
    if (!editing || !editName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/categories/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName, color: editColor }),
      });
      if (res.ok) {
        setEditing(null);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(category: Category) {
    if (
      !window.confirm(
        `Excluir a categoria "${category.name}"? Ela deixa de aparecer nas opções, mas lançamentos antigos mantêm o nome.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/categories/${category.id}`, { method: "DELETE" });
      if (res.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const ids = items.map((category) => category.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusy(true);
    try {
      const res = await fetch("/api/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resource: "categories", ids }),
      });
      if (res.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} action={<span className="text-xs text-slate-500">{items.length}</span>} />

      <div className="space-y-3 p-5 pt-4">
        <div className="flex gap-2">
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nova categoria"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void add();
              }
            }}
          />
          <Button onClick={add} disabled={saving || !name.trim()} size="icon" className="h-11 w-11 shrink-0">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PALETTE.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setColor(preset)}
              aria-label={`Cor ${preset}`}
              className={`h-6 w-6 rounded-full transition ${
                color === preset ? "ring-2 ring-slate-900 ring-offset-2" : "hover:scale-110"
              }`}
              style={{ backgroundColor: preset }}
            />
          ))}
        </div>

        {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

        <ul className="divide-y divide-slate-100">
          {items.map((category, index) => (
            <li key={category.id} className="flex items-center gap-3 py-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: category.color ?? "#94a3b8" }}
              />
              <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{category.name}</span>
              <div className="flex items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Mover para cima"
                  onClick={() => move(index, -1)}
                  disabled={busy || index === 0}
                >
                  <ChevronUp className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Mover para baixo"
                  onClick={() => move(index, 1)}
                  disabled={busy || index === items.length - 1}
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Editar"
                  onClick={() => {
                    setEditing(category);
                    setEditName(category.name);
                    setEditColor(category.color ?? PALETTE[0]);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Excluir"
                  className="text-rose-500 hover:bg-rose-50"
                  onClick={() => remove(category)}
                  disabled={busy}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </li>
          ))}
          {items.length === 0 ? (
            <li className="py-6 text-center text-xs text-slate-500">
              Nenhuma categoria ainda. Crie a primeira acima.
            </li>
          ) : null}
        </ul>
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Editar categoria"
        description="Mude o nome ou a cor usada nos gráficos."
      >
        <div className="space-y-4">
          <Field label="Nome">
            <input
              className="input"
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
            />
          </Field>
          <div>
            <span className="label">Cor</span>
            <div className="flex flex-wrap gap-2">
              {PALETTE.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setEditColor(preset)}
                  aria-label={`Cor ${preset}`}
                  className={`h-7 w-7 rounded-full transition ${
                    editColor === preset ? "ring-2 ring-slate-900 ring-offset-2" : "hover:scale-110"
                  }`}
                  style={{ backgroundColor: preset }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={saveEdit} disabled={busy || !editName.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Salvar
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

export function CategoriesClient({ categories }: { categories: Category[] }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
          Organização
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Categorias</h1>
        <p className="mt-1 text-sm text-slate-500">
          As cores aparecem nos gráficos e ajudam a comparar seus gastos.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CategorySection
          type="despesa"
          title="Despesas"
          subtitle="Para onde o dinheiro vai"
          items={categories.filter((category) => category.type === "despesa")}
        />
        <CategorySection
          type="receita"
          title="Receitas"
          subtitle="De onde o dinheiro vem"
          items={categories.filter((category) => category.type === "receita")}
        />
      </div>

      <Card className="flex items-start gap-3 p-4 text-xs leading-relaxed text-slate-500">
        <Tags className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <p>
          Ao excluir uma categoria, ela deixa de aparecer nos formulários, mas os lançamentos
          antigos continuam com o nome — assim seu histórico não perde contexto.
        </p>
      </Card>
    </div>
  );
}

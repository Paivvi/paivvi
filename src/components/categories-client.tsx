"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Tags,
  Trash2,
} from "lucide-react";
import { Button, Card, CardHeader, Field, Modal } from "@/components/ui";
import { PALETTE } from "@/lib/defaults";
import type { Category, TxType } from "@/lib/types";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function ColorPicker({
  color,
  onChange,
  usedColors,
  large = false,
}: {
  color: string;
  onChange: (color: string) => void;
  usedColors: string[];
  large?: boolean;
}) {
  const size = large ? "h-7 w-7" : "h-6 w-6";
  const paletteRest = PALETTE.filter((preset) => !usedColors.includes(preset));
  const isCustom = !usedColors.includes(color) && !PALETTE.includes(color);

  const swatch = (preset: string) => (
    <button
      key={preset}
      type="button"
      onClick={() => onChange(preset)}
      aria-label={`Cor ${preset}`}
      className={`${size} rounded-full transition ${
        color === preset ? "ring-2 ring-slate-900 ring-offset-2" : "hover:scale-110"
      }`}
      style={{ backgroundColor: preset }}
    />
  );

  return (
    <div className="space-y-2">
      {usedColors.length > 0 ? (
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Cores usadas
          </span>
          <div className="mt-1 flex flex-wrap gap-1.5">{usedColors.map(swatch)}</div>
        </div>
      ) : null}
      <div>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Paleta
        </span>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {paletteRest.map(swatch)}
          <label
            className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2 text-[10px] font-semibold transition ${
              isCustom
                ? "border-slate-900 text-slate-900 ring-2 ring-slate-900 ring-offset-1"
                : "border-slate-200 text-slate-600 hover:border-slate-300"
            }`}
            title="Escolher outra cor"
          >
            <span
              className="h-4 w-4 rounded-full border border-slate-200"
              style={{ backgroundColor: color }}
            />
            Outra cor
            <input
              type="color"
              value={color}
              onChange={(event) => onChange(event.target.value)}
              className="sr-only"
            />
          </label>
        </div>
      </div>
      <p className="text-[10px] leading-relaxed text-slate-400">
        A cor escolhida fica salva em “Cores usadas” para reaproveitar em outras categorias.
      </p>
    </div>
  );
}

function CategorySection({
  type,
  title,
  subtitle,
  items,
  usedColors,
  onColorUsed,
}: {
  type: TxType;
  title: string;
  subtitle: string;
  items: Category[];
  usedColors: string[];
  onColorUsed: (color: string) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[0]);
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
      onColorUsed(color);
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
        onColorUsed(editColor);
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
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={<span className="text-xs text-slate-500">{items.length}</span>}
      />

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
          <Button
            onClick={add}
            disabled={saving || !name.trim()}
            size="icon"
            className="h-11 w-11 shrink-0"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </Button>
        </div>

        <ColorPicker color={color} onChange={setColor} usedColors={usedColors} />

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
                    setEditColor((category.color ?? PALETTE[0]).toLowerCase());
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
            <ColorPicker
              color={editColor}
              onChange={setEditColor}
              usedColors={usedColors}
              large
            />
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
  const router = useRouter();
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [addingDefaults, setAddingDefaults] = useState(false);
  const [defaultsMessage, setDefaultsMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("paivvi_recent_colors");
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return;
      setRecentColors(
        parsed
          .filter((item): item is string => typeof item === "string" && HEX_COLOR.test(item))
          .map((item) => item.toLowerCase())
          .slice(0, 36)
      );
    } catch {
      // localStorage pode estar bloqueado; segue com a paleta fixa.
    }
  }, []);

  function rememberColor(color: string) {
    if (!HEX_COLOR.test(color)) return;
    setRecentColors((current) => {
      const normalized = color.toLowerCase();
      const next = [
        normalized,
        ...current.filter((item) => item.toLowerCase() !== normalized),
      ].slice(0, 36);
      try {
        window.localStorage.setItem("paivvi_recent_colors", JSON.stringify(next));
      } catch {
        // ignora
      }
      return next;
    });
  }

  async function addDefaults() {
    setAddingDefaults(true);
    setDefaultsMessage(null);
    try {
      const res = await fetch("/api/categories/defaults", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { added?: number; error?: string };
      if (!res.ok) {
        setDefaultsMessage(data.error ?? "Não foi possível adicionar as categorias sugeridas.");
        return;
      }
      const added = Number(data.added ?? 0);
      setDefaultsMessage(
        added > 0
          ? `${added} categoria${added === 1 ? "" : "s"} adicionada${added === 1 ? "" : "s"}.`
          : "As categorias sugeridas já estão todas aqui."
      );
      if (added > 0) router.refresh();
    } catch {
      setDefaultsMessage("Falha de conexão. Tente novamente.");
    } finally {
      setAddingDefaults(false);
    }
  }

  const usedColors = Array.from(
    new Set([
      ...categories
        .map((category) => category.color)
        .filter((color): color is string => typeof color === "string" && HEX_COLOR.test(color))
        .map((color) => color.toLowerCase()),
      ...recentColors.map((color) => color.toLowerCase()),
    ])
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            Organização
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Categorias</h1>
          <p className="mt-1 text-sm text-slate-500">
            As cores aparecem nos gráficos e ajudam a comparar seus gastos.
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <Button variant="secondary" size="sm" onClick={addDefaults} disabled={addingDefaults}>
            {addingDefaults ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Adicionar categorias sugeridas
          </Button>
          {defaultsMessage ? (
            <span className="text-[11px] text-slate-500">{defaultsMessage}</span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CategorySection
          type="despesa"
          title="Despesas"
          subtitle="Para onde o dinheiro vai"
          items={categories.filter((category) => category.type === "despesa")}
          usedColors={usedColors}
          onColorUsed={rememberColor}
        />
        <CategorySection
          type="receita"
          title="Receitas"
          subtitle="De onde o dinheiro vem"
          items={categories.filter((category) => category.type === "receita")}
          usedColors={usedColors}
          onColorUsed={rememberColor}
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

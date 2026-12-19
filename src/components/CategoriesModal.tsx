import { useState, type FormEvent } from 'react';
import { X, Plus, Trash2, Pencil, Check } from 'lucide-react';
import type { Category } from '../types';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';

interface CategoriesModalProps {
  open: boolean;
  categories: Category[];
  onClose: () => void;
  onChanged: () => void;
}

export function CategoriesModal({ open, categories, onClose, onChanged }: CategoriesModalProps) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), description: description.trim() }),
      });
      setName('');
      setDescription('');
      toast.success('Kategori ditambahkan.');
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah kategori.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (id: string) => {
    if (!editName.trim()) return;
    setBusy(true);
    try {
      await apiFetch(`/api/categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: editName.trim() }),
      });
      setEditingId(null);
      toast.success('Kategori diperbarui.');
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui kategori.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/categories/${id}`, { method: 'DELETE' });
      toast.success('Kategori dihapus.');
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus kategori.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Kelola Kategori Produk</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 border-b border-slate-100 bg-slate-50/70 space-y-2.5">
          <div className="flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama kategori baru"
              required
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah</span>
            </button>
          </div>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Deskripsi (opsional)"
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
          />
        </form>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {categories.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">Belum ada kategori.</p>
          ) : (
            categories.map((cat) => (
              <div key={cat.id} className="px-4 py-3 flex items-center justify-between gap-2">
                {editingId === cat.id ? (
                  <div className="flex-1 flex gap-2">
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1 px-2.5 py-1 rounded-lg border border-brand-400 text-sm focus:outline-none"
                      autoFocus
                    />
                    <button
                      onClick={() => handleUpdate(cat.id)}
                      className="p-1.5 rounded-lg bg-brand-700 text-white hover:bg-brand-800"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{cat.name}</p>
                    {cat.description && (
                      <p className="text-xs text-slate-500 truncate">{cat.description}</p>
                    )}
                  </div>
                )}
                {editingId !== cat.id && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditName(cat.name);
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand-700"
                      title="Edit kategori"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(cat.id)}
                      disabled={busy}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      title="Hapus kategori"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

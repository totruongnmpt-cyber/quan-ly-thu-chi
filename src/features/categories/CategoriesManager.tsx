import { Archive, ArchiveRestore, Download, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { IconBubble } from '@/components/Icon';
import { ColorPicker, IconPicker } from '@/components/Pickers';
import { Badge, Card, Field, Modal, Segmented, useConfirm } from '@/components/ui';
import { useAction, useCategories } from '@/hooks/data';
import { api, download } from '@/lib/api';
import type { Category } from '@/types';

export function CategoriesManager() {
  const { data: cats = [] } = useCategories(true);
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [form, setForm] = useState<{ cat?: Category; parent?: number } | null>(null);
  const confirm = useConfirm();
  const toggle = useAction((c: Category) => api.put(`/categories/${c.id}`, { ...c, is_archived: !c.is_archived }), { success: 'Đã cập nhật danh mục' });
  const del = useAction((id: number) => api.del(`/categories/${id}`), { success: 'Đã xóa danh mục' });
  const [q, setQ] = useState('');
  const suggest = useAction(() => api.post<{ added: number }>('/categories/suggested'), {
    success: (r) => (r.added ? `Đã thêm ${r.added} danh mục gợi ý` : 'Đã có đủ danh mục gợi ý'),
  });
  const list = cats.filter((c) => c.type === type);
  const allParents = list.filter((c) => !c.parent_id);
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
  const hit = (c: Category) => !q.trim() || norm(c.name).includes(norm(q.trim()));
  const parents = allParents.filter((p) => hit(p) || list.some((c) => c.parent_id === p.id && hit(c)));
  return (
    <Card
      title="Danh mục thu chi"
      action={
        <div className="flex gap-2">
          <button className="btn-outline btn-sm" onClick={() => download('/export/categories?format=xlsx')}>
            <Download size={14} />
          </button>
          <button className="btn-primary btn-sm" onClick={() => setForm({})}>
            <Plus size={14} /> Thêm
          </button>
        </div>
      }
    >
      <Segmented
        className="mb-3"
        value={type}
        onChange={setType}
        options={[
          { value: 'EXPENSE', label: 'Chi tiêu' },
          { value: 'INCOME', label: 'Thu nhập' },
        ]}
      />
      <div className="relative mb-2">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input pl-9" placeholder="Tìm theo tên danh mục" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="divide-y divide-line">
        {parents.map((p) => (
          <li key={p.id}>
            <Row c={p} onEdit={() => setForm({ cat: p })} onAddChild={() => setForm({ parent: p.id })} onToggle={() => toggle.mutate(p)} onDelete={async () => (await confirm({ title: 'Xóa danh mục?', message: `Xóa “${p.name}”? Chỉ xóa được danh mục chưa dùng.`, danger: true, confirmText: 'Xóa' })) && del.mutate(p.id)} />
            {list
              .filter((c) => c.parent_id === p.id && (hit(p) || hit(c)))
              .map((c) => (
                <div key={c.id} className="pl-8">
                  <Row c={c} onEdit={() => setForm({ cat: c })} onToggle={() => toggle.mutate(c)} onDelete={async () => (await confirm({ title: 'Xóa danh mục?', message: `Xóa “${c.name}”?`, danger: true, confirmText: 'Xóa' })) && del.mutate(c.id)} />
                </div>
              ))}
          </li>
        ))}
      </ul>
      <button className="btn-outline btn-sm mt-3" onClick={() => suggest.mutate(undefined)} disabled={suggest.isPending}>
        <Sparkles size={14} /> Bổ sung danh mục gợi ý (Ăn sáng, Xăng xe, Tiền điện...)
      </button>
      <p className="mt-3 text-[11px] text-muted">Bổ sung chỉ thêm danh mục còn thiếu, không sửa hay xóa danh mục đang có. Danh mục đã có giao dịch không thể xóa, chỉ có thể ẩn (lưu trữ) để giữ lịch sử báo cáo.</p>
      {form && <CategoryForm cat={form.cat} parentId={form.parent} type={type} parents={allParents} onClose={() => setForm(null)} />}
    </Card>
  );
}

function Row({ c, onEdit, onAddChild, onToggle, onDelete }: { c: Category; onEdit: () => void; onAddChild?: () => void; onToggle: () => void; onDelete: () => void }) {
  return (
    <div className={`flex items-center gap-3 py-2 ${c.is_archived ? 'opacity-50' : ''}`}>
      <IconBubble name={c.icon} color={c.color} size={30} />
      <div className="flex-1 text-sm">
        {c.name} {c.is_archived ? <Badge>Đã ẩn</Badge> : null}
        <span className="ml-1 text-[11px] text-muted">{c.usage_count} giao dịch</span>
      </div>
      {onAddChild && (
        <button className="btn-ghost h-8 w-8 p-0" title="Thêm danh mục con" onClick={onAddChild}>
          <Plus size={14} />
        </button>
      )}
      <button className="btn-ghost h-8 w-8 p-0" title="Sửa" onClick={onEdit}>
        <Pencil size={14} />
      </button>
      <button className="btn-ghost h-8 w-8 p-0" title={c.is_archived ? 'Hiện lại' : 'Ẩn'} onClick={onToggle}>
        {c.is_archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
      </button>
      {c.usage_count === 0 && (
        <button className="btn-ghost h-8 w-8 p-0 text-expense" title="Xóa" onClick={onDelete}>
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}

function CategoryForm({ cat, parentId, type, parents, onClose }: { cat?: Category; parentId?: number; type: 'INCOME' | 'EXPENSE'; parents: Category[]; onClose: () => void }) {
  const [name, setName] = useState(cat?.name ?? '');
  const [parent, setParent] = useState<number | null>(cat?.parent_id ?? parentId ?? null);
  const [icon, setIcon] = useState(cat?.icon ?? 'circle');
  const [color, setColor] = useState(cat?.color ?? '#795548');
  const save = useAction(
    () => {
      const body = { name, type: cat?.type ?? type, parent_id: parent, icon, color, is_archived: !!cat?.is_archived };
      return cat ? api.put(`/categories/${cat.id}`, body) : api.post('/categories', body);
    },
    { success: 'Đã lưu danh mục', onSuccess: onClose },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={cat ? 'Sửa danh mục' : 'Danh mục mới'}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button className="btn-primary" disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>
            Lưu
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Tên danh mục">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} />
        </Field>
        <Field label="Danh mục cha (tùy chọn)">
          <select className="input" value={parent ?? ''} onChange={(e) => setParent(Number(e.target.value) || null)}>
            <option value="">Không (danh mục chính)</option>
            {parents
              .filter((p) => p.id !== cat?.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Màu">
          <ColorPicker value={color} onChange={setColor} />
        </Field>
        <Field label="Biểu tượng">
          <IconPicker value={icon} onChange={setIcon} color={color} />
        </Field>
      </div>
    </Modal>
  );
}

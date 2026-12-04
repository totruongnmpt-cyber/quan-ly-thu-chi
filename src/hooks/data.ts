import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui';
import { api } from '@/lib/api';
import type { Account, Category } from '@/types';

export const useAccounts = (all = false) => useQuery({ queryKey: ['accounts', all], queryFn: () => api.get<Account[]>(`/accounts${all ? '?all=1' : ''}`) });
export const useCategories = (all = false) => useQuery({ queryKey: ['categories', all], queryFn: () => api.get<Category[]>(`/categories${all ? '?all=1' : ''}`) });

/**
 * Mutation chung: sau khi ghi thành công, làm mới TOÀN BỘ dữ liệu đang hiển thị
 * (số dư, dashboard, báo cáo, ngân sách...) để luôn nhất quán (G10).
 */
export function useAction<TVars = void, TRes = unknown>(fn: (v: TVars) => Promise<TRes>, opts: { success?: string | ((r: TRes) => string); onSuccess?: (r: TRes) => void } = {}) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'auth-status' });
      if (opts.success) toast(typeof opts.success === 'function' ? opts.success(r) : opts.success);
      opts.onSuccess?.(r);
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
}

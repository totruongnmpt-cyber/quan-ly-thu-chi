import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { Transaction, TxType } from '@/types';
import { TransactionForm } from './TransactionForm';

export interface TxFormOpen {
  type?: Extract<TxType, 'INCOME' | 'EXPENSE' | 'TRANSFER'>;
  edit?: Transaction;
  copyFrom?: Transaction;
  accountId?: number;
}

const Ctx = createContext<(o?: TxFormOpen) => void>(() => undefined);
export const useTxForm = () => useContext(Ctx);

export function TxFormProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TxFormOpen | null>(null);
  const [key, setKey] = useState(0);
  const open = useCallback((o: TxFormOpen = {}) => {
    setKey((k) => k + 1);
    setState(o);
  }, []);
  return (
    <Ctx.Provider value={open}>
      {children}
      {state && <TransactionForm key={key} {...state} onClose={() => setState(null)} />}
    </Ctx.Provider>
  );
}

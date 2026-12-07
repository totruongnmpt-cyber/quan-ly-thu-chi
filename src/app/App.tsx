import { Coffee } from 'lucide-react';
import { Link, Route, Routes } from 'react-router-dom';
import { AdminPage } from '@/features/admin/AdminPage';
import { Loading } from '@/components/ui';
import { AccountDetailPage, AccountsPage } from '@/features/accounts/AccountsPage';
import { AssistantPage } from '@/features/assistant/AssistantPage';
import { BudgetsPage } from '@/features/budgets/BudgetsPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { DebtsPage } from '@/features/debts/DebtsPage';
import { RecurringPage } from '@/features/recurring/RecurringPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { SavingsPage } from '@/features/savings/SavingsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { MorePage } from '@/features/more/MorePage';
import { TransactionDetailPage } from '@/features/transactions/TransactionDetailPage';
import { TransactionsPage } from '@/features/transactions/TransactionsPage';
import { TxFormProvider } from '@/features/transactions/TxFormProvider';
import { LoginScreen, SetupScreen } from './AuthScreens';
import { Layout } from './Layout';
import { useSession } from './session';

function NotFound() {
  return (
    <div className="flex flex-col items-center py-20 text-center">
      <Coffee size={40} className="mb-3 text-gold" />
      <h1 className="page-title">Không tìm thấy trang</h1>
      <Link to="/" className="btn-primary mt-4">
        Về Tổng quan
      </Link>
    </div>
  );
}

export function App() {
  const { status } = useSession();
  if (!status) return <Loading label="Đang pha cà phê..." />;
  if (!status.initialized) return <SetupScreen />;
  if (!status.authenticated) return <LoginScreen locked={status.locked} name={status.display_name} />;
  return (
    <TxFormProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="transactions/:id" element={<TransactionDetailPage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="accounts/:id" element={<AccountDetailPage />} />
          <Route path="budgets" element={<BudgetsPage />} />
          <Route path="savings" element={<SavingsPage />} />
          <Route path="debts" element={<DebtsPage />} />
          <Route path="recurring" element={<RecurringPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="assistant" element={<AssistantPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="more" element={<MorePage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </TxFormProvider>
  );
}

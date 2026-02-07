import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">{t('dashboard.title')}</h1>
      <p className="text-gray-600">
        {t('common.appName')} — {user?.firstName} {user?.lastName}
      </p>
    </div>
  );
}

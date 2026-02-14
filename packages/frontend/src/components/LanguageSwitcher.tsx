import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();

  return (
    <div className="flex items-center gap-1">
      <Globe className="w-4 h-4 text-blue-200" />
      <select
        value={i18n.language}
        onChange={(e) => i18n.changeLanguage(e.target.value)}
        className="rounded-md border border-white/20 bg-white/10 px-2 py-1 text-sm text-white shadow-sm focus:border-white/40 focus:outline-none focus:ring-1 focus:ring-white/30 [&>option]:text-gray-900"
        aria-label={t('user.language')}
      >
        <option value="de">{t('user.german')}</option>
        <option value="en">{t('user.english')}</option>
      </select>
    </div>
  );
}

import { useSearchParams } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../../data/firebase';
import { FundsSettings } from '../organisms/settings/FundsSettings';
import { MethodsSettings } from '../organisms/settings/MethodsSettings';
import { CategoriesSettings } from '../organisms/settings/CategoriesSettings';
import { BudgetsSettings } from '../organisms/settings/BudgetsSettings';
import { RecurringSettings } from '../organisms/settings/RecurringSettings';
import { PresetsSettings } from '../organisms/settings/PresetsSettings';
import styles from '../organisms/settings/settings.module.scss';

type Segment = 'funds' | 'methods' | 'categories' | 'budgets' | 'recurring' | 'presets';

const SEGMENTS: Segment[] = ['funds', 'methods', 'categories', 'budgets', 'recurring', 'presets'];

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const segParam = searchParams.get('seg') as Segment | null;
  const segment: Segment = segParam && SEGMENTS.includes(segParam) ? segParam : 'funds';
  const setSegment = (v: Segment) => setSearchParams({ seg: v }, { replace: true });

  return (
    <div className={styles.page}>
      <div className={styles.segmentBar}>
        <div className={styles.segmentGroup}>
          {([
            { id: 'funds', label: '資金' },
            { id: 'methods', label: '方法' },
            { id: 'categories', label: 'カテゴリ' },
            { id: 'budgets', label: '予算' },
            { id: 'recurring', label: '繰返' },
            { id: 'presets', label: 'よく使う' },
          ] as { id: Segment; label: string }[]).map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setSegment(id)}
              className={`${styles.segBtn} ${segment === id ? styles.active : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.scroll}>
        {segment === 'funds' && <FundsSettings />}
        {segment === 'methods' && <MethodsSettings />}
        {segment === 'categories' && <CategoriesSettings />}
        {segment === 'budgets' && <BudgetsSettings />}
        {segment === 'recurring' && <RecurringSettings />}
        {segment === 'presets' && <PresetsSettings />}

        <div className={styles.logoutSection}>
          <p className={styles.emailLabel}>{auth.currentUser?.email}</p>
          <button onClick={() => signOut(auth)} className={styles.logoutBtn}>
            ログアウト
          </button>
        </div>
      </div>
    </div>
  );
}

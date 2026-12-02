import { useNavigate, useLocation } from 'react-router-dom';
import { IconBalance, IconHistory, IconPlus, IconAnalytics, IconSettings } from '../atoms/Icon';
import styles from './BottomNav.module.scss'

export function BottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const tabs = [
    { path: '/balance',   Icon: IconBalance,   label: '残高' },
    { path: '/history',   Icon: IconHistory,   label: '履歴' },
    { path: '/analytics', Icon: IconAnalytics, label: '集計' },
    { path: '/settings',  Icon: IconSettings,  label: '設定' },
  ]

  // クエリ違いでもタブは同一扱いにしたいので pathname の前方一致で判定
  const isActive = (path: string) => pathname === path;

  return (
    <nav className={styles.nav}>
      <div className={styles.inner}>
        {tabs.slice(0, 2).map(({ path, Icon, label }) => (
          <button
            key={path}
            onClick={() => navigate(path)}
            className={`${styles.tabBtn} ${isActive(path) ? styles.active : ''}`}
          >
            <Icon size={22} strokeWidth={isActive(path) ? 2 : 1.5} />
            <span className={styles.tabLabel}>{label}</span>
          </button>
        ))}

        <button onClick={() => navigate('/input')} className={styles.addBtn}>
          <div className={`${styles.addBtnInner} ${isActive('/input') ? styles.active : ''}`}>
            <IconPlus size={26} />
          </div>
        </button>

        {tabs.slice(2).map(({ path, Icon, label }) => (
          <button
            key={path}
            onClick={() => navigate(path)}
            className={`${styles.tabBtn} ${isActive(path) ? styles.active : ''}`}
          >
            <Icon size={22} strokeWidth={isActive(path) ? 2 : 1.5} />
            <span className={styles.tabLabel}>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  )
}

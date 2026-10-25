import { useState, useEffect } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { auth } from './data/firebase'
import { initializeSeedData } from './data/seed'
import { executeRecurringTransactions } from './data/recurring'
import { BottomNav } from './components/layout/BottomNav'
import { BalancePage } from './components/pages/BalancePage'
import { HistoryPage } from './components/pages/HistoryPage'
import { InputPage } from './components/pages/InputPage'
import { AnalyticsPage } from './components/pages/AnalyticsPage'
import { SettingsPage } from './components/pages/SettingsPage'
import { LoginPage } from './components/pages/LoginPage'
import { IOSInstallBanner } from './components/layout/IOSInstallBanner'
import { AppDataProvider, useAppData } from './hooks/useAppData'
import type { Txn } from './core/types'
import styles from './App.module.scss'

function App() {
  const [isInitialized, setIsInitialized] = useState(false)
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [isHidden, setIsHidden] = useState(false)

  useEffect(() => {
    const handler = () => setIsHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', handler)
    return () => document.removeEventListener('visibilitychange', handler)
  }, [])

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      if (u) {
        initializeSeedData()
          .then(() => executeRecurringTransactions())
          .then(() => setIsInitialized(true))
          .catch(() => setIsInitialized(true))
      }
    })
  }, [])

  if (user === undefined) {
    return <div className={styles.loading}>読み込み中...</div>
  }

  if (user === null) {
    return (
      <>
        <LoginPage />
        <IOSInstallBanner />
      </>
    )
  }

  if (!isInitialized) {
    return <div className={styles.loading}>読み込み中...</div>
  }

  return (
    <AppDataProvider>
      <AuthedApp isHidden={isHidden} />
    </AppDataProvider>
  )
}

const TAB_LABELS: Record<string, string> = {
  balance: '残高',
  history: '履歴',
  input: '入力',
  analytics: '集計',
  settings: '設定',
}

// 認証後の本体。データ Provider の内側で動くので useAppData が使える。
function AuthedApp({ isHidden }: { isHidden: boolean }) {
  const { loading, reload } = useAppData()
  const [currentTab, setCurrentTab] = useState('balance')
  const [editingTxn, setEditingTxn] = useState<Txn | null>(null)

  // 初回ロード＋タブ切替ごとに裏で最新化（キャッシュ描画のままなのでちらつかない）
  useEffect(() => { reload() }, [currentTab, reload])

  const handleTabChange = (tab: string) => {
    if (tab !== 'input') setEditingTxn(null)
    setCurrentTab(tab)
  }

  const handleEditTxn = (txn: Txn) => {
    setEditingTxn(txn)
    setCurrentTab('input')
  }

  const renderScreen = () => {
    switch (currentTab) {
      case 'balance':
        return <BalancePage onNavigate={setCurrentTab} />
      case 'history':
        return <HistoryPage onEditTxn={handleEditTxn} />
      case 'input':
        return <InputPage editingTxn={editingTxn} onEditDone={() => { setEditingTxn(null); setCurrentTab('history'); }} />
      case 'analytics':
        return <AnalyticsPage />
      case 'settings':
        return <SettingsPage />
      default:
        return <BalancePage onNavigate={setCurrentTab} />
    }
  }

  if (loading) {
    return <div className={styles.loading}>読み込み中...</div>
  }

  return (
    <>
      {isHidden && (
        <div className={styles.privacyMask}>
          <h1 className={styles.privacyLogo}>Kakeibo</h1>
        </div>
      )}
      <div className={styles.layout}>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <h1 className={styles.logo}>Kakeibo</h1>
            <span className={styles.pageTitle}>{TAB_LABELS[currentTab]}</span>
          </div>
        </header>
        <div className={styles.app}>
          <main className={styles.main}>
            {renderScreen()}
          </main>
          <BottomNav currentTab={currentTab} onTabChange={handleTabChange} />
        </div>
      </div>
      <IOSInstallBanner />
    </>
  )
}

export default App

import { useShallow } from 'zustand/react/shallow'
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import { WelcomePage } from './pages/WelcomePage'
import { FileManagerPage } from './pages/FileManagerPage'
import { Toaster } from './components/ui/toaster'
import { TitleBarWithTabs } from './components/layout/TitleBarWithTabs'
import { UpdateDialog } from './components/dialogs/UpdateDialog'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useUpdater } from './hooks/use-updater'
import { useTabManager } from './hooks/use-tab-manager'
import { useWindowSync } from './hooks/use-window-sync'
import { useAppSync } from './hooks/use-app-sync'
import { useAppStore } from './stores/app-store'

const SettingsDialog = lazy(() => import('./components/dialogs/SettingsDialog').then(module => ({ default: module.SettingsDialog })))

function AppContent() {
  const navigate = useNavigate()
  const location = useLocation()
  const initStartedRef = useRef(false)
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { status, checkForUpdates, openRelease, installAndRestart, updateAndRestart } = useUpdater()
  useAppSync()
  const { initializeApp, isInitialized, sessionRevision, setCurrentSession, navigateToPath } = useAppStore(useShallow(state => ({
    initializeApp: state.initializeApp,
    isInitialized: state.isInitialized,
    sessionRevision: state.sessionRevision,
    setCurrentSession: state.setCurrentSession,
    navigateToPath: state.navigateToPath,
  })))
  const {
    windowTabs,
    activeTabId,
    switchTab,
    closeTab,
    reorderTab,
    tabs,
  } = useTabManager()
  const { handleTabDragOut } = useWindowSync()

  useEffect(() => {
    if (initStartedRef.current || isInitialized) {
      return
    }

    initStartedRef.current = true
    void initializeApp()
  }, [initializeApp, isInitialized])

  useEffect(() => {
    if (status.available && !status.readyToInstall) {
      setUpdateDialogOpen(true)
    }
  }, [status.available, status.readyToInstall])

  const handleCheckForUpdates = useCallback(() => {
    setUpdateDialogOpen(true)
    void checkForUpdates(false)
  }, [checkForUpdates])

  const handleUpdate = async () => {
    if (status.readyToInstall) {
      await installAndRestart()
    } else if (status.available) {
      await updateAndRestart()
    }
  }

  const handleTabClick = useCallback((tabId: string) => {
    switchTab(tabId)
    const tab = tabs.find(t => t.tabId === tabId)
    if (tab) {
      setCurrentSession(tab.session)
      void navigateToPath(tab.path)
      navigate(`/manager/${tab.session.id}`)
    }
  }, [navigate, navigateToPath, setCurrentSession, switchTab, tabs])

  const handleTabClose = useCallback((tabId: string) => {
    const closingIndex = tabs.findIndex((tab) => tab.tabId === tabId)
    const nextTabs = tabs.filter((tab) => tab.tabId !== tabId)
    const closedWasActive = activeTabId === tabId

    closeTab(tabId)

    if (nextTabs.length === 0) {
      setCurrentSession(null)
      navigate('/')
      return
    }

    if (closedWasActive) {
      const nextIndex = Math.min(closingIndex, nextTabs.length - 1)
      const nextTab = nextTabs[nextIndex]
      if (nextTab) {
        setCurrentSession(nextTab.session)
        void navigateToPath(nextTab.path)
        navigate(`/manager/${nextTab.session.id}`)
      }
    }
  }, [activeTabId, closeTab, navigate, navigateToPath, setCurrentSession, tabs])

  const handleNewTab = useCallback(() => {
    setCurrentSession(null)
    navigate('/')
  }, [navigate, setCurrentSession])

  useEffect(() => {
    const match = location.pathname.match(/^\/manager\/(.+)$/)
    if (match) {
      const sessionId = match[1]
      const matchingTab = tabs.find(t => t.session.id === sessionId)
      if (matchingTab && matchingTab.tabId !== activeTabId) {
        switchTab(matchingTab.tabId)
      }
    }
  }, [location.pathname, tabs, activeTabId, switchTab])

  return (
    <div className="h-screen w-screen bg-background text-foreground flex flex-col overflow-hidden">
      {/* TitleBar with tabs - always rendered outside ErrorBoundary */}
      <TitleBarWithTabs
        tabs={windowTabs}
        activeTabId={location.pathname === '/' ? null : activeTabId}
        onTabClick={handleTabClick}
        onTabClose={handleTabClose}
        onTabReorder={reorderTab}
        onTabDragOut={handleTabDragOut}
        onNewTab={handleNewTab}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Wrap the rest of the app in ErrorBoundary */}
      <ErrorBoundary>
        {/* Outer scroll container so only app content scrolls */}
        <div className="flex-1 min-h-0 overflow-auto">
          <div className="h-full flex flex-col">
            {/* Route outlet fills remaining height */}
            <div className="flex-1 min-h-0">
              <Routes>
                <Route path="/" element={<WelcomePage />} />
                <Route path="/manager/:sessionId" element={<FileManagerPage key={`${location.pathname}:${sessionRevision}`} />} />
              </Routes>
            </div>
          </div>
        </div>
        <Toaster />

        {settingsOpen && (
          <Suspense fallback={null}>
            <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onCheckForUpdates={handleCheckForUpdates} />
          </Suspense>
        )}

        {/* Update Dialog */}
        <UpdateDialog
          open={updateDialogOpen}
          onOpenChange={setUpdateDialogOpen}
          status={status}
          onUpdate={handleUpdate}
          onOpenRelease={openRelease}
          onCheckForUpdates={handleCheckForUpdates}
        />
      </ErrorBoundary>
    </div>
  )
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  )
}

export default App

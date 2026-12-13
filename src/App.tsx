import { lazy, Suspense, useEffect, useState } from 'react';
import { DashboardView } from './components/dashboard/DashboardView';
import { SidebarNav, type NavTab } from './components/layout/SidebarNav';
import { LeaderboardView } from './components/leaderboard/LeaderboardView';
import { GameLobby } from './components/lobby/GameLobby';
import { PlayerSetupForm, type TableSetupConfig } from './components/lobby/PlayerSetupForm';
import { PcMatchArena } from './components/pc-battle/PcMatchArena';
import { RulesDrawer } from './components/rules/RulesDrawer';
import { RulesPageView } from './components/rules/RulesPageView';
import { SuggestionFormView } from './components/suggestions/SuggestionFormView';
import { ActionDock } from './components/table/ActionDock';
import { EndGameModal } from './components/table/EndGameModal';
import { PlayerSeatCard } from './components/table/PlayerSeatCard';
import { PotHero } from './components/table/PotHero';
import { TableHeader } from './components/table/TableHeader';
import { WinnerModal } from './components/table/WinnerModal';
import { WalletDrawer } from './components/wallet/WalletDrawer';
import { useAuthWallet } from './hooks/useAuthWallet';
import { useGameSession } from './hooks/useGameSession';
import type { GameType } from './types/game';

const AdminGuard = lazy(() =>
  import('./components/admin/AdminGuard').then((m) => ({ default: m.AdminGuard }))
);
const AdminConsole = lazy(() =>
  import('./components/admin/AdminConsole').then((m) => ({ default: m.AdminConsole }))
);

export default function App() {
  const {
    session,
    canUndo,
    isBalanced,
    hasLiabilityWarning,
    startSession,
    dispatchPot,
    dispatchHouse,
    undo,
    endGame,
    clearSession,
  } = useGameSession();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [inSetup, setInSetup] = useState<boolean>(false);
  const [pcMatchGame, setPcMatchGame] = useState<GameType | null>(null);
  const [selectedGame, setSelectedGame] = useState<GameType>('teen-patti');
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [rulesGame, setRulesGame] = useState<GameType>('teen-patti');
  const [winnerModalOpen, setWinnerModalOpen] = useState<boolean>(false);
  const [endGameModalOpen, setEndGameModalOpen] = useState<boolean>(false);
  const [walletOpen, setWalletOpen] = useState<boolean>(false);
  const [selectedMultiplier, setSelectedMultiplier] = useState<number>(1);

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.pathname === '/admin'
  );

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(window.location.pathname === '/admin');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleRedirectHome = () => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
    setIsAdminRoute(false);
  };

  const authWallet = useAuthWallet();

  if (isAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-canvas text-xs text-text-secondary">
            Loading Admin Console...
          </div>
        }
      >
        <AdminGuard onRedirectHome={handleRedirectHome}>
          <div className="min-h-screen bg-canvas p-6 text-text-primary">
            <div className="mx-auto max-w-6xl space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-4">
                <div>
                  <h1 className="text-xl font-bold text-text-primary">House Admin Console</h1>
                  <p className="text-xs text-text-secondary">
                    Authenticated as {authWallet.profile?.email ?? 'Admin'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRedirectHome}
                  className="rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-semibold text-text-primary hover:border-surface-active-border"
                >
                  Back to ChipStack
                </button>
              </div>
              <AdminConsole />
            </div>
          </div>
        </AdminGuard>
      </Suspense>
    );
  }

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setInSetup(false);
    setPcMatchGame(null);
  };

  const handleOpenRules = (game?: GameType) => {
    setRulesGame(game ?? session?.gameType ?? selectedGame);
    setRulesOpen(true);
  };

  const handleStartSetup = (game: GameType) => {
    setSelectedGame(game);
    setPcMatchGame(null);
    setInSetup(true);
  };

  const handleStartPcMatch = (game: GameType) => {
    setInSetup(false);
    setPcMatchGame(game);
  };

  const handleLaunchTable = (config: TableSetupConfig) => {
    setWinnerModalOpen(false);
    setEndGameModalOpen(false);
    setInSetup(false);
    startSession(config);
    setSelectedMultiplier(1);
  };

  const handleConfirmEndGame = () => {
    setWinnerModalOpen(false);
    setEndGameModalOpen(false);
    endGame();
  };

  const handleNewGame = () => {
    setWinnerModalOpen(false);
    setEndGameModalOpen(false);
    clearSession();
    setInSetup(false);
    setActiveTab('dashboard');
  };

  // Pre-game Dashboard Shell (Poker Core-inspired Sidebar + Bento Views)
  if (session === null) {
    return (
      <div className="flex min-h-screen flex-col overflow-x-clip bg-canvas text-text-primary md:flex-row">
        <SidebarNav
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          onOpenWallet={() => setWalletOpen(true)}
          walletBalance={authWallet.profile?.wallet_balance ?? null}
        />

        <div
          key={
            pcMatchGame
              ? `pc-${pcMatchGame}`
              : inSetup
                ? `setup-${selectedGame}`
                : activeTab
          }
          className="animate-frame-in min-w-0 flex-1"
        >
          {pcMatchGame ? (
            <PcMatchArena
              gameType={pcMatchGame}
              profile={authWallet.profile}
              onBack={() => setPcMatchGame(null)}
              onOpenWallet={() => setWalletOpen(true)}
              onRefreshWallet={() => authWallet.refreshWallet(authWallet.user?.id)}
            />
          ) : inSetup ? (
            <PlayerSetupForm
              gameType={selectedGame}
              onBack={() => setInSetup(false)}
              onSubmit={handleLaunchTable}
            />
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              onNavigate={handleSelectTab}
              onQuickStartGame={handleStartSetup}
            />
          ) : activeTab === 'games' ? (
            <GameLobby
              onStartSetup={handleStartSetup}
              onStartPcMatch={handleStartPcMatch}
              onOpenRules={(game) => handleOpenRules(game)}
            />
          ) : activeTab === 'rules' ? (
            <RulesPageView onStartGame={handleStartSetup} />
          ) : (
            <SuggestionFormView />
          )}
        </div>

        <RulesDrawer
          isOpen={rulesOpen}
          activeGame={rulesGame}
          onSelectGame={setRulesGame}
          onClose={() => setRulesOpen(false)}
        />

        <WalletDrawer
          isOpen={walletOpen}
          onClose={() => setWalletOpen(false)}
          isConfigured={authWallet.isConfigured}
          user={authWallet.user}
          profile={authWallet.profile}
          walletError={authWallet.walletError}
          transactions={authWallet.transactions}
          onRetryWallet={() => authWallet.refreshWallet(authWallet.user?.id)}
          onRedeem={authWallet.redeemVoucher}
          onSignInEmail={authWallet.signInWithEmail}
          onSignUpEmail={authWallet.signUpWithEmail}
          onSignInGoogle={authWallet.signInWithGoogle}
          onSignOut={authWallet.signOut}
        />
      </div>
    );
  }

  // Active Table & End-Game Settlement Shell
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-canvas text-text-primary">
      <TableHeader
        onOpenRules={() => handleOpenRules()}
        onOpenWallet={() => setWalletOpen(true)}
        walletBalance={authWallet.profile?.wallet_balance ?? null}
        onLogoClick={session.isEnded ? handleNewGame : () => setEndGameModalOpen(true)}
        showTableControls={!session.isEnded}
        roundNumber={session.roundNumber}
        isBalanced={isBalanced}
        canUndo={canUndo}
        onUndo={undo}
        onEndGame={() => setEndGameModalOpen(true)}
      />

      {!session.isEnded ? (
        <>
          <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
            <PotHero
              session={session}
              hasLiabilityWarning={hasLiabilityWarning}
              selectedMultiplier={selectedMultiplier}
              onSelectMultiplier={setSelectedMultiplier}
              onDealerRebuy={(amount) =>
                dispatchHouse({ type: 'REBUY_DEALER', amount })
              }
            />

            <section
              aria-label="Player Seats"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
            >
              {session.players.map((player, idx) => {
                const nonFoldedCount = session.players.filter(
                  (p) => p.status !== 'folded' && p.status !== 'bust'
                ).length;
                const isActionable =
                  player.status !== 'folded' &&
                  player.status !== 'bust' &&
                  player.status !== 'all-in';
                const isActiveTurn =
                  session.engineMode === 'pot' &&
                  session.gameType !== 'bluff' &&
                  session.pot > 0 &&
                  nonFoldedCount > 1 &&
                  idx === session.activePlayerIndex &&
                  isActionable;

                return (
                  <PlayerSeatCard
                    key={player.id}
                    player={player}
                    isActiveTurn={isActiveTurn}
                    isDealerSeat={idx === session.dealerIndex}
                  />
                );
              })}
            </section>
          </main>

          <ActionDock
            session={session}
            selectedMultiplier={selectedMultiplier}
            onDispatchPot={dispatchPot}
            onDispatchHouse={dispatchHouse}
            onOpenWinnerModal={() => setWinnerModalOpen(true)}
          />

          <WinnerModal
            isOpen={winnerModalOpen}
            session={session}
            onClose={() => setWinnerModalOpen(false)}
            onDispatchPot={dispatchPot}
            onDispatchHouse={dispatchHouse}
          />

          <EndGameModal
            isOpen={endGameModalOpen}
            session={session}
            onCancel={() => setEndGameModalOpen(false)}
            onConfirmEnd={handleConfirmEndGame}
          />
        </>
      ) : (
        <LeaderboardView session={session} onNewGame={handleNewGame} />
      )}

      <RulesDrawer
        isOpen={rulesOpen}
        activeGame={rulesGame}
        onSelectGame={setRulesGame}
        onClose={() => setRulesOpen(false)}
      />

      <WalletDrawer
        isOpen={walletOpen}
        onClose={() => setWalletOpen(false)}
        isConfigured={authWallet.isConfigured}
        user={authWallet.user}
        profile={authWallet.profile}
        walletError={authWallet.walletError}
        transactions={authWallet.transactions}
        onRetryWallet={() => authWallet.refreshWallet(authWallet.user?.id)}
        onRedeem={authWallet.redeemVoucher}
        onSignInEmail={authWallet.signInWithEmail}
        onSignUpEmail={authWallet.signUpWithEmail}
        onSignInGoogle={authWallet.signInWithGoogle}
        onSignOut={authWallet.signOut}
      />
    </div>
  );
}

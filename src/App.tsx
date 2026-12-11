import { useState } from 'react';
import { DashboardView } from './components/dashboard/DashboardView';
import { SidebarNav, type NavTab } from './components/layout/SidebarNav';
import { LeaderboardView } from './components/leaderboard/LeaderboardView';
import { GameLobby } from './components/lobby/GameLobby';
import { PlayerSetupForm, type TableSetupConfig } from './components/lobby/PlayerSetupForm';
import { RulesDrawer } from './components/rules/RulesDrawer';
import { RulesPageView } from './components/rules/RulesPageView';
import { SuggestionFormView } from './components/suggestions/SuggestionFormView';
import { ActionDock } from './components/table/ActionDock';
import { EndGameModal } from './components/table/EndGameModal';
import { PlayerSeatCard } from './components/table/PlayerSeatCard';
import { PotHero } from './components/table/PotHero';
import { TableHeader } from './components/table/TableHeader';
import { WinnerModal } from './components/table/WinnerModal';
import { useGameSession } from './hooks/useGameSession';
import type { GameType } from './types/game';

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
  const [selectedGame, setSelectedGame] = useState<GameType>('teen-patti');
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [rulesGame, setRulesGame] = useState<GameType>('teen-patti');
  const [winnerModalOpen, setWinnerModalOpen] = useState<boolean>(false);
  const [endGameModalOpen, setEndGameModalOpen] = useState<boolean>(false);
  const [selectedMultiplier, setSelectedMultiplier] = useState<number>(1);

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setInSetup(false);
  };

  const handleOpenRules = (game?: GameType) => {
    setRulesGame(game ?? session?.gameType ?? selectedGame);
    setRulesOpen(true);
  };

  const handleStartSetup = (game: GameType) => {
    setSelectedGame(game);
    setInSetup(true);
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
        <SidebarNav activeTab={activeTab} onSelectTab={handleSelectTab} />

        <div
          key={inSetup ? `setup-${selectedGame}` : activeTab}
          className="animate-frame-in min-w-0 flex-1"
        >
          {inSetup ? (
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
      </div>
    );
  }

  // Active Table & End-Game Settlement Shell
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-canvas text-text-primary">
      <TableHeader
        onOpenRules={() => handleOpenRules()}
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
    </div>
  );
}

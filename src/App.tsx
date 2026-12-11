import { useState } from 'react';
import { GameLobby } from './components/lobby/GameLobby';
import { PlayerSetupForm, type TableSetupConfig } from './components/lobby/PlayerSetupForm';
import { RulesDrawer } from './components/rules/RulesDrawer';
import { TableHeader } from './components/table/TableHeader';
import { GAME_RULES } from './data/rulesData';
import type { GameType } from './types/game';

type Screen = 'lobby' | 'setup' | 'table';

export default function App() {
  const [screen, setScreen] = useState<Screen>('lobby');
  const [selectedGame, setSelectedGame] = useState<GameType>('teen-patti');
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [rulesGame, setRulesGame] = useState<GameType>('teen-patti');
  const [tableConfig, setTableConfig] = useState<TableSetupConfig | null>(null);

  const handleOpenRules = (game?: GameType) => {
    setRulesGame(game ?? selectedGame);
    setRulesOpen(true);
  };

  const handleStartSetup = (game: GameType) => {
    setSelectedGame(game);
    setScreen('setup');
  };

  const handleLaunchTable = (config: TableSetupConfig) => {
    setTableConfig(config);
    setScreen('table');
  };

  const handleEndGame = () => {
    setTableConfig(null);
    setScreen('lobby');
  };

  return (
    <div className="min-h-screen bg-[#0C110E] text-[#F3F4F6]">
      <TableHeader
        onOpenRules={() => handleOpenRules()}
        showTableControls={screen === 'table'}
        roundNumber={1}
        isBalanced={true}
        canUndo={false}
        onEndGame={handleEndGame}
      />

      {screen === 'lobby' && (
        <GameLobby
          onStartSetup={handleStartSetup}
          onOpenRules={(game) => handleOpenRules(game)}
        />
      )}

      {screen === 'setup' && (
        <PlayerSetupForm
          gameType={selectedGame}
          onBack={() => setScreen('lobby')}
          onSubmit={handleLaunchTable}
        />
      )}

      {screen === 'table' && tableConfig && (
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="bento-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2B24] pb-4">
              <div>
                <h1 className="text-xl font-bold text-[#F3F4F6]">
                  {GAME_RULES[tableConfig.gameType].title} Table Ready
                </h1>
                <p className="text-xs text-[#8B9890]">
                  {tableConfig.playerNames.length} players • Deposit{' '}
                  <span className="font-money text-[#22C55E]">₹{tableConfig.initialDeposit}</span> •
                  Min Stake <span className="font-money text-[#EAB308]">₹{tableConfig.minStake}</span>
                </p>
              </div>
              <span className="rounded-full border border-[#23864E]/50 bg-[#18261E] px-3 py-1 text-xs font-medium text-[#22C55E]">
                Phase 3 &amp; 4 Pending
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {tableConfig.playerNames.map((name, idx) => (
                <div
                  key={name}
                  className="rounded-xl border border-[#1F2B24] bg-[#0C110E] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#F3F4F6]">{name}</span>
                    {tableConfig.isPlayerDealer && idx === 0 && (
                      <span className="rounded-md bg-[#18261E] px-1.5 py-0.5 text-[10px] font-semibold text-[#22C55E]">
                        DEALER
                      </span>
                    )}
                  </div>
                  <div className="font-money mt-2 text-lg font-bold text-[#22C55E]">
                    ₹{tableConfig.initialDeposit}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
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

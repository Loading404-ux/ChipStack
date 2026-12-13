import {
  BookOpen,
  Gamepad2,
  LayoutDashboard,
  MessageSquarePlus,
  Plus,
  Spade,
  Wallet,
} from 'lucide-react';

export type NavTab = 'dashboard' | 'games' | 'rules' | 'suggestions';

interface SidebarNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenWallet?: () => void;
  walletBalance?: number | null;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'rules', label: 'Rules', icon: BookOpen },
  { id: 'suggestions', label: 'Suggestions', icon: MessageSquarePlus },
];

export function SidebarNav({
  activeTab,
  onSelectTab,
  onOpenWallet,
  walletBalance = null,
}: SidebarNavProps) {
  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-52 shrink-0 flex-col justify-between border-r border-surface-border bg-[#0E1410] p-3 md:flex">
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-opacity hover:opacity-85"
            aria-label="Go to Dashboard"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-surface-active-border/60 bg-surface-active text-emerald-money">
              <Spade className="h-4 w-4 fill-current" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-text-primary">
                ChipStack
              </div>
              <div className="text-[10px] text-text-secondary">Card Night Ledger</div>
            </div>
          </button>

          <nav aria-label="Primary Navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'border border-surface-active-border/50 bg-surface-active text-emerald-money'
                      : 'border border-transparent text-text-secondary hover:bg-surface hover:text-text-primary'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-surface-border pt-3">
          {onOpenWallet && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="flex w-full items-center justify-between rounded-lg border border-surface-active-border/50 bg-surface-active px-2.5 py-2 text-xs font-semibold text-emerald-money transition-colors hover:bg-emerald-primary hover:text-white"
            >
              <span className="flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5" />
                <span>{walletBalance !== null ? `₹${walletBalance.toFixed(2)}` : 'Sign In / Wallet'}</span>
              </span>
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
          <div className="px-2 text-[10px] text-text-muted">
            © 2026 ChipStack
          </div>
        </div>
      </aside>

      {/* Mobile Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-surface-border bg-canvas/95 backdrop-blur-md md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
            aria-label="Go to Dashboard"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-surface-active-border/60 bg-surface-active text-emerald-money">
              <Spade className="h-4 w-4 fill-current" />
            </div>
            <span className="text-base font-bold text-text-primary">ChipStack</span>
          </button>
          {onOpenWallet && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="inline-flex items-center gap-1.5 rounded-full border border-surface-active-border/40 bg-surface-active px-2.5 py-1 text-[11px] font-semibold text-emerald-money"
            >
              <Wallet className="h-3 w-3" />
              <span className="font-money">
                {walletBalance !== null ? `₹${walletBalance.toFixed(2)}` : 'Wallet'}
              </span>
            </button>
          )}
        </div>

        <nav
          aria-label="Mobile Navigation"
          className="grid grid-cols-4 gap-1 border-t border-surface-border px-2 py-1.5"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-active text-emerald-money'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>
    </>
  );
}

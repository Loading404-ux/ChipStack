import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';

export interface SuggestionItem {
  id: string;
  author: string;
  category: 'New Game' | 'Rule / Payout' | 'UI / UX' | 'Bug Report';
  gameScope: string;
  title: string;
  details: string;
  createdAt: string;
}

const CATEGORIES: SuggestionItem['category'][] = [
  'New Game',
  'Rule / Payout',
  'UI / UX',
  'Bug Report',
];

const GAME_SCOPES = [
  'General',
  'Teen Patti',
  "Texas Hold'em Poker",
  'Blackjack',
  'Bluff',
];

export function SuggestionFormView() {
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState<SuggestionItem['category']>('New Game');
  const [gameScope, setGameScope] = useState('General');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submittedBanner, setSubmittedBanner] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDetails = details.trim();
    const trimmedAuthor = author.trim();

    if (trimmedTitle.length < 3) {
      setError('Please enter a short title (at least 3 characters).');
      return;
    }

    if (trimmedDetails.length < 10) {
      setError('Please describe your suggestion (at least 10 characters).');
      return;
    }

    const item: SuggestionItem = {
      id: `sug-${Date.now()}`,
      author: trimmedAuthor || 'Anonymous Player',
      category,
      gameScope,
      title: trimmedTitle,
      details: trimmedDetails,
      createdAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setSuggestions((prev) => [item, ...prev]);
    setTitle('');
    setDetails('');
    setError(null);
    setSubmittedBanner(true);
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">
            Suggestion Form
          </h1>
          <p className="text-xs text-text-secondary">
            Propose new card games, house rule tweaks, or table UI improvements
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-turn/40 bg-amber-turn/10 px-2.5 py-1 text-[10px] font-semibold text-amber-turn">
          <Database className="h-3 w-3" />
          <span>Local Preview • No Database Connected</span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Form Card */}
        <form
          noValidate
          onSubmit={handleSubmit}
          className="bento-card space-y-4 p-4 sm:p-5 lg:col-span-7"
        >
          <div className="flex items-center gap-2 border-b border-surface-border pb-3">
            <div className="rounded-lg bg-[#1A241E] p-1.5 text-emerald-money">
              <MessageSquarePlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-xs font-semibold text-text-primary">Submit Feedback</h2>
              <p className="text-[11px] text-text-secondary">
                Stored in local session memory only (no backend/database yet)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-text-secondary">
                Your Name (optional)
              </span>
              <input
                type="text"
                value={author}
                onChange={(e) => {
                  setAuthor(e.target.value);
                  setSubmittedBanner(false);
                }}
                placeholder="e.g. Subho"
                className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-text-secondary">Related Game</span>
              <select
                value={gameScope}
                onChange={(e) => setGameScope(e.target.value)}
                className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary outline-none focus:border-surface-active-border"
              >
                {GAME_SCOPES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-text-secondary">Category</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    category === cat
                      ? 'border-surface-active-border bg-surface-active text-emerald-money'
                      : 'border-surface-border bg-canvas text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-text-secondary">Suggestion Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
                setSubmittedBanner(false);
              }}
              placeholder="e.g. Add Omaha Hi-Lo or Muflis variant"
              className="w-full rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-text-secondary">Details</span>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => {
                setDetails(e.target.value);
                setError(null);
                setSubmittedBanner(false);
              }}
              placeholder="Describe the rule, payout, or UI improvement you'd like to see..."
              className="w-full resize-y rounded-lg border border-surface-border bg-canvas px-3 py-2 text-xs text-text-primary placeholder-text-muted outline-none focus:border-surface-active-border"
            />
          </label>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-crimson-danger/40 bg-crimson-danger/10 px-3 py-2 text-[11px] font-medium text-crimson-danger">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {submittedBanner && (
            <div className="flex items-center gap-2 rounded-lg border border-surface-active-border/50 bg-surface-active px-3 py-2 text-[11px] font-medium text-emerald-money">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Suggestion recorded locally!</span>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-primary px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-hover"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Submit Suggestion</span>
          </button>
        </form>

        {/* Local Suggestions Queue */}
        <section aria-label="Submitted Suggestions" className="space-y-2.5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-text-primary">
              Recent Suggestions ({suggestions.length})
            </h2>
            {suggestions.length > 0 && (
              <button
                type="button"
                onClick={() => setSuggestions([])}
                className="inline-flex items-center gap-1 text-[11px] text-text-secondary hover:text-crimson-danger"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="bento-card p-3.5">
            {suggestions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="mb-2 rounded-lg bg-[#1A241E] p-2.5 text-text-muted">
                  <MessageSquarePlus className="h-5 w-5" />
                </div>
                <div className="text-xs font-semibold text-text-primary">
                  No suggestions yet
                </div>
                <p className="mt-1 max-w-xs text-[11px] text-text-secondary">
                  Fill out the form to preview your suggestions here. Database sync can be wired later.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {suggestions.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-lg border border-surface-border bg-canvas p-3"
                  >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full border border-surface-active-border/50 bg-surface-active px-2 py-0.5 text-[10px] font-semibold text-emerald-money">
                        {s.category}
                      </span>
                      <span className="text-[10px] text-text-secondary">
                        {s.gameScope} • {s.createdAt}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-text-primary">{s.title}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-text-secondary">
                      {s.details}
                    </p>
                    <div className="mt-1.5 text-[10px] text-text-muted">By {s.author}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

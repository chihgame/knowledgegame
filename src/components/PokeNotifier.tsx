import React, { useEffect, useState } from 'react';
import { Bell, Hand, Swords, X, ChevronDown, Users } from 'lucide-react';
import type { MultiplayerPoke, OnlinePlayerInfo } from '../utils/firebaseMultiplayer';

interface PokeNotifierProps {
  connectionState: 'connecting' | 'online' | 'offline';
  onlineCount: number;
  myUid: string;
  onlinePlayers: OnlinePlayerInfo[];
  pokes: MultiplayerPoke[];
  unreadCount: number;
  activeToast: MultiplayerPoke | null;
  statusFlash: string | null;
  isInActiveBattle: boolean;
  onDismissToast: () => void;
  onMarkAllRead: () => void;
  onPokePlayer: (player: { uid: string; displayName: string }) => void;
  onInvitePlayer: (player: { uid: string; displayName: string }) => void;
  onJoinInvite: (poke: MultiplayerPoke) => void;
  onDismissPoke: (pokeId: string) => void;
  onPokeBack: (poke: MultiplayerPoke) => void;
  pokeCooldowns: Record<string, number>;
  canInvite: boolean;
}

const STATUS_LABEL: Record<OnlinePlayerInfo['status'], string> = {
  LOBBY: '大廳',
  MATCHING: '配對中',
  IN_MATCH: '對戰中',
};

export const PokeNotifier: React.FC<PokeNotifierProps> = ({
  connectionState,
  onlineCount,
  myUid,
  onlinePlayers,
  pokes,
  unreadCount,
  activeToast,
  statusFlash,
  isInActiveBattle,
  onDismissToast,
  onMarkAllRead,
  onPokePlayer,
  onInvitePlayer,
  onJoinInvite,
  onDismissPoke,
  onPokeBack,
  pokeCooldowns,
  canInvite,
}) => {
  const [expanded, setExpanded] = useState(false);

  // Auto-collapse expanded popover if entering active quiz battle
  useEffect(() => {
    if (isInActiveBattle && expanded) {
      setExpanded(false);
    }
  }, [isInActiveBattle, expanded]);

  // Auto-dismiss incoming toast quickly so it pops out, shows who poked, and collapses immediately
  useEffect(() => {
    if (!activeToast) return;
    const ms = isInActiveBattle ? 2200 : 3200;
    const t = setTimeout(() => {
      onDismissToast();
    }, ms);
    return () => clearTimeout(t);
  }, [activeToast, isInActiveBattle, onDismissToast]);

  const otherPlayers = onlinePlayers.filter((p) => p.uid !== myUid);

  const dotClass =
    connectionState === 'online'
      ? 'bg-emerald-400'
      : connectionState === 'connecting'
        ? 'bg-amber-400 animate-pulse'
        : 'bg-rose-400';

  const now = Date.now();

  const toggleOpen = () => {
    setExpanded((prev) => {
      const next = !prev;
      if (next && unreadCount > 0) {
        onMarkAllRead();
      }
      return next;
    });
  };

  return (
    <div
      className="pointer-events-none fixed bottom-3 right-3 z-40 flex max-w-[calc(100vw-24px)] flex-col items-end gap-1.5 pb-[env(safe-area-inset-bottom)]"
      aria-live="polite"
    >
      {/* Quick Feedback Flash (e.g., "已戳 小明") */}
      {statusFlash && !expanded && (
        <div className="pointer-events-none rounded-lg border border-amber-400/50 bg-[#0E1629]/95 px-2.5 py-1 text-[11px] font-bold text-amber-200 shadow-lg backdrop-blur">
          {statusFlash}
        </div>
      )}

      {/* Auto-peeking Quick Toast when someone pokes/invites */}
      {activeToast && !expanded && (
        <div
          className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-2.5 py-1.5 shadow-2xl backdrop-blur transition-all ${
            activeToast.kind === 'INVITE'
              ? 'border-amber-400/70 bg-[#18223A]/95 text-amber-100'
              : 'border-sky-400/70 bg-[#142038]/95 text-sky-100'
          } ${isInActiveBattle ? 'max-w-[200px]' : 'max-w-[255px]'}`}
        >
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
              activeToast.kind === 'INVITE'
                ? 'bg-amber-400/20 text-amber-300'
                : 'bg-sky-400/20 text-sky-300'
            }`}
          >
            {activeToast.kind === 'INVITE' ? (
              <Swords className="h-3.5 w-3.5" />
            ) : (
              <Hand className="h-3.5 w-3.5" />
            )}
          </span>

          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[11px] font-black text-white">
              {activeToast.fromName}
            </div>
            <div className="truncate text-[10px] font-semibold text-slate-300">
              {activeToast.kind === 'INVITE'
                ? `邀你對戰 · $${activeToast.stake}`
                : '戳了你一下！'}
            </div>
          </div>

          {!isInActiveBattle && (
            activeToast.kind === 'INVITE' ? (
              <button
                type="button"
                onClick={() => {
                  onJoinInvite(activeToast);
                  onDismissToast();
                }}
                className="shrink-0 rounded-md bg-amber-400 px-2 py-1 text-[10px] font-black text-slate-950 hover:bg-amber-300"
              >
                加入
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onPokeBack(activeToast);
                  onDismissToast();
                }}
                className="shrink-0 rounded-md bg-sky-400 px-2 py-1 text-[10px] font-black text-slate-950 hover:bg-sky-300"
              >
                回戳
              </button>
            )
          )}

          <button
            type="button"
            onClick={onDismissToast}
            aria-label="收合通知"
            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Expanded Compact Panel (only when user taps the pill) */}
      {expanded && (
        <div className="pointer-events-auto w-[262px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-slate-700/90 bg-[#0E1629]/95 shadow-2xl backdrop-blur sm:w-[288px]">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-white">
              <span className={`h-2 w-2 rounded-full ${dotClass}`} />
              <span>線上互動</span>
              <span className="font-mono-num text-[11px] font-bold text-slate-400">
                ({onlineCount} 人)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="收合面板"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[46vh] space-y-2.5 overflow-y-auto p-2.5">
            {/* Incoming pokes & invites */}
            <div>
              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <Bell className="h-3 w-3 text-amber-400" />
                <span>戳戳與邀請通知</span>
              </div>
              {pokes.length === 0 ? (
                <div className="rounded-lg border border-slate-800/80 bg-[#131D35] px-2.5 py-2 text-center text-[11px] text-slate-400">
                  暫無新通知
                </div>
              ) : (
                <div className="space-y-1.5">
                  {pokes.slice(0, 6).map((poke) => (
                    <div
                      key={poke.id}
                      className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${
                        poke.kind === 'INVITE'
                          ? 'border-amber-400/40 bg-amber-500/10'
                          : 'border-slate-700/70 bg-[#131D35]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-black text-white">
                          {poke.fromName}
                        </div>
                        <div className="truncate text-[10px] text-slate-300">
                          {poke.kind === 'INVITE'
                            ? `邀請對戰 · $${poke.stake}（房號 ${poke.roomCode}）`
                            : '戳了你一下，快來對戰！'}
                        </div>
                      </div>
                      {poke.kind === 'INVITE' ? (
                        <button
                          type="button"
                          onClick={() => {
                            onJoinInvite(poke);
                            setExpanded(false);
                          }}
                          className="shrink-0 rounded-md bg-amber-400 px-2 py-1 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                        >
                          加入
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPokeBack(poke)}
                          className="shrink-0 rounded-md border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25"
                        >
                          回戳
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDismissPoke(poke.id)}
                        aria-label="關閉此通知"
                        className="shrink-0 text-slate-500 hover:text-slate-200"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Online Players quick poke / invite */}
            <div>
              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <Users className="h-3 w-3 text-emerald-400" />
                <span>目前在線玩家</span>
              </div>
              {otherPlayers.length === 0 ? (
                <div className="rounded-lg border border-slate-800/80 bg-[#131D35] px-2.5 py-2 text-center text-[11px] text-slate-400">
                  目前只有你在線上
                </div>
              ) : (
                <div className="space-y-1.5">
                  {otherPlayers.slice(0, 8).map((player) => {
                    const cooldownUntil = pokeCooldowns[player.uid] ?? 0;
                    const onCooldown = cooldownUntil > now;
                    return (
                      <div
                        key={player.uid}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#131D35] px-2 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-bold text-white">
                            {player.displayName}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {STATUS_LABEL[player.status]}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={onCooldown}
                            onClick={() => onPokePlayer(player)}
                            className="rounded-md border border-sky-400/40 bg-sky-500/15 px-1.5 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                          >
                            戳
                          </button>
                          {canInvite && player.status !== 'IN_MATCH' && (
                            <button
                              type="button"
                              onClick={() => {
                                onInvitePlayer(player);
                                setExpanded(false);
                              }}
                              className="rounded-md bg-amber-400 px-1.5 py-1 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                            >
                              邀戰
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Always-Compact Corner Trigger Pill */}
      <button
        type="button"
        onClick={toggleOpen}
        aria-label="開啟線上人數與戳戳通知"
        className={`pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold shadow-lg backdrop-blur transition-colors ${
          unreadCount > 0 || activeToast
            ? 'border-amber-400/80 bg-[#1B2542]/95 text-amber-200'
            : 'border-slate-700/80 bg-[#0E1629]/90 text-slate-200 hover:border-slate-500'
        }`}
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
        <span className="font-mono-num whitespace-nowrap">{onlineCount} 在線</span>
        {unreadCount > 0 ? (
          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[10px] font-black text-slate-950">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : (
          <Hand className="h-3 w-3 text-slate-400" />
        )}
      </button>
    </div>
  );
};

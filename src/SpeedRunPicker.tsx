import {useEffect, useRef, useState} from 'react';
import {speedRunPath, sprintTime} from './speedRun';
import {
  MAX_ROOM_PLAYERS,
  MIN_RACE_PLAYERS,
  buildLiveRoomShareUrl,
  type ConnectionStatus,
  type OvershootMode,
  type RoomPlayer,
} from './multiplayer';

export type SpeedRunPickerProps = {
  open: boolean;
  bestSprint: number | null;
  mode: 'solo' | 'multi';
  onModeChange: (mode: 'solo' | 'multi') => void;
  driverName: string;
  onDriverNameChange: (name: string) => void;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  players: RoomPlayer[];
  overshootMode: OvershootMode;
  onStartSolo: () => void;
  onRetryLiveRoom: () => void;
  onLeaveLiveRoom: () => void;
  onChangeOvershootMode: (mode: OvershootMode) => void;
  onStartMultiRace: () => void;
  onCancel: () => void;
};

export function SpeedRunPicker({
  open,
  bestSprint,
  mode,
  onModeChange,
  driverName,
  onDriverNameChange,
  connectionStatus,
  connectionError,
  players,
  overshootMode,
  onStartSolo,
  onRetryLiveRoom,
  onLeaveLiveRoom,
  onChangeOvershootMode,
  onStartMultiRace,
  onCancel,
}: SpeedRunPickerProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    heading.current?.focus({preventScroll: true});
    heading.current?.scrollIntoView({block: 'nearest'});
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const someoneRacing = players.some(p => !p.isSelf && p.activity === 'racing');
  const readyCount = players.length;
  const canStart = connectionStatus === 'connected' && readyCount >= MIN_RACE_PLAYERS && !someoneRacing;

  const copyInvite = async () => {
    const url = buildLiveRoomShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt('Copy this live room link:', url);
    }
  };

  return (
    <section
      hidden={!open}
      id="tram-speed-picker"
      className="tram-ranked-picker"
      aria-labelledby="tram-speed-title"
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <h2 id="tram-speed-title" tabIndex={-1} ref={heading}>
        Three-stop speed run
      </h2>
      <p className="tram-ranked-kicker">{speedRunPath}</p>

      <div className="tram-speed-tabs" role="tablist" aria-label="Speed run mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'solo'}
          className="tram-speed-tab"
          onClick={() => onModeChange('solo')}
        >
          Solo sprint
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'multi'}
          className="tram-speed-tab"
          onClick={() => onModeChange('multi')}
        >
          Live room (2–4)
        </button>
      </div>

      {mode === 'solo' ? (
        <div className="tram-speed-panel">
          <p>
            Race the clock across three stops with no signals or cyclists.
            {bestSprint != null ? ` Personal best: ${sprintTime(bestSprint)}.` : ' Your best time is saved in this browser.'}
          </p>
          <div className="tram-ranked-actions">
            <button className="tram-main" type="button" onClick={onStartSolo}>
              Play unranked
            </button>
          </div>
          <button className="tram-ranked-cancel" type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="tram-speed-panel tram-mp-lobby">
          <div className="tram-mp-room-bar">
            <div>
              <small>SHARED LOBBY</small>
              <strong className="tram-mp-code tram-mp-live-title">LIVE ROOM</strong>
            </div>
            <div className="tram-mp-room-actions">
              <button type="button" className="tram-quiet" onClick={copyInvite}>
                {copied ? 'Link copied!' : 'Copy link'}
              </button>
            </div>
          </div>

          <div className="tram-mp-status-line">
            <span
              className={`tram-mp-live-dot${connectionStatus === 'connected' ? '' : ' tram-mp-dot-idle'}`}
              aria-hidden="true"
            />
            <span>
              {connectionStatus === 'connecting'
                ? 'Joining live room…'
                : connectionStatus === 'error'
                  ? 'Not connected'
                  : `${readyCount} / ${MAX_ROOM_PLAYERS} drivers in live room`}
            </span>
          </div>

          {connectionError && (
            <div className="tram-mp-error-row" role="alert">
              <p className="tram-mp-error">{connectionError}</p>
              <button className="tram-quiet" type="button" onClick={onRetryLiveRoom}>
                Try again
              </button>
            </div>
          )}

          <div>
            <label htmlFor="tram-driver-name">
              Driver name <span>Shown above your tram</span>
            </label>
            <input
              id="tram-driver-name"
              type="text"
              maxLength={18}
              placeholder="e.g. Centraal Ace"
              value={driverName}
              onChange={e => onDriverNameChange(e.target.value)}
              autoComplete="nickname"
            />
          </div>

          {players.length > 0 && (
            <ul className="tram-mp-roster" aria-label="Drivers in live room">
              {players.map(player => (
                <li key={player.id} className={player.isSelf ? 'tram-mp-self' : undefined}>
                  <span className="tram-mp-swatch" style={{backgroundColor: player.color}} aria-hidden="true" />
                  <span className="tram-mp-name">
                    <strong>{player.name}</strong>
                    {player.isSelf && <small>You</small>}
                  </span>
                  <span className={`tram-mp-pill ${player.activity === 'racing' ? 'tram-mp-host' : 'tram-mp-ready'}`}>
                    {player.activity === 'racing' ? 'Racing' : 'In lobby'}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="tram-mp-rule-box">
            <span className="tram-mp-rule-label">Overshoot rule</span>
            <div className="tram-mp-rule-toggle" role="group" aria-label="Overshoot rule">
              <button
                type="button"
                aria-pressed={overshootMode === 'penalty'}
                onClick={() => onChangeOvershootMode('penalty')}
                disabled={connectionStatus !== 'connected'}
              >
                Rollback penalty
              </button>
              <button
                type="button"
                aria-pressed={overshootMode === 'dnf'}
                onClick={() => onChangeOvershootMode('dnf')}
                disabled={connectionStatus !== 'connected'}
              >
                Strict DNF
              </button>
            </div>
          </div>

          <div className="tram-ranked-actions">
            <button
              className="tram-main"
              type="button"
              onClick={onStartMultiRace}
              disabled={!canStart}
            >
              {someoneRacing
                ? 'Race in progress…'
                : readyCount < MIN_RACE_PLAYERS
                  ? `Waiting for ${MIN_RACE_PLAYERS}+ drivers…`
                  : 'Start race (3–2–1)'}
            </button>
            <button className="tram-quiet" type="button" onClick={onLeaveLiveRoom}>
              Leave
            </button>
          </div>

          <p className="tram-mp-hint">
            {someoneRacing
              ? 'A race is currently in progress. You can start the next race once drivers finish.'
              : readyCount < MIN_RACE_PLAYERS
                ? 'Waiting for at least one more driver to join. Once 2+ drivers are here, anyone can start.'
                : `${readyCount} drivers ready — anyone in the live room can start the synced 3–2–1 race.`}
          </p>
        </div>
      )}
    </section>
  );
}

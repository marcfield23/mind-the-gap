import {useEffect, useRef} from 'react';
import {speedRunPath, sprintTime} from './speedRun';
import {
  MAX_ROOM_PLAYERS,
  MIN_RACE_PLAYERS,
  TRAM_COLOR_OPTIONS,
  isPlayerActivelyRacing,
  type ConnectionStatus,
  type RoomPlayer,
} from './multiplayer';

export type PickerView = 'speedrun' | 'multiplayer';

export type SpeedRunPickerProps = {
  open: boolean;
  view: PickerView;
  bestSprint: number | null;
  driverName: string;
  onDriverNameChange: (name: string) => void;
  tramColor: string;
  onTramColorChange: (color: string) => void;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  players: RoomPlayer[];
  raceRemainingSec: number;
  lobbyCountdownSec: number;
  onStartSolo: () => void;
  onCancelSolo: () => void;
  onRetryLiveRoom: () => void;
  onJoinRace: () => void;
  onLeaveRace: () => void;
  onStartRaceVote: () => void;
  onLeaveLiveRoom: () => void;
};

const formatClock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function SpeedRunPicker({
  open,
  view,
  bestSprint,
  driverName,
  onDriverNameChange,
  tramColor,
  onTramColorChange,
  connectionStatus,
  connectionError,
  players,
  raceRemainingSec,
  lobbyCountdownSec,
  onStartSolo,
  onCancelSolo,
  onRetryLiveRoom,
  onJoinRace,
  onLeaveRace,
  onStartRaceVote,
  onLeaveLiveRoom,
}: SpeedRunPickerProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!open) return;
    heading.current?.focus({preventScroll: true});
    heading.current?.scrollIntoView({block: 'nearest'});
  }, [open, view]);

  if (view === 'speedrun') {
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
            onCancelSolo();
          }
        }}
      >
        <h2 id="tram-speed-title" tabIndex={-1} ref={heading}>
          Three-stop speed run
        </h2>
        <p className="tram-ranked-kicker">{speedRunPath}</p>
        <p>
          {bestSprint != null
            ? `Personal best: ${sprintTime(bestSprint)}. Saved in this browser.`
            : 'Your best time is saved in this browser.'}
        </p>
        <div className="tram-ranked-actions">
          <button className="tram-main" type="button" onClick={onStartSolo}>
            Play unranked
          </button>
        </div>
        <button className="tram-ranked-cancel" type="button" onClick={onCancelSolo}>
          Cancel
        </button>
      </section>
    );
  }

  const self = players.find(p => p.isSelf);
  const selfJoined = self?.activity === 'joined';
  const selfReady = Boolean(selfJoined && self?.readyToStart);
  const raceInProgress = raceRemainingSec > 0 || players.some(p => isPlayerActivelyRacing(p));
  const joinedPlayers = players.filter(p => p.activity === 'joined');
  const joinedCount = joinedPlayers.length;
  const readyCount = joinedPlayers.filter(p => p.readyToStart).length;
  const countdownActive = !raceInProgress && joinedCount >= MIN_RACE_PLAYERS && lobbyCountdownSec > 0;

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
          onLeaveLiveRoom();
        }
      }}
    >
      <h2 id="tram-speed-title" tabIndex={-1} ref={heading}>
        Multiplayer
      </h2>
      <p className="tram-ranked-kicker">{speedRunPath}</p>

      <div className="tram-speed-panel tram-mp-lobby">
        <div className="tram-mp-status-line">
          <span
            className={`tram-mp-live-dot${connectionStatus === 'connected' ? '' : ' tram-mp-dot-idle'}`}
            aria-hidden="true"
          />
          <span>
            {connectionStatus === 'connecting'
              ? 'Joining multiplayer…'
              : connectionStatus === 'error'
                ? 'Not connected'
                : `${players.length} / ${MAX_ROOM_PLAYERS} in room · ${joinedCount} in race`}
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

        <div className="tram-mp-color-row">
          <span className="tram-mp-color-label">
            Tram color <span>{TRAM_COLOR_OPTIONS.find(c => c.value.toLowerCase() === tramColor.toLowerCase())?.name ?? 'Custom'}</span>
          </span>
          <div className="tram-mp-swatches" role="radiogroup" aria-label="Tram color">
            {TRAM_COLOR_OPTIONS.map(option => {
              const selected = option.value.toLowerCase() === tramColor.toLowerCase();
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={option.name}
                  title={option.name}
                  className={`tram-mp-color-btn${selected ? ' tram-mp-color-selected' : ''}`}
                  style={{backgroundColor: option.value}}
                  onClick={() => onTramColorChange(option.value)}
                >
                  {selected && <span aria-hidden="true">✓</span>}
                </button>
              );
            })}
          </div>
        </div>

        {players.length > 0 && (
          <ul className="tram-mp-roster" aria-label="Drivers in multiplayer">
            {players.map(player => {
              const racing = isPlayerActivelyRacing(player);
              const joined = player.activity === 'joined';
              const ready = joined && player.readyToStart;
              const pillLabel = racing
                ? 'Racing'
                : ready
                  ? 'Ready ✓'
                  : joined
                    ? 'In race'
                    : 'In room';
              const pillClass = racing
                ? 'tram-mp-host'
                : ready
                  ? 'tram-mp-ready'
                  : joined
                    ? 'tram-mp-joined'
                    : '';
              return (
                <li key={player.id} className={player.isSelf ? 'tram-mp-self' : undefined}>
                  <span className="tram-mp-swatch" style={{backgroundColor: player.color}} aria-hidden="true" />
                  <span className="tram-mp-name">
                    <strong>{player.name}</strong>
                    {player.isSelf && <small>You</small>}
                  </span>
                  <span className={`tram-mp-pill ${pillClass}`}>{pillLabel}</span>
                </li>
              );
            })}
          </ul>
        )}

        {countdownActive && (
          <div className="tram-mp-countdown-banner" role="status" aria-live="polite">
            <div>
              <small>RACE COUNTDOWN</small>
              <strong>Starting in {lobbyCountdownSec}s</strong>
            </div>
            <span>
              {readyCount} / {joinedCount} ready
            </span>
          </div>
        )}

        {raceInProgress && (
          <div className="tram-mp-countdown-banner tram-mp-race-busy" role="status">
            <div>
              <small>RACE IN PROGRESS</small>
              <strong>Closes in {formatClock(raceRemainingSec || 180)}</strong>
            </div>
            <span>3:00 max</span>
          </div>
        )}

        <div className="tram-ranked-actions">
          {!selfJoined ? (
            <button
              className="tram-main"
              type="button"
              onClick={onJoinRace}
              disabled={connectionStatus !== 'connected' || raceInProgress}
            >
              {raceInProgress ? 'Race in progress…' : 'Join race'}
            </button>
          ) : (
            <>
              <button
                className="tram-main"
                type="button"
                onClick={onStartRaceVote}
                disabled={connectionStatus !== 'connected' || raceInProgress || joinedCount < MIN_RACE_PLAYERS || selfReady}
              >
                {joinedCount < MIN_RACE_PLAYERS
                  ? `Waiting for ${MIN_RACE_PLAYERS}+ drivers…`
                  : selfReady
                    ? `Ready ✓ (${readyCount}/${joinedCount})`
                    : 'Start race'}
              </button>
              <button className="tram-quiet" type="button" onClick={onLeaveRace}>
                Leave race
              </button>
            </>
          )}
          <button className="tram-quiet" type="button" onClick={onLeaveLiveRoom}>
            Leave room
          </button>
        </div>

        <p className="tram-mp-hint">
          {raceInProgress
            ? 'Next race opens once all drivers finish or when the 3-minute timer closes.'
            : !selfJoined
              ? 'Join the race to line up. Once 2+ drivers join, a 10-second countdown begins.'
              : joinedCount < MIN_RACE_PLAYERS
                ? 'You are in the race. Waiting for at least one more driver to join.'
                : 'Click Start race to launch early — if all joined drivers click it, the race starts immediately.'}
        </p>
      </div>
    </section>
  );
}

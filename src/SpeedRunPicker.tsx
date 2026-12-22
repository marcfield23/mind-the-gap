import {useEffect, useRef} from 'react';
import {speedRunPath} from './speedRun';
import {
  MAX_ROOM_PLAYERS,
  MIN_RACE_PLAYERS,
  OVERSHOOT_PENALTY_SECONDS,
  isPlayerActivelyRacing,
  type ConnectionStatus,
  type RoomPlayer,
} from './multiplayer';

export type SpeedRunPickerProps = {
  open: boolean;
  driverName: string;
  onDriverNameChange: (name: string) => void;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  players: RoomPlayer[];
  raceRemainingSec: number;
  lobbyCountdownSec: number;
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
  driverName,
  onDriverNameChange,
  connectionStatus,
  connectionError,
  players,
  raceRemainingSec,
  lobbyCountdownSec,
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
  }, [open]);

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
        Live room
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
              ? 'Joining live room…'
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

        {players.length > 0 && (
          <ul className="tram-mp-roster" aria-label="Drivers in live room">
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

        <p className="tram-mp-rules-line">
          Overshoot: +{OVERSHOOT_PENALTY_SECONDS} s penalty · Race closes after 3:00
        </p>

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

import { useState } from "react";
import type { Connection, NetworkSandbox } from "../network/client";
import {
  codePattern,
  colors,
  difficulties,
  type Lobby,
} from "../network/lobby";

export function PrivateLobby({
  network,
  connection,
  lobby,
}: {
  network: NetworkSandbox;
  connection: Connection;
  lobby: Lobby | null;
}) {
  const [code, setCode] = useState("");
  const [copy, setCopy] = useState("");
  const connected = connection.phase === "connected";
  const joining = connection.phase === "connecting";
  const own = lobby?.roster.find(({ id }) => id === connection.id);
  const settingsLocked =
    lobby?.phase === "LOADING" || lobby?.phase === "PLAYING";
  const hosting = lobby?.host === connection.id;
  return (
    <section className="private-lobby" aria-label="Private room">
      <p role="status" aria-label="Network status">
        {connection.message}
      </p>
      {!connected && (
        <>
          <button
            type="button"
            disabled={joining}
            onClick={() => void network.connect("create")}
          >
            Create Room
          </button>
          {network.canResume && (
            <button
              type="button"
              disabled={joining}
              onClick={() => void network.connect("resume")}
            >
              Reconnect
            </button>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (codePattern.test(code)) void network.connect("join", code);
            }}
          >
            <label htmlFor="room-code-input">Room code</label>
            <input
              id="room-code-input"
              value={code}
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={6}
              onChange={(event) =>
                setCode(event.target.value.toUpperCase().replace(/\s/g, ""))
              }
            />
            <button type="submit" disabled={joining || !codePattern.test(code)}>
              Join Room
            </button>
          </form>
          <a href="?local">Local sandbox</a>
        </>
      )}
      {connected && lobby && (
        <>
          <div className="code-strip">
            <strong aria-label="Invite code">{lobby.code}</strong>
            <button
              type="button"
              onClick={() =>
                void (async () => {
                  try {
                    await navigator.clipboard.writeText(lobby.code);
                    setCopy("Copied");
                  } catch {
                    setCopy("Select the code to copy it");
                  }
                })()
              }
            >
              Copy room code
            </button>
          </div>
          {copy && <span role="status">{copy}</span>}
          <ul aria-label="Players" className="private-roster">
            {lobby.roster.map((member) => (
              <li key={member.id}>
                <i
                  className={`lobby-chip color-${member.color}`}
                  aria-hidden="true"
                />
                {colors[member.color]}
                {member.id === connection.id ? " (you)" : ""}
                {member.id === lobby.host ? " · Host" : ""}
                {" · "}
                {!member.connected
                  ? "Reconnecting"
                  : member.ready
                    ? "Ready"
                    : "Waiting"}
              </li>
            ))}
          </ul>
          <div className="lobby-settings">
            <label>
              Mode
              <select
                aria-label="Mode"
                value={lobby.mode}
                disabled={!hosting || settingsLocked}
                onChange={(event) =>
                  network.lobbyAction({
                    type: "mode",
                    value: event.target.value as Lobby["mode"],
                  })
                }
              >
                <option value="cooperative">Co-op</option>
                <option value="sparring">Versus</option>
              </select>
            </label>
            <label>
              Difficulty
              <select
                aria-label="Difficulty"
                value={lobby.difficulty}
                disabled={!hosting || settingsLocked}
                onChange={(event) =>
                  network.lobbyAction({
                    type: "difficulty",
                    value: event.target.value as Lobby["difficulty"],
                  })
                }
              >
                {difficulties.map((value) => (
                  <option key={value} value={value}>
                    {value[0].toUpperCase() + value.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            {!settingsLocked && own && (
              <label>
                Color
                <select
                  aria-label="Color"
                  value={own.color}
                  onChange={(event) =>
                    network.lobbyAction({
                      type: "color",
                      value: Number(event.target.value),
                    })
                  }
                >
                  {colors.map((label, id) => (
                    <option
                      key={label}
                      value={id}
                      disabled={lobby.roster.some(
                        (member) => member.id !== own.id && member.color === id,
                      )}
                    >
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <p aria-label="Room phase">
            {lobby.phase === "PLAYING"
              ? "Playing"
              : lobby.phase === "LOADING"
                ? "Loading The Box…"
                : lobby.phase === "READY_COUNTDOWN"
                  ? `Starting in ${lobby.remaining}s`
                  : "Waiting for everyone to ready up"}
          </p>
          {lobby.phase !== "PLAYING" && (
            <button
              type="button"
              onClick={() =>
                network.lobbyAction({ type: "ready", value: !own?.ready })
              }
            >
              {own?.ready ? "Unready" : "Ready"}
            </button>
          )}
          <button type="button" onClick={() => network.leavePrivate()}>
            Leave room
          </button>
        </>
      )}
    </section>
  );
}

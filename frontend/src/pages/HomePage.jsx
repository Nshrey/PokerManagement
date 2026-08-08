import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function HomePage() {
  const navigate = useNavigate();

  const [sessions, setSessions] = useState([]);
  const [sessionName, setSessionName] = useState("");
  const [gameType, setGameType] = useState("POKER");
  const [bankChips, setBankChips] = useState(10000);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadSessions = async () => {
    try {
      setError("");

      const response = await fetch(`${API_URL}/sessions`);

      if (!response.ok) {
        throw new Error("Could not load sessions");
      }

      const data = await response.json();
      setSessions(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const createGame = async (event) => {
    event.preventDefault();

    setError("");

    if (!sessionName.trim()) {
      setError("Enter a session name.");
      return;
    }

    if (Number(bankChips) <= 0) {
      setError("Bank chips must be greater than 0.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/sessions`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          name: sessionName.trim(),
          game_type: gameType,
          total_bank_chips: Number(bankChips),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Could not create game",
        );
      }

      setSessionName("");
      setBankChips(10000);

      await loadSessions();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">
      <header className="header">
        <div>
          <span className="suit">♠</span>
          <h1>Chip Manager</h1>
        </div>

        <p>Friendly game chip accounting</p>
      </header>

      <main className="container">
        <section className="card">
          <h2>Start New Game</h2>

          <form onSubmit={createGame}>
            <label>Game</label>

            <div className="game-selector">
              <button
                type="button"
                className={gameType === "POKER" ? "selected" : ""}
                onClick={() => setGameType("POKER")}
              >
                ♠ Poker
              </button>

              <button
                type="button"
                className={gameType === "TEEN_PATTI" ? "selected" : ""}
                onClick={() => setGameType("TEEN_PATTI")}
              >
                ♦ Teen Patti
              </button>
            </div>

            <label>Session Name</label>

            <input
              type="text"
              placeholder="Friday Night Poker"
              value={sessionName}
              onChange={(event) => setSessionName(event.target.value)}
            />

            <label>Physical Bank Chips</label>

            <input
              type="number"
              min="1"
              value={bankChips}
              onChange={(event) => setBankChips(event.target.value)}
            />

            {error && <div className="error">{error}</div>}

            <button type="submit" className="create-button" disabled={loading}>
              {loading ? "Creating..." : "Create Game"}
            </button>
          </form>
        </section>

        <section className="sessions">
          <h2>Game Sessions</h2>

          {sessions.length === 0 ? (
            <div className="empty">No games yet. Create your first one.</div>
          ) : (
            sessions.map((session) => (
              <div className="session-card" key={session.id}>
                <div>
                  <h3>{session.name}</h3>

                  <span>{session.game_type.replace("_", " ")}</span>
                </div>

                <div className="session-right">
                  <span className={`status ${session.status.toLowerCase()}`}>
                    {session.status}
                  </span>

                  <button
                    type="button"
                    onClick={() => navigate(`/session/${session.id}`)}
                  >
                    Open Table
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}

export default HomePage;

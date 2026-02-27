import { useState, useRef, useEffect } from "react";
import { agent as agentApi } from "../api";

/**
 * OpenClaw Agent Chat — reserved for tasks that NEED AI reasoning.
 *
 * USE THE AGENT FOR:
 *   - Natural language booking ("book Sarah for Saturday, full detail on her Model 3")
 *   - Fuzzy customer lookups ("who was that guy with the white Tesla?")
 *   - Upsell analysis ("what should I suggest for Emily's BMW?")
 *   - Multi-step workflows ("reschedule Marcus and bump the price")
 *   - Business intelligence ("what's my average ticket size this month?")
 *   - Re-engagement strategy ("which customers should I follow up with?")
 *
 * DO NOT USE THE AGENT FOR:
 *   - Viewing dashboard stats (use Dashboard page — free)
 *   - Listing customers/bookings (use those pages — free)
 *   - Simple data entry (use forms on Customers/Bookings pages — free)
 *   - Status updates (click buttons on Bookings page — free)
 *
 * Every message here = 1 Claude API call. The suggested prompts below
 * are specifically chosen for tasks where AI reasoning adds real value.
 */

const SUGGESTED_PROMPTS = [
  { text: "Who should I follow up with this week?", tag: "re-engagement" },
  { text: "Book Sarah Chen for a full detail Saturday 10am", tag: "booking" },
  { text: "What upsells should I suggest for my next ceramic coating client?", tag: "upsell" },
  { text: "Summarize my business performance this week", tag: "intelligence" },
  { text: "Which customers haven't booked in a while?", tag: "re-engagement" },
  { text: "Help me build a promo for a slow day tomorrow", tag: "revenue" },
];

export default function AgentChat({ agentStatus }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [tokenEstimate, setTokenEstimate] = useState(0);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(scrollToBottom, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const sendMessage = async (text) => {
    const msg = text || input.trim();
    if (!msg || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: msg }]);
    setLoading(true);
    setTokenEstimate((prev) => prev + 1);

    try {
      const res = await agentApi.chat(msg);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.response,
          toolCalls: res.tool_calls,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "error",
          content:
            err.message || "Failed to reach agent. Is the backend running?",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleReset = async () => {
    await agentApi.reset();
    setMessages([]);
    setTokenEstimate(0);
  };

  const isAvailable = agentStatus?.agent_available;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 64px)",
      }}
    >
      {/* Header */}
      <div className="page-header" style={{ flexShrink: 0 }}>
        <div>
          <h2 className="page-title" style={{ color: "var(--accent)" }}>
            OpenClaw Agent
          </h2>
          <p className="page-subtitle">
            AI-powered operations — each message uses Claude API
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {tokenEstimate > 0 && (
            <div
              style={{
                fontSize: 10,
                color: "var(--text-dim)",
                letterSpacing: 1,
                padding: "6px 10px",
                border: "1px solid var(--border)",
                background: "var(--bg-secondary)",
              }}
            >
              ~{tokenEstimate} API call{tokenEstimate !== 1 ? "s" : ""} this
              session
            </div>
          )}
          <button className="btn btn-sm" onClick={handleReset}>
            New Session
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div style={{ flex: 1, overflowY: "auto", padding: "0 0 20px 0" }}>
        {messages.length === 0 && (
          <div style={{ padding: "40px 0" }}>
            <div
              style={{ fontSize: 48, textAlign: "center", marginBottom: 16 }}
            >
              🤖
            </div>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 24,
                textAlign: "center",
                fontWeight: 800,
                color: "var(--text-primary)",
                marginBottom: 8,
              }}
            >
              WashAI Agent Ready
            </h3>
            <p
              style={{
                textAlign: "center",
                color: "var(--text-muted)",
                fontSize: 12,
                maxWidth: 520,
                margin: "0 auto 12px",
                lineHeight: 1.7,
              }}
            >
              Use the agent for tasks that need AI reasoning — natural language
              booking, upsell suggestions, fuzzy lookups, business intelligence,
              and multi-step workflows.
            </p>

            {/* Cost awareness banner */}
            <div
              style={{
                maxWidth: 520,
                margin: "0 auto 28px",
                padding: "10px 16px",
                border: "1px solid var(--border)",
                background: "var(--bg-secondary)",
                display: "flex",
                gap: 10,
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: 16 }}>💡</span>
              <p
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  lineHeight: 1.6,
                }}
              >
                For simple tasks (view stats, list bookings, add customers),
                use the sidebar pages instead — they're instant and free.
                Save the agent for things only AI can do.
              </p>
            </div>

            {!isAvailable && (
              <div
                style={{
                  maxWidth: 520,
                  margin: "0 auto 28px",
                  padding: 16,
                  border: "1px solid #FF4D1C44",
                  borderLeft: "3px solid var(--accent)",
                  background: "var(--bg-secondary)",
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    letterSpacing: 2,
                    color: "var(--accent)",
                    textTransform: "uppercase",
                    marginBottom: 6,
                  }}
                >
                  Setup Required
                </div>
                <p
                  style={{
                    fontSize: 11,
                    color: "var(--text-muted)",
                    lineHeight: 1.7,
                  }}
                >
                  Copy{" "}
                  <code style={{ color: "var(--blue)" }}>.env.example</code> to{" "}
                  <code style={{ color: "var(--blue)" }}>.env</code> in the
                  backend directory and add your Anthropic API key.
                </p>
              </div>
            )}

            {/* Suggested Prompts — only AI-worthy tasks */}
            <div
              style={{
                maxWidth: 600,
                margin: "0 auto",
              }}
            >
              <div
                style={{
                  fontSize: 9,
                  letterSpacing: 2,
                  textTransform: "uppercase",
                  color: "var(--text-dim)",
                  textAlign: "center",
                  marginBottom: 12,
                }}
              >
                Tasks that benefit from AI
              </div>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  justifyContent: "center",
                }}
              >
                {SUGGESTED_PROMPTS.map(({ text, tag }) => (
                  <button
                    key={text}
                    className="btn btn-sm"
                    onClick={() => sendMessage(text)}
                    disabled={loading || !isAvailable}
                    style={{ fontSize: 11, textAlign: "left" }}
                  >
                    <span
                      style={{
                        fontSize: 8,
                        color: "var(--accent)",
                        letterSpacing: 1,
                        textTransform: "uppercase",
                        marginRight: 6,
                      }}
                    >
                      {tag}
                    </span>
                    {text}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <MessageBubble key={i} message={msg} />
        ))}

        {loading && (
          <div
            style={{
              padding: "12px 16px",
              display: "flex",
              gap: 12,
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 4,
                background: "var(--accent)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 16,
                flexShrink: 0,
              }}
            >
              🤖
            </div>
            <div style={{ paddingTop: 6 }}>
              <ThinkingDots />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div
        style={{
          flexShrink: 0,
          borderTop: "1px solid var(--border)",
          padding: "16px 0 0",
        }}
      >
        <div style={{ display: "flex", gap: 8 }}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isAvailable
                ? "Ask the agent something only AI can do..."
                : "Configure API key to enable agent..."
            }
            disabled={!isAvailable || loading}
            rows={1}
            style={{
              flex: 1,
              fontFamily: "var(--font-mono)",
              fontSize: 13,
              padding: "12px 16px",
              background: "var(--bg-secondary)",
              border: "1px solid var(--border)",
              color: "var(--text-primary)",
              outline: "none",
              resize: "none",
              minHeight: 44,
              maxHeight: 120,
            }}
          />
          <button
            className="btn btn-primary"
            onClick={() => sendMessage()}
            disabled={!input.trim() || loading || !isAvailable}
            style={{ alignSelf: "flex-end" }}
          >
            Send
          </button>
        </div>
        <div
          style={{
            fontSize: 9,
            color: "var(--text-dim)",
            marginTop: 6,
            letterSpacing: 1,
            textAlign: "center",
          }}
        >
          Each message = 1 Claude API call · Use sidebar pages for free
          operations
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }) {
  const isUser = message.role === "user";
  const isError = message.role === "error";

  return (
    <div
      style={{
        padding: "12px 0",
        display: "flex",
        gap: 12,
        alignItems: "flex-start",
      }}
    >
      <div
        style={{
          width: 32,
          height: 32,
          borderRadius: 4,
          background: isUser
            ? "var(--bg-tertiary)"
            : isError
              ? "#331111"
              : "var(--accent)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 16,
          flexShrink: 0,
          border: `1px solid ${isError ? "#FF3333" : "var(--border)"}`,
        }}
      >
        {isUser ? "👤" : isError ? "⚠" : "🤖"}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 10,
            letterSpacing: 1,
            textTransform: "uppercase",
            color: isError ? "#FF3333" : "var(--text-dim)",
            marginBottom: 4,
          }}
        >
          {isUser ? "You" : isError ? "Error" : "WashAI Agent"}
        </div>
        <div
          style={{
            fontSize: 13,
            lineHeight: 1.7,
            color: isError
              ? "#FF6666"
              : isUser
                ? "var(--text-primary)"
                : "var(--text-secondary)",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {message.content}
        </div>

        {message.toolCalls && message.toolCalls.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div
              style={{
                fontSize: 9,
                letterSpacing: 2,
                textTransform: "uppercase",
                color: "var(--text-dim)",
                marginBottom: 4,
              }}
            >
              Actions Taken
            </div>
            {message.toolCalls.map((tc, j) => (
              <div
                key={j}
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  padding: "3px 0",
                }}
              >
                <span style={{ color: "var(--green)", fontSize: 10 }}>▸</span>
                <span
                  style={{
                    fontSize: 10,
                    color: "var(--blue)",
                    letterSpacing: 0.5,
                  }}
                >
                  {tc.tool}
                </span>
                <span style={{ fontSize: 10, color: "var(--text-dim)" }}>
                  — {tc.result_summary}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ThinkingDots() {
  return (
    <div style={{ display: "flex", gap: 4 }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: "var(--accent)",
            animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
          }}
        />
      ))}
      <style>{`
        @keyframes pulse {
          0%, 80%, 100% { opacity: 0.2; transform: scale(0.8); }
          40% { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
}

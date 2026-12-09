// Read claude.md and bump version number for pages with changes
document.addEventListener("DOMContentLoaded", () => {
  // All chat and order API calls go through the same Apps Script endpoint
  const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbz-wwECc_mSh949babtRt8OAvFbnJJzH5X9JS_PsN-f-IMHeYkQMj54fwXRs6PevK0W/exec";
  const ORDER_URL       = "https://www.svaadhkitchen.in/order.html";

  const widget = document.getElementById("chat-widget");
  widget.innerHTML = `
    <button id="chat-toggle" class="chat-button">💬</button>
    <div class="chat-box" id="chat-box">
      <div class="chat-header">
        <span>Svaadh Kitchen 🧡</span>
        <div style="display:flex;gap:6px;align-items:center;">
          <button id="new-chat-btn" class="new-chat-btn" title="Start New Chat">🔄</button>
          <button id="chat-close-btn" title="Close" style="background:rgba(255,255,255,0.2);border:none;color:#fff;font-size:1.1rem;line-height:1;width:28px;height:28px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;">✕</button>
        </div>
      </div>
      <div class="chat-messages" id="chat-messages"></div>
      <div class="quick-replies" id="quick-replies"></div>
      <div class="chat-input">
        <textarea id="user-input" placeholder="Type your message..."></textarea>
        <button id="send-btn">Send</button>
      </div>
    </div>
  `;

  const toggle      = document.getElementById("chat-toggle");
  const chatBox     = document.getElementById("chat-box");
  const sendBtn     = document.getElementById("send-btn");
  const userInput   = document.getElementById("user-input");
  const messages    = document.getElementById("chat-messages");
  const quickReplies = document.getElementById("quick-replies");
  const newChatBtn  = document.getElementById("new-chat-btn");
  const closeBtn    = document.getElementById("chat-close-btn");

  // Start minimized — user clicks 💬 to open
  chatBox.style.display = "none";

  toggle.addEventListener("click", () => {
    const isHidden = chatBox.style.display === "none" || !chatBox.style.display;
    chatBox.style.display = isHidden ? "flex" : "none";
    if (isHidden) {
      messages.scrollTop = messages.scrollHeight;
      if (window.innerWidth > 480) userInput.focus();
    }
  });

  closeBtn.addEventListener("click", () => {
    chatBox.style.display = "none";
  });

  newChatBtn.addEventListener("click", () => {
    localStorage.removeItem("svaadhChatHistory");
    messages.innerHTML = "";
    setTimeout(() => {
      appendMessage("Hello! 👋 Welcome to Svaadh Kitchen! How can I help you today?", "bot");
      showQuickReplies();
    }, 500);
  });

  function showQuickReplies() {
    const buttons = [
      { text: "🍛 Today's Menu",    message: "What's today's menu?" },
      { text: "⚡ Bulk Meal Plans", message: "Tell me about your weekly, 15-day and monthly bulk meal plans" },
      { text: "⏰ Order Timings",   message: "What are your order timings?" },
      { text: "📍 Delivery Areas",  message: "Which areas do you deliver to?" },
      { text: "📞 Place Order",     isOrder: true }
    ];
    quickReplies.innerHTML = "";
    buttons.forEach(b => {
      const btn = document.createElement("button");
      btn.className = "quick-reply-btn";
      btn.textContent = b.text;
      btn.onclick = () => {
        if (b.isOrder) {
          window.open(ORDER_URL, "_blank");
          appendMessage("Opening order form…", "bot");
        } else {
          userInput.value = b.message;
          sendMessage();
        }
      };
      quickReplies.appendChild(btn);
    });
  }

  // (Old static showFullMenu removed — it was never called and carried stale V1
  // prices. Menu questions go to the bot, which knows today's live menu.)

  // ── HISTORY HELPERS ────────────────────────────────────────
  function saveMessage(text, sender) {
    try {
      const history = JSON.parse(localStorage.getItem("svaadhChatHistory") || "[]");
      history.push({ text, sender, timestamp: new Date().toISOString() });
      if (history.length > 50) history.shift();
      localStorage.setItem("svaadhChatHistory", JSON.stringify(history));
    } catch(e) {}
  }

  function loadChatHistory() {
    try {
      const history = JSON.parse(localStorage.getItem("svaadhChatHistory") || "[]");
      history.forEach(msg => appendMessage(msg.text, msg.sender, false)); // false = don't resave!
    } catch(e) {}
  }

  // Build Gemini-format history from the last N stored messages
  function buildGeminiHistory() {
    try {
      const stored = JSON.parse(localStorage.getItem("svaadhChatHistory") || "[]");
      // Take up to last 20 messages (10 turns), exclude the one we're about to send
      return stored.slice(-21, -1)
        .filter(m => m.sender === "user" || m.sender === "bot")
        .map(m => ({ role: m.sender === "bot" ? "model" : "user", text: m.text }));
    } catch(e) { return []; }
  }

  // ── RENDER ─────────────────────────────────────────────────
  function _escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _formatChatText(rawText) {
    let safe = _escapeHtml(rawText);
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Protect URLs first so digits/emails inside URLs are never re-wrapped
    const linkTokens = [];
    safe = safe.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, function (url) {
      const idx = linkTokens.push(`<a href="${url}" target="_blank" rel="noopener" style="color:#d84315;text-decoration:underline;font-weight:600;">${url}</a>`) - 1;
      return `\u0000L${idx}\u0000`;
    });
    safe = safe.replace(/([\w.-]+@[\w.-]+\.[a-zA-Z]{2,})/g, function (email) {
      const idx = linkTokens.push(`<a href="mailto:${email}" style="color:#d84315;text-decoration:underline;">${email}</a>`) - 1;
      return `\u0000L${idx}\u0000`;
    });
    safe = safe.replace(/(\+?\d[\d\s-]{8,14}\d)/g, function (num) {
      const clean = num.replace(/[\s-]/g, "");
      if (clean.length < 10 || clean.length > 14) return num;
      const idx = linkTokens.push(`<a href="tel:${clean}" style="color:#d84315;text-decoration:underline;">${num}</a>`) - 1;
      return `\u0000L${idx}\u0000`;
    });
    safe = safe.replace(/\r?\n/g, "<br>");
    return safe.replace(/\u0000L(\d+)\u0000/g, function (_, idx) { return linkTokens[Number(idx)]; });
  }

  function appendMessage(text, sender, save = true) {
    const div = document.createElement("div");
    div.classList.add("message", sender);
    div.innerHTML = _formatChatText(text);
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
    if (save && !sender.includes("loading")) saveMessage(text, sender);
  }

  function showLoading() {
    const div = document.createElement("div");
    div.classList.add("message", "bot", "loading");
    div.innerHTML = '<div class="typing-indicator"><span>Svaadh Kitchen is typing</span><div class="typing-dots"><span></span><span></span><span></span></div></div>';
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
    return div;
  }

  // ── SEND MESSAGE ────────────────────────────────────────────
  let isSending = false;
  async function sendMessage() {
    if (isSending) return;
    const text = userInput.value.trim();
    if (!text) return;

    isSending = true;
    sendBtn.disabled = true;
    appendMessage(text, "user");
    userInput.value = "";
    const loadingDiv = showLoading();

    if (typeof gtag === "function") {
      gtag("event", "chat_message", { event_category: "Chatbot", event_label: text, value: 1 });
    }

    try {
      const res = await fetch(APPS_SCRIPT_URL, {
        method: "POST",
        body: JSON.stringify({
          _action: "chat",
          message: text,
          history: buildGeminiHistory()
        })
      });

      const data = await res.json();
      loadingDiv.remove();
      const reply = data.reply || "Sorry, I couldn't process your request.";
      appendMessage(reply, "bot");

      if (typeof gtag === "function") {
        gtag("event", "chatbot_reply", { event_category: "Chatbot", event_label: reply, value: 1 });
      }
    } catch (error) {
      console.error("Chat error:", error);
      loadingDiv.remove();
      appendMessage("Sorry, I'm having trouble connecting right now. Please try again in a moment or WhatsApp us at +91 93222 46765.", "bot");
    } finally {
      isSending = false;
      sendBtn.disabled = false;
    }
  }

  // ── INIT ───────────────────────────────────────────────────
  loadChatHistory();
  let existing = [];
  try {
    existing = JSON.parse(localStorage.getItem("svaadhChatHistory") || "[]");
  } catch(e) {}
  
  // Only add welcome if history is empty AND no messages already rendered
  if (existing.length === 0 && messages.children.length === 0) {
    setTimeout(() => {
      appendMessage("Hello! 👋 Welcome to Svaadh Kitchen! How can I help you today?", "bot");
      showQuickReplies();
    }, 500);
  } else {
    showQuickReplies();
  }

  sendBtn.addEventListener("click", sendMessage);
  userInput.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });

  function toggleFAQ(button) {
    const answer = button.nextElementSibling;
    const isOpen = answer.style.display === "block";
    if (isOpen) {
      answer.style.display = "none";
      answer.style.maxHeight = "0";
      answer.style.padding = "0 20px";
      button.querySelector("span:last-child").textContent = "+";
    } else {
      answer.style.display = "block";
      answer.style.maxHeight = "500px";
      answer.style.padding = "20px";
      button.querySelector("span:last-child").textContent = "-";
    }
  }
  window.toggleFAQ = toggleFAQ;
});

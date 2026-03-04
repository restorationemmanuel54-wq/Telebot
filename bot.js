const TelegramBot = require("node-telegram-bot-api");
const { default: makeWASocket, useMultiFileAuthState } = require("@whiskeysockets/baileys");
const fs = require("fs-extra");
const NodeCache = require("node-cache"); // Added for performance caching

const token = "8620014594:AAFJpLJVOYYAJVX-PsuCZgSLBS2v7Jm8FSg";

const telegram = new TelegramBot(token, { polling: true });

telegram.on("polling_error", console.log);

console.log("🤖 Telegram Bot Started...");

const activeSockets = new Map();
const userToIdentifier = new Map();
const MAX_USERS = 10;

// Create caches to speed up reconnections and message processing
const msgRetryCounterCache = new NodeCache();
const userDevicesCache = new NodeCache();

async function startWhatsAppSession(tgChatId, identifier) {

    if (activeSockets.size >= MAX_USERS) {
        return telegram.sendMessage(tgChatId, "🚫 Server full (10/10 users).");
    }

    if (userToIdentifier.has(tgChatId)) {
        return telegram.sendMessage(tgChatId, "⚠️ You already have an active session.");
    }

    const sessionPath = `./sessions/${identifier}`;
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);

    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        browser: ["Ubuntu", "Chrome", "20.0.04"],
        
        // --- DECREASED TIME LIMITS & TIMEOUTS ---
        connectTimeoutMs: 10000,      // 10 seconds (default is 20s)
        defaultQueryTimeoutMs: 15000, // 15 seconds (default is 60s)
        keepAliveIntervalMs: 10000,   // Ping interval to keep connection fast
        retryRequestDelayMs: 250,     // Decrease delay between retries
        
        // --- PERFORMANCE BOOSTERS ---
        msgRetryCounterCache,         // Speeds up message handling
        userDevicesCache,             // Caches devices to prevent redundant network requests
        generateHighQualityLinkPreview: false, // Turn off to save bandwidth/time
        syncFullHistory: false        // Prevents downloading massive chat history on load
    });

    activeSockets.set(identifier, sock);
    userToIdentifier.set(tgChatId, identifier);

    if (!state.creds.registered) {
        try {
            const code = await sock.requestPairingCode(identifier);
            const formatted = code?.match(/.{1,4}/g)?.join("-") || code;

            await telegram.sendMessage(
                tgChatId,
                `🔑 *YOUR PAIRING CODE*\n\n\`${formatted}\`\n\nGo to WhatsApp → Linked Devices → Link with phone number`,
                { parse_mode: "Markdown" }
            );

        } catch (err) {
            console.error("Pairing Error:", err);
            telegram.sendMessage(tgChatId, "❌ Failed to generate pairing code.");
        }
    }

    sock.ev.on("connection.update", async (update) => {
        const { connection } = update;

        if (connection === "open") {
            telegram.sendMessage(tgChatId, "✅ Connected successfully!");
        }

        if (connection === "close") {
            activeSockets.delete(identifier);
            userToIdentifier.delete(tgChatId);
            telegram.sendMessage(tgChatId, "⚠️ Session closed.");
        }
    });

    sock.ev.on("creds.update", saveCreds);
}

// Telegram Commands

telegram.onText(/\/start/, (msg) => {
    telegram.sendMessage(msg.chat.id, "Welcome!\nUse:\n/link 2349031646071 to link your WhatsApp\n/status to check active users");
});

telegram.onText(/\/link (.+)/, (msg, match) => {
    const tgChatId = msg.chat.id;
    const identifier = match[1].trim();
    startWhatsAppSession(tgChatId, identifier);
});

telegram.onText(/\/status/, (msg) => {
    telegram.sendMessage(
        msg.chat.id,
        `👥 Active Users: ${activeSockets.size}/${MAX_USERS}\n\n` +
        "Use /link <your_phone_number> to start a session."
    );
});
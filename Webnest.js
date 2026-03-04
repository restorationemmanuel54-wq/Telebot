// Webnest.js - Nexora V2 starter bot (QR shown in terminal using qrcode-terminal)
const path = require('path');
const fs = require('fs');

// load environment variables (OPENAI_API_KEY, OWNER_JID, etc.)
require('dotenv').config({ path: path.join(__dirname, '.env') });

const qrcode = require('qrcode-terminal');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require("@whiskeysockets/baileys");
const P = require('pino');

// simple helper to persist owner JID across restarts
const { loadOwner } = require('./ownerStorage');

let reconnectAttempts = 0;
const maxReconnectAttempts = 5;

let chatModes = {}; // { chatId: 'public' | 'private' }
let authCleared = false;

// initialize ownerJid from persisted storage or environment variable if available
global.ownerJid = loadOwner() || process.env.OWNER_JID || null;
// optional secondary notification address (e.g. your personal chat) can be set via env
global.personalJid = process.env.PERSONAL_JID || null;

async function startSock() {
    try {
        const authPath = path.join(__dirname, 'auth_info');
        const { state, saveCreds } = await useMultiFileAuthState(authPath);
        const { version } = await fetchLatestBaileysVersion();

        const sock = makeWASocket({
            auth: state,
            logger: P({ level: 'silent' }),
            version
        });

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                console.log('QR RECEIVED - scan this with WhatsApp:');
                qrcode.generate(qr, { small: true });
            }

            if (connection === 'close') {
                const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
                console.error('connection.update close event, lastDisconnect:', lastDisconnect?.error || lastDisconnect);

                // Check for stream errored
                const errorMessage = lastDisconnect?.error?.message || '';
                if (errorMessage.includes('Stream Errored (restart required)')) {
                    console.log('Stream errored detected, restarting immediately.');
                    setTimeout(() => startSock(), 1000);
                    return;
                }

                // Special handling for conflict/device_removed or loggedOut - automatically remove auth_info and restart
                try {
                    const errorData = lastDisconnect?.error?.data;
                    const conflictType = errorData?.attrs?.type;
                    const isConflict = errorData?.tag === 'conflict';
                    if (conflictType === 'device_removed' || conflictType === 'replaced' || isConflict || !shouldReconnect) {
                        if (!authCleared) {
                            console.log('Device removed, replaced, conflict detected, or logged out. Clearing auth_info and restarting to generate a fresh QR.');
                            const authPath = path.join(__dirname, 'auth_info');
                            if (fs.existsSync(authPath)) {
                                try {
                                    fs.rmSync(authPath, { recursive: true, force: true });
                                    console.log('auth_info removed due to conflict or logout');
                                    authCleared = true;
                                } catch (err) {
                                    console.error('Failed to remove auth_info:', err);
                                }
                            }
                            // Reset reconnection attempts on logout
                            reconnectAttempts = 0;
                            // restart socket after short delay to print fresh QR
                            setTimeout(() => startSock(), 1500);
                            return;
                        } else {
                            console.log('Auth already cleared, conflict persists. Exiting to prevent infinite loop. Please restart the bot manually.');
                            process.exit(0);
                        }
                    }
                } catch (e) {
                    console.error('Error checking conflict type:', e);
                }

                if (shouldReconnect) {
                    reconnectAttempts++;
                    if (reconnectAttempts > maxReconnectAttempts) {
                        console.log(`Maximum reconnection attempts (${maxReconnectAttempts}) reached. Stopping reconnection.`);
                        return;
                    }
                    const delay = Math.min(2000 * Math.pow(2, reconnectAttempts - 1), 30000); // Exponential backoff, max 30s
                    console.log(`Connection closed unexpectedly, reconnecting in ${delay}ms... (attempt ${reconnectAttempts}/${maxReconnectAttempts})`);
                    setTimeout(() => startSock(), delay);
                } else {
                    console.log('Logged out. Delete auth_info folder and reconnect.');
                    reconnectAttempts = 0;
                }
            } else if (connection === 'open') {
                console.log('✅ Nexora V2 Bot Connected!');
                reconnectAttempts = 0; // Reset on successful connection
                authCleared = false; // Reset flag on successful connection
                // ensure we have a valid ownerJid; prefer persisted or env value
                if (!global.ownerJid) {
                    global.ownerJid = sock.user.id;
                    console.log('Owner JID not configured; defaulting to bot number', global.ownerJid);
                } else {
                    console.log('Owner JID already set:', global.ownerJid);
                }
                global.chatModes = chatModes;

                // Notify owner that bot connected successfully
                (async () => {
                    try {
                        const target = global.ownerJid || sock.user.id;
                         await sock.sendMessage(target, { image: { url: "https://i.postimg.cc/fbWLNHDB/file-00000000ac7871f58f708c173e99735d.png" }, caption: `🤖 Nexora ⚡IS NOW ONLINE

✅ System Status: Stable
⚡ Response Speed: Ultra Fast
🛡️ Security: Active

📢 STAY UPDATED:
Join our official channels for updates, giveaways, and support!

👥 Official Group:
https://chat.whatsapp.com/Kl9gkhLwNbA0MNWXorgE53?mode=gi_t

📰 Official Channel:
https://whatsapp.com/channel/0029VbCFEZv60eBdlqXqQz20

Power up your WhatsApp experience! 🚀` });
                        console.log('Connected message sent to owner:', target);
                    } catch (err) {
                        console.error('Failed to send connected message to owner:', err);
                    }
                })();
            }
        });

        // Load commands
        const commands = new Map();
        try {
            const commandsPath = path.join(__dirname, 'commands');
            if (fs.existsSync(commandsPath)) {
                const files = fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'));
                for (const file of files) {
                    try {
                        const cmd = require(path.join(commandsPath, file));
                        if (cmd && cmd.name) commands.set(cmd.name.toLowerCase(), cmd);
                    } catch (e) {
                        console.error('Failed to load command', file, e);
                    }
                }
            }
        } catch (e) {
            console.error('Error loading commands', e);
        }

        sock.ev.on('messages.upsert', async (m) => {
            const msg = m.messages[0];
            if (!msg?.message) return;

            // Normalize text from different message types
            const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').toString().trim();
            const from = msg.key.remoteJid;
            const sender = msg.key.participant || msg.key.remoteJid;

        
            async function handleHelpCommand(sock, from) {
                const menu = `
╭══════════════════════════╮
│    🚀 NEXORA V2 CORE     │
╰══════════════════════════╯

⬢⬢⬢ 🤖 ARTIFICIAL INTELLIGENCE ⬢⬢⬢
│ ▸ !bot <query>      ➜ Nexora AI Brain
╰──────────────────────────╯

⬢⬢⬢ 🎨 IMAGE LAB ⬢⬢⬢
│ ▸ !image <idea>     ➜ Generate AI Image
╰──────────────────────────╯

⬢⬢⬢ ⚙️ SYSTEM UTILITIES ⬢⬢⬢
│ ▸ !help             ➜ Reload Interface
│ ▸ !ping             ➜ Check Performance
│ ▸ !alive            ➜ Check if bot is online
╰──────────────────────────╯

⬢⬢⬢ 👤 BOT OWNER ⬢⬢⬢
│ ▸ !owner            ➜ Shows current owner
│ ▸ !setowner <num>   ➜ Set bot owner number
╰──────────────────────────╯

╭══════════════════════════╮
│ 🔒 Secure Session Active │
│ 🧠 AI Integrated         │
╰══════════════════════════╯

`
                await sock.sendMessage(from, {
                    text:"Help menu working"
                });
            }

            // Check if chat is in private mode and sender is not owner
            if (chatModes[from] === 'private' && sender !== global.ownerJid) return;
            // Owner prefix allows owner to issue commands from same account
            const ownerPrefix = '!';
            const otherPrefix = '.'; // other users use .cmd

            // If message is fromMe and doesn't start with ownerPrefix, ignore to avoid loops
            if (msg.key.fromMe && !text.startsWith(ownerPrefix)) return;

            // Determine if this is a command
            let isCommand = false;
            let usedPrefix = null;
            if (text.startsWith(ownerPrefix)) { isCommand = true; usedPrefix = ownerPrefix; }
            else if (text.startsWith(otherPrefix)) { isCommand = true; usedPrefix = otherPrefix; }

            if (!isCommand) return;

            const without = text.slice(usedPrefix.length).trim();
            const parts = without.split(/\s+/);
            const cmdName = parts[0].toLowerCase();
            const args = parts.slice(1);

            const cmd = commands.get(cmdName);
            console.log(`Command received: '${cmdName}' from ${sender} in ${from} — raw: '${text}'`);

            if (!cmd) {
                try {
                    await sock.sendMessage(sender, { text: `Unknown command: ${cmdName}` });
                    console.log(`Sent unknown command response for '${cmdName}' to ${sender}`);
                } catch (err) {
                    console.error(`Error sending unknown command response:`, err);
                }
                return;
            }

            try {
                // Some command modules only expect (sock, msg), others (sock, msg, args)
                if (cmd.execute.length >= 3) {
                    await cmd.execute(sock, msg, args);
                } else {
                    await cmd.execute(sock, msg);
                }
                console.log(`Command '${cmdName}' executed successfully.`);
            } catch (err) {
                console.error(`Error executing command '${cmdName}':`, err);
                try {
                    await sock.sendMessage(from, { text: `Error executing command: ${cmdName}` });
                    console.log(`Sent error response for '${cmdName}'`);
                } catch (sendErr) {
                    console.error(`Error sending error response:`, sendErr);
                }
            }
        });
    } catch (err) {
        console.error('Failed to start Webnest bot:', err);
        // try to restart after delay
        setTimeout(() => startSock(), 5000);
    }
}

startSock().catch(err => {
    console.error('Failed to start bot:', err);
    process.exit(1);
});

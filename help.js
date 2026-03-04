const { formatMessage } = require('../fomatter')

module.exports = {
    name: "help",

    async execute(sock, msg) {
        const from = msg.key.remoteJid

        const body = `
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
        const result = formatMessage("NEXORA COMMAND CENTER", body)

        try {
            console.log('Attempting to send help image...');
            await sock.sendMessage(from, { image: { url: "https://i.postimg.cc/fbWLNHDB/file-00000000ac7871f58f708c173e99735d.png" }, caption: result })
            console.log('Help image sent successfully');
        } catch (error) {
            console.error('Error sending help image:', error.message);
            console.error('Full error:', error);
            // Fallback to text message if image fails
            console.log('Falling back to text message...');
            await sock.sendMessage(from, { text: result })
        }
    }
}
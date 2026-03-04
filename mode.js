const { formatMessage } = require('../fomatter')

module.exports = {
    name: "mode",

    async execute(sock, msg, args) {
        const from = msg.key.remoteJid
        const sender = msg.key.participant || msg.key.remoteJid

        // Only owner can change mode
        if (!global.ownerJid || sender !== global.ownerJid) {
            await sock.sendMessage(from, { text: formatMessage("MODE", "❌ Only the owner can change the bot mode!") })
            return
        }

        if (args.length === 0) {
            const currentMode = global.chatModes[from] || 'public'
            await sock.sendMessage(from, { text: formatMessage("MODE", `Current mode: ${currentMode}\n\nUse !mode public or !mode private`) })
            return
        }

        const newMode = args[0].toLowerCase()
        if (newMode !== 'public' && newMode !== 'private') {
            await sock.sendMessage(from, { text: formatMessage("MODE", "❌ Invalid mode! Use 'public' or 'private'") })
            return
        }

        global.chatModes[from] = newMode
        await sock.sendMessage(from, { text: formatMessage("MODE", `✅ Bot set to ${newMode}!`) })
    }
}
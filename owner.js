const { formatMessage } = require('../fomatter')

module.exports = {
    name: "owner",

    async execute(sock, msg) {
        const from = msg.key.remoteJid

        const currentOwner = global.ownerJid ? '+' + global.ownerJid.split('@')[0] : 'Not set (using bot number)'
        const body = `👑 BOT OWNER\n\nCurrent Owner: ${currentOwner}`

        const result = formatMessage("OWNER INFO", body)
        await sock.sendMessage(from, { text: result })
    }
}
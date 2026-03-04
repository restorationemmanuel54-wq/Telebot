const { formatMessage } = require('../fomatter')

module.exports = {
    name: 'play',
    async execute(sock, msg, args) {
        const from = msg.key.remoteJid
        if (!args || args.length === 0) return await sock.sendMessage(from, { text: formatMessage('PLAY', 'Usage: !play <song> by <artist>') })

        const raw = args.join(' ')
        // try to split by ' by ' to get artist
        const parts = raw.split(/\s+by\s+/i)
        const song = parts[0].trim()
        const artist = (parts[1] || '').trim()

        const body = `🎵 Searching for: ${song}${artist ? ` by ${artist}` : ''}\n\n⚡ Note: OpenAI music API integration not configured. This is a placeholder response.`
        await sock.sendMessage(from, { text: formatMessage('PLAY REQUEST', body) })

        // TODO: integrate with OpenAI / external API to fetch audio and send as audio file
    }
}

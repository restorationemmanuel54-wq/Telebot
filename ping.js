const { formatMessage } = require('../fomatter')

module.exports = {
    name: "ping",

    async execute(sock, msg) {
        const from = msg.key.remoteJid

        const start = Date.now()
        // Simulate some processing time or just respond
        const end = Date.now()

        const latency = Date.now() - start
        const response = (latency / 1000).toFixed(3)

        let status = "Optimal"
        if (latency > 100) status = "High Latency"
        if (latency > 200) status = "Poor"

        const body = `
💻 NETWORK ANALYTICS
├ ⏱ Latency: ${latency}ms
├ 🔎 Response: ${response}s
└ 🟢 Status: ${status}
bhbrestora

`

        const result = formatMessage("NEXORA V2 SPEED", body)

        await sock.sendMessage(from, { text: result })
    }
}
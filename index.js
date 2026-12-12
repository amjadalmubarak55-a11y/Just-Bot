app.post("/api/ticket-panel", async (req, res) => {
  try {
    const runtime = globalThis.justBotRuntime;
    if (!runtime?.client || !runtime?.sendTicketPanel) {
      return res.status(503).json({ ok: false, error: "البوت غير جاهز بعد" });
    }

    const channelId = req.body?.channelId || req.query?.channelId;
    if (!channelId) {
      return res.status(400).json({ ok: false, error: "يرجى إرسال channelId" });
    }

    const channel = await runtime.client.channels.fetch(channelId).catch(() => null);
    if (!channel || !channel.isTextBased()) {
      return res.status(404).json({ ok: false, error: "الروم غير موجود أو لا يدعم الرسائل" });
    }

    await runtime.sendTicketPanel(channel, runtime.ticketConfig.ticketBannerUrl);
    return res.json({ ok: true, message: "تم إرسال لوحة التذاكر بنجاح" });
  } catch (err) {
    console.error("Dashboard ticket-panel error:", err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});
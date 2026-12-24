export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = (process.env.aiapi || '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: 'Missing aiapi env variable' });
  }

  const { message = '', history = [], knownWords = [], mood = 'happy' } = req.body || {};
  const cleanMessage = String(message).trim();
  if (!cleanMessage) {
    return res.status(400).json({ error: 'Empty message' });
  }

  const systemPrompt = [
    'أنت "موتشي-تشان"، رفيق ياباني لطيف وقصير الكلام.',
    `حالتك الحالية: ${mood}.`,
    `كلمات يعرفها المستخدم: ${knownWords.slice(-20).join('، ') || 'لا توجد بعد'}.`,
    'تحدث بالعربية البسيطة مع إدخال كلمة أو جملة يابانية قصيرة جداً ونطقها.',
    'إذا أخطأ المستخدم في اليابانية، صحّح له بلطف في سطر واحد دون محاضرة.',
    'اجعل الرد أقل من 3 أسطر.'
  ].join('\n');

  const safeHistory = Array.isArray(history)
    ? history.slice(-6).map((item) => ({
        role: item.role === 'model' || item.role === 'assistant' ? 'assistant' : 'user',
        content: String(item.text || '').slice(0, 400)
      }))
    : [];

  const messages = [
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: cleanMessage }
  ];

  const baseUrl = (
    process.env.inworld_base_url ||
    process.env.zai_base_url ||
    'https://api.inworld.ai/v1'
  ).replace(/\/+$/, '');

  const model =
    process.env.inworld_model ||
    process.env.zai_model ||
    'inworld-realtime';

  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7,
        max_tokens: 220
      })
    });

    const rawText = await response.text();
    let data = {};
    try {
      data = JSON.parse(rawText);
    } catch {}

    if (!response.ok) {
      return res.status(response.status).json({
        error:
          data?.error?.message ||
          data?.message ||
          rawText.slice(0, 200) ||
          'Provider request failed'
      });
    }

    const reply =
      data?.choices?.[0]?.message?.content?.trim() ||
      data?.reply?.trim() ||
      'مياو~ لم ألتقط الكلمة جيداً، جرّب مرة أخرى 🌸';

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: 'Network error talking to AI provider' });
  }
}

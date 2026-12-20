export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.aiapi;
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
        role: item.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(item.text || '').slice(0, 400) }]
      }))
    : [];

  const contents = [
    ...safeHistory,
    { role: 'user', parts: [{ text: cleanMessage }] }
  ];

  try {
    const endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 220
        }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'Gemini request failed'
      });
    }

    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      'مياو~ لم ألتقط الكلمة جيداً، جرّب مرة أخرى 🌸';

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: 'Network error talking to Gemini' });
  }
}

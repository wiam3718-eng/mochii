export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // OPENROUTER_API_KEY هو الاسم الموصى به. aiapi مدعوم للتوافق مع إعدادك الحالي.
  const apiKey = (process.env.OPENROUTER_API_KEY || process.env.aiapi || '').trim();
  if (!apiKey) {
    return res.status(500).json({
      error: 'مفتاح OpenRouter غير مضبوط. أضف OPENROUTER_API_KEY أو aiapi في Vercel.'
    });
  }

  const body = req.body || {};
  const cleanMessage = String(body.message || '').trim();
  if (!cleanMessage) {
    return res.status(400).json({ error: 'Empty message' });
  }

  const mood = String(body.mood || 'happy').slice(0, 40);
  const knownWords = Array.isArray(body.knownWords) ? body.knownWords : [];
  const history = Array.isArray(body.history) ? body.history : [];

  const systemPrompt = [
    'أنت "موتشي-تشان"، رفيق ياباني لطيف وقصير الكلام.',
    `حالتك الحالية: ${mood}.`,
    `كلمات يعرفها المستخدم: ${knownWords.slice(-20).map(word => String(word).slice(0, 80)).join('، ') || 'لا توجد بعد'}.`,
    'تحدث بالعربية البسيطة مع إدخال كلمة أو جملة يابانية قصيرة جداً ونطقها.',
    'إذا أخطأ المستخدم في اليابانية، صحّح له بلطف في سطر واحد دون محاضرة.',
    'اجعل الرد أقل من 3 أسطر.'
  ].join('\n');

  const safeHistory = history.slice(-6).map((item) => ({
    role: item && (item.role === 'model' || item.role === 'assistant') ? 'assistant' : 'user',
    content: String((item && item.text) || '').slice(0, 400)
  })).filter(item => item.content);

  const messages = [
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: cleanMessage.slice(0, 4000) }
  ];

  // OpenRouter متوافق مع واجهة OpenAI الخاصة بـ Chat Completions.
  const baseUrl = (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;
  const model = (process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini').trim();

  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`
  };
  const appUrl = process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
  if (appUrl) headers['HTTP-Referer'] = appUrl;
  headers['X-Title'] = 'Mochii';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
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
    } catch {
      data = {};
    }

    if (!response.ok) {
      const providerMessage = data?.error?.message || data?.message || rawText.slice(0, 300);
      return res.status(response.status).json({
        error: providerMessage || `OpenRouter request failed (${response.status})`
      });
    }

    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      return res.status(502).json({ error: 'استجاب OpenRouter دون نص صالح. تحقق من النموذج المحدد.' });
    }

    return res.status(200).json({ reply });
  } catch (err) {
    console.error('Mochii OpenRouter request failed:', err);
    return res.status(502).json({ error: 'تعذر الاتصال بـ OpenRouter. تحقق من الشبكة ثم حاول مجدداً.' });
  }
}

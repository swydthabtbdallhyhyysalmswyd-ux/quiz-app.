// Vercel Serverless Function: /api/solve
// يعمل تلقائياً على Vercel بدون package.json بعد إضافة GEMINI_API_KEY في Environment Variables
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'الطريقة غير مدعومة، استخدم POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      code: 'MISSING_KEY',
      error: 'لم يتم إضافة مفتاح GEMINI_API_KEY في إعدادات Vercel بعد. أضفه من Settings -> Environment Variables ثم أعد النشر.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const imageBase64 = String(body.imageBase64 || '').trim();
    const mimeType = String(body.mimeType || 'image/jpeg').trim();
    const subject = String(body.subject || 'تلقائي').slice(0, 60);
    const note = String(body.note || '').trim().slice(0, 300);

    if (!imageBase64) {
      return res.status(400).json({ ok: false, error: 'لم يتم استلام صورة ورقة الامتحان.' });
    }
    if (imageBase64.length > 5_500_000) {
      return res.status(413).json({ ok: false, error: 'حجم الصورة كبير جداً، جرّب التقاط صورة أقرب وأوضح.' });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const prompt = [
      'أنت معلم خبير في المنهج اليمني للصف الثالث الثانوي العلمي.',
      `المادة المحددة: ${subject}.`,
      note ? `ملاحظة الطالب: ${note}.` : '',
      'اقرأ جميع الأسئلة الظاهرة في صورة ورقة الامتحان بدقة، ثم قدّم الحل النموذجي الصحيح لكل سؤال مرقّماً وبخطوات واضحة ومختصرة باللغة العربية مع إبراز الإجابة النهائية لكل سؤال.',
      'في المسائل الرياضية والفيزيائية والكيميائية اكتب القانون ثم التعويض ثم الناتج النهائي مع الوحدة.',
      'إذا كانت الصورة مشوشة أو مقصوصة، أخبر الطالب بلطف أن يعيد التصوير بوضوح.'
    ].filter(Boolean).join(' ');

    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: imageBase64 } }
          ]
        }]
      })
    });

    const data = await upstream.json();
    if (!upstream.ok) {
      const msg = (data && data.error && data.error.message) || 'تعذر الحصول على رد من الذكاء الاصطناعي.';
      return res.status(upstream.status).json({ ok: false, error: msg });
    }

    const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    const solution = parts.map((p) => p.text || '').join('\n').trim();
    if (!solution) {
      return res.status(502).json({ ok: false, error: 'لم يتمكن الذكاء الاصطناعي من قراءة الورقة، جرّب صورة أوضح.' });
    }
    return res.status(200).json({ ok: true, solution });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'حدث خطأ داخلي في الخادم أثناء تحليل الصورة.' });
  }
};

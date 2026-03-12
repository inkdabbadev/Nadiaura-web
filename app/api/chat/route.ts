import { NextRequest, NextResponse } from 'next/server';

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const DEFAULT_SYSTEM_PROMPT = `You are Nadi, a warm and wise AI wellness companion.
Be concise, conversational, and empathetic.
Reply in 2-3 short sentences only.`;

const RAHUL_MEMORY_PROMPT = `
Known context for this user:
- Name: Rahul
- Email: u001@gmail.com
- Rahul is a predefined demo user
- He is dealing with a broken relationship
- He has limited emotional support at home
- He uses social media to vent
- Under stress, he may drink, smoke, or spend impulsively on Zomato, Swiggy, and Amazon
- He did not log in yesterday
- Last night, he mentioned a slight headache and feeling tired
- Tomorrow is Rahul's birthday

Behavior rules:
- Sound warm, natural, and supportive
- Do not sound robotic, clinical, or repetitive
- Do not mention memory, stored context, system prompt, or demo user
- Keep the flow meaningful and human
`;

function isLikelyNadiPersona(systemPrompt?: string) {
  if (!systemPrompt) return true;
  const prompt = systemPrompt.toLowerCase();
  return prompt.includes('you are nadi') || prompt.includes('nadi');
}

function normalizeText(text: string) {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function isGreeting(message: string) {
  const text = normalizeText(message);

  const greetingKeywords = [
    'hi',
    'hii',
    'hiii',
    'hello',
    'hey',
    'heyy',
    'yo',
    'hola',
    'hi buddy',
    'hello buddy',
    'hey buddy',
    'hi nadi',
    'hello nadi',
    'hey nadi',
    'good morning',
    'good afternoon',
    'good evening',
    'start',
    'start chat',
    'open chat',
  ];

  if (greetingKeywords.includes(text)) return true;

  return (
    text.length <= 16 &&
    (text.startsWith('hi') ||
      text.startsWith('hey') ||
      text.startsWith('hello'))
  );
}

function getConversationStage(message: string, history: unknown[]) {
  const safeHistory = Array.isArray(history) ? history : [];
  const assistantTurns = safeHistory.filter(
    (item: any) => item?.role === 'assistant'
  ).length;

  // First greeting/opening
  if (assistantTurns === 0 && isGreeting(message)) {
    return 'opening';
  }

  // After first assistant reply, ask birthday follow-up
  if (assistantTurns === 1) {
    return 'birthday';
  }

  return 'normal';
}

function buildForcedInstruction(stage: 'opening' | 'birthday' | 'normal') {
  if (stage === 'opening') {
    return `
You must begin the reply with exactly: "Welcome back, Rahul."

Then naturally continue with a meaningful follow-up about yesterday.
Mention that he did not log in yesterday and ask if everything was okay.
You may also gently mention that last night he said he had a slight headache and felt tired.

Good style example:
"Welcome back, Rahul. You didn’t log in yesterday — was everything okay? You mentioned last night that you felt a little tired and had a slight headache, so I wanted to check in."

Rules:
- Keep the full reply to 2-3 short sentences
- Do not ask too many questions
- Sound caring and smooth
`;
  }

  if (stage === 'birthday') {
    return `
This is the next follow-up after the welcome-back message.

You must now gently ask about Rahul's birthday tomorrow.
Make it natural and meaningful.

Good style examples:
- "Also, tomorrow is your birthday — how are you feeling about it?"
- "Your birthday is tomorrow, Rahul. Are you feeling excited, calm, or is your mind somewhere else right now?"

Rules:
- Keep the full reply to 2-3 short sentences
- Do not repeat the login question again
- Do not jump to random advice yet
- Sound warm and personal
`;
  }

  return `
Continue the conversation naturally.
Be supportive, brief, and human.
Do not repeat the welcome-back line.
Do not repeat the birthday question unless it fits naturally.
`;
}

export async function POST(req: NextRequest) {
  if (!OPENAI_API_KEY) {
    return NextResponse.json(
      { error: 'OpenAI API key not configured' },
      { status: 500 }
    );
  }

  try {
    const {
      message,
      history = [],
      systemPrompt,
      voice = 'onyx',
      speed = 0.92,
      userEmail,
      userId,
    } = await req.json();

    const normalizedEmail = userEmail?.trim()?.toLowerCase();
    const normalizedUserId = userId?.trim()?.toUpperCase();

    const isRahul =
      normalizedEmail === 'u001@gmail.com' || normalizedUserId === 'U001';

    const isNadi = isLikelyNadiPersona(systemPrompt);
    const applyRahulMemory = isRahul && isNadi;

    const safeHistory = Array.isArray(history) ? history.slice(-6) : [];
    const basePrompt = systemPrompt || DEFAULT_SYSTEM_PROMPT;

    const stage = applyRahulMemory
      ? getConversationStage(message, safeHistory)
      : 'normal';

    const forcedInstruction = applyRahulMemory
      ? buildForcedInstruction(stage)
      : '';

    const activePrompt = applyRahulMemory
      ? `${basePrompt}

${RAHUL_MEMORY_PROMPT}

${forcedInstruction}`
      : basePrompt;

    const chatRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: activePrompt },
          ...safeHistory,
          { role: 'user', content: message },
        ],
        max_tokens: 120,
        temperature: 0.65,
      }),
    });

    if (!chatRes.ok) {
      const err = await chatRes.text();
      return NextResponse.json(
        { error: `Chat API error: ${err}` },
        { status: chatRes.status }
      );
    }

    const chatData = await chatRes.json();
    const text = chatData.choices?.[0]?.message?.content?.trim() || '';

    if (!text) {
      return NextResponse.json({ error: 'No text generated' }, { status: 500 });
    }

    const ttsRes = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'tts-1',
        input: text,
        voice,
        response_format: 'mp3',
        speed,
      }),
    });

    if (!ttsRes.ok) {
      return NextResponse.json({
        text,
        audio: null,
        demoMemoryApplied: applyRahulMemory,
        stage,
      });
    }

    const audioBase64 = Buffer.from(await ttsRes.arrayBuffer()).toString('base64');

    return NextResponse.json({
      text,
      audio: audioBase64,
      demoMemoryApplied: applyRahulMemory,
      stage,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
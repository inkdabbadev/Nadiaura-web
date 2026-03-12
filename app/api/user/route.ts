import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const RAHUL_DEMO_MEMORY = {
  enabled: true,
  label: 'Remembered context',
  mood: 'Emotionally low',
  summary:
    'Rahul is dealing with breakup stress, low emotional support at home, and unhealthy coping habits.',
  issues: [
    'Broken relationship',
    'Low support at home',
    'Vents on social media',
    'Drinks and smokes under stress',
    'High spend on Zomato / Swiggy / Amazon',
  ],
  followUp: 'You seemed low yesterday. Do you want to talk about what hurt?',
};

// GET /api/user?user_id=U001
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('user_id') || 'U001';

    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const isRahul =
      data?.user_id === 'U001' ||
      data?.email?.trim().toLowerCase() === 'u001@gmail.com';

    if (isRahul) {
      return NextResponse.json({
        ...data,
        demo_memory: RAHUL_DEMO_MEMORY,
      });
    }

    return NextResponse.json(data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/user
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const { data, error } = await supabase
      .from('users')
      .insert([
        {
          user_id: `U${Date.now()}`,
          name: body.fullName,
          email: body.email?.trim().toLowerCase() || null,
          phone_number: body.phone?.trim() || null,
          age: body.age ? parseInt(body.age, 10) : null,
          gender: body.gender,
          marital_status: body.maritalStatus,
          city_tier: body.cityTier,
          education: body.education,
          occupation: body.occupation,
          income_band_inr_per_month: body.incomeBand,
          key_context: body.keyContext,
          primary_goals: body.primaryGoals?.join(', '),
          privacy_sensitivity: body.privacySensitivity,
        },
      ])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
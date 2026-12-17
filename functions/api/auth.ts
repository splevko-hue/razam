interface Env {
  APP_PIN?: string;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const requiredPin = env.APP_PIN?.trim();
  if (!requiredPin) {
    return json({ pinRequired: false, authorized: true });
  }
  const providedPin = request.headers.get('x-razam-pin')?.trim() || '';
  return json({
    pinRequired: true,
    authorized: providedPin === requiredPin,
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const requiredPin = env.APP_PIN?.trim();
  if (!requiredPin) {
    return json({ ok: true });
  }

  let pin = '';
  try {
    const body = (await request.json()) as { pin?: string };
    pin = (body.pin || '').trim();
  } catch {
    return json({ ok: false, error: 'Некарэктны запыт' }, 400);
  }

  if (pin !== requiredPin) {
    return json({ ok: false, error: 'Няправільны PIN-код' }, 401);
  }

  return json({ ok: true });
};

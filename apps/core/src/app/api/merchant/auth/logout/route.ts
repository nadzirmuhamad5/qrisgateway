export const runtime = 'nodejs';

export async function POST() {
  // JWT is stateless; client discards token
  return Response.json({ success: true });
}

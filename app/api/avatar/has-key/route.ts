export async function GET() {
  return Response.json({
    hasKey: !!process.env.RUNWAYML_API_SECRET,
  });
}

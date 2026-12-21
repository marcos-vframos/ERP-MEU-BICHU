Deno.serve(
  () =>
    new Response(JSON.stringify({ status: 'bootstrap_closed' }), {
      status: 410,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    }),
)

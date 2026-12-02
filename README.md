# Construction OS

Construction OS is a Next.js and Supabase application for construction company operations.

## Requirements

- Node.js 20 or newer
- npm
- A Supabase project
- Supabase CLI for migrations and Edge Functions

## Local setup

1. Copy `.env.example` to `.env.local` and fill in the public Supabase URL and anon key.
2. Never place `SUPABASE_SERVICE_ROLE_KEY` in browser code or Next.js public variables.
3. Run `npm install`.
4. Apply migrations with `supabase db push`.
5. Deploy the employee account functions with `supabase functions deploy create-employee --no-verify-jwt` and `supabase functions deploy invite-employee --no-verify-jwt`.
6. Start the application with `npm run dev`.

## Supabase setup

1. Create a Supabase project.
2. Configure authentication Site URL and redirect URLs for `/reset-password`.
3. Run `supabase db push`.
4. Set Edge Function secret `SUPABASE_SERVICE_ROLE_KEY`.
5. Public registration is not exposed. Employees must be created and invited by an owner or admin.

The initial owner must be bootstrapped securely by a database administrator. There is intentionally no public owner registration route.

## Tests

- Unit tests: `npm test`
- End-to-end tests: `npm run test:e2e`
- Production build: `npm run build`

## External configuration

- Google Maps: `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
- Email and push notifications: configure external providers separately
- North Macedonia tax and statutory contributions: require legal/payroll verification before production use

## Security

The initial migration provides tenant isolation, role helpers, RLS policies, payroll restrictions, audit triggers, and private storage buckets. Authorization must also be checked in Edge Functions and server services.

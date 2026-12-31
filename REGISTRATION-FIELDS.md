# Rise Up 2027 registration fields

The custom Astro form collects these fields in this order:

1. Name — required
2. Gender — Female / Male, required
3. WhatsApp number — required; include country code
4. Email address — required
5. Occupation — required
6. Which describes you most? — Career person / Entrepreneur / Student / Other, required
7. If other, please specify — conditionally required when Other is selected
8. Which breakout session meets your need? — Financial Management / CV Review / Business Plan / LinkedIn Optimization, required
9. What question would you like to ask our speakers? — optional

The form writes to Supabase table `public.rise_up_registrations`. Confirmation and optional organiser emails are sent by the `register-rise-up` Supabase Edge Function through Resend.

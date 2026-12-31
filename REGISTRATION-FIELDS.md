# Rise Up 2027 registration fields

The Rise Up website's custom Astro registration form collects these fields in this order:

1. Name — required
2. Gender — Female / Male, required
3. WhatsApp number — required; include country code
4. Email address — required
5. Occupation — required
6. Which describes you most? — Career person / Entrepreneur / Student / Other, required
7. If other, please specify — conditionally required when Other is selected
8. Which breakout session meets your need? — Financial Management / CV Review / Business Plan / LinkedIn Optimization, required
9. What question would you like to ask our speakers? — optional

The form posts JSON to the Vercel endpoint at `/api/register`. The endpoint validates the data, appends a row to the configured Google Sheet, and then attempts to send a confirmation email through Resend.

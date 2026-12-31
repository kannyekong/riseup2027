# Rise Up 2027 registration fields

The published Tally form at https://tally.so/r/yXxg98 is the registration source of truth. Keep these fields in the form:

1. Name — required
2. Gender — Female / Male, required
3. WhatsApp number — required; include country code
4. Email address — required
5. Occupation — required
6. Which describes you most? — Career person / Entrepreneur / Student / Other, required
7. If other, please specify — conditionally required when Other is selected
8. Which breakout session meets your need? — Financial Management / CV Review / Business Plan / LinkedIn Optimization, required
9. What question would you like to ask our speakers? — optional

The Tally Google Sheets integration stores each completed submission in the connected spreadsheet. The Vercel webhook uses the email field to send the attendee a confirmation through Resend.

# Project architecture rules

- Paid challenge content is gated by enrolled membership in database policies so client-side checks cannot grant access.
- Course access revocation keeps a status record so prior payments cannot recreate removed access.
- CSV exports use the shared cell sanitizer so user-controlled values cannot become spreadsheet formulas.
- Administrator roles are granted only through existing-admin authorization, never automatically to a first signup.
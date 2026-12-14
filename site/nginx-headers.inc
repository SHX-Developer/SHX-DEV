# Security headers, included by every location that sets its own add_header
# (nginx drops the server-level headers as soon as a location adds one).

add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;

# TLS terminates in front of this container; browsers only honour HSTS over HTTPS.
add_header Strict-Transport-Security "max-age=31536000" always;

# Scripts only from this origin. Styles allow inline because React and Framer Motion write
# style attributes; fonts come from Google until they are self-hosted. Images may be data:/blob:.
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests" always;

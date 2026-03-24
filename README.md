# INMO

Minimal, mobile-friendly motivation reel web app built with Node.js and Express.

## Features

- Login-first flow for every visitor
- MongoDB-backed admin seeding and video catalog
- Category filter for `Motivation`, `Gym`, `Osho`, and more
- Watch page with YouTube-style layout
- Admin dashboard to add videos by Cloudinary upload or link paste
- Signed session cookies, CSRF protection, rate limiting, upload validation, and security headers

## Seeded login

- `admin / admin123`

## Run

```bash
npm install
npm run start
```

Set the variables in `.env.example` first, especially `MONGODB_URI` and the Cloudinary keys if you want upload support.

Visit [http://localhost:3000](http://localhost:3000).

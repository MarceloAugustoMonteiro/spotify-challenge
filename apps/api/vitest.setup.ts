process.env.SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || 'test_client_id'
process.env.SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET || 'test_client_secret'
process.env.SPOTIFY_REDIRECT_URI =
  process.env.SPOTIFY_REDIRECT_URI || 'http://127.0.0.1:3001/auth/callback'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret'
process.env.COOKIE_NAME = process.env.COOKIE_NAME || 'sp_session'
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://127.0.0.1:3000'

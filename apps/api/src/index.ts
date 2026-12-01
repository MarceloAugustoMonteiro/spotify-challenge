import 'dotenv/config'
import { env } from './config/env'
import { createApp } from './app'

createApp().listen(env.PORT, '0.0.0.0', () => console.log(`[api] http://localhost:${env.PORT}`))
